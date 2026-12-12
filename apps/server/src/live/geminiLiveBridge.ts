import { randomUUID } from 'node:crypto';
import WebSocket, { type ClientOptions, type RawData } from 'ws';
import {
  applyGameEvent,
  buildRealtimeSessionPrompt,
  buildTranscriptionPrompt,
  getScenarioById,
  isResumedSimulation,
  LiveClientInitMessageSchema,
  ReportCommunicationIntentToolSchema,
  RealtimeTurns,
  realtimeResponseId,
  type GameEvent,
  type GameState,
  type ScenarioDefinition,
} from '@caresim/shared';
import type { ServerConfig } from '../config.js';
import type { SessionStore } from '../storage/sessionStore.js';
import { rateLimit } from '../capacity.js';

export type LiveErrorCode =
  | 'MISSING_CREDENTIALS'
  | 'INVALID_CREDENTIALS'
  | 'MODEL_UNAVAILABLE'
  | 'QUOTA_EXCEEDED'
  | 'AVATAR_NOT_SUPPORTED'
  | 'SESSION_NOT_FOUND'
  | 'INVALID_MESSAGE'
  | 'CONNECTION_ERROR';

interface LiveBridgeHandle {
  close: () => void;
  finish: () => Promise<boolean>;
  notifyActionContext: (summary: string) => void;
}

const activeBridges = new Map<string, LiveBridgeHandle>();

export function notifyLiveSessionActionContext(sessionId: string, summary: string): void {
  const bridge = activeBridges.get(sessionId);
  if (bridge) {
    bridge.notifyActionContext(summary);
  }
}

export function closeLiveBridgeForSession(sessionId: string): void {
  const existing = activeBridges.get(sessionId);
  if (existing) {
    existing.close();
    activeBridges.delete(sessionId);
  }
}

export function finishLiveBridgeForSession(sessionId: string): Promise<boolean> {
  return activeBridges.get(sessionId)?.finish() ?? Promise.resolve(true);
}

const DRAIN_TIMEOUT_MS = 12_000;

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === 'object') {
    const obj = err as { message?: unknown; reason?: unknown; error?: { message?: unknown } };
    if (typeof obj.error?.message === 'string' && obj.error.message) return obj.error.message;
    if (typeof obj.message === 'string' && obj.message) return obj.message;
    if (typeof obj.reason === 'string' && obj.reason) return obj.reason;
  }
  return typeof err === 'string' && err ? err : 'Unbekannter Fehler';
}

function classifyOpenAiError(err: unknown): {
  code: LiveErrorCode;
  message: string;
  retryable: boolean;
} {
  const raw = extractErrorMessage(err);
  const payload = (err as { error?: { code?: string }; code?: string; status?: number } | undefined);
  const lower = `${payload?.error?.code ?? payload?.code ?? ''} ${payload?.status ?? ''} ${raw}`.toLowerCase();

  if (
    lower.includes('invalid_api_key') ||
    lower.includes('incorrect api key') ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('401') ||
    lower.includes('unauthenticated')
  ) {
    return {
      code: 'INVALID_CREDENTIALS',
      message: 'Der Serverzugang zu OpenAI wurde abgelehnt. Bitte wenden Sie sich an die Veranstaltungsbetreuung.',
      retryable: false,
    };
  }
  if (lower.includes('permission') || lower.includes('403') || lower.includes('allowlist')) {
    return {
      code: 'AVATAR_NOT_SUPPORTED',
      message: 'Die Sprachfunktion ist für das OpenAI-Projekt nicht freigeschaltet.',
      retryable: false,
    };
  }
  if (
    lower.includes('429') ||
    lower.includes('insufficient_quota') ||
    lower.includes('rate_limit') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('no credits') ||
    lower.includes('billing') ||
    lower.includes('budget') ||
    lower.includes('spend_limit')
  ) {
    const isBilling =
      lower.includes('no credits') ||
      lower.includes('insufficient_quota') ||
      lower.includes('budget') ||
      lower.includes('spend_limit') ||
      lower.includes('billing');
    return {
      code: 'QUOTA_EXCEEDED',
      message: isBilling
        ? 'Das OpenAI-Kontingent ist erschöpft.'
        : 'Das OpenAI-Limit ist erreicht. Bitte in Kürze erneut verbinden.',
      retryable: !isBilling,
    };
  }
  if (
    lower.includes('not found') ||
    lower.includes('model_not_found') ||
    lower.includes('404') ||
    lower.includes('not supported') ||
    lower.includes('modality')
  ) {
    return {
      code: 'MODEL_UNAVAILABLE',
      message: 'Das konfigurierte Sprachmodell ist gerade nicht verfügbar.',
      retryable: false,
    };
  }
  return {
    code: 'CONNECTION_ERROR',
    message: 'Die Sprachverbindung wurde unterbrochen. Der Textdialog bleibt verfügbar.',
    retryable: true,
  };
}

function buildRealtimeTools(scenario: ScenarioDefinition) {
  const allowedIds = scenario.allowedIntents.map((i) => i.id);
  return [
    {
      type: 'function',
      name: 'report_communication_intent',
      description:
        'Meldet eine erkannte pflegerische Gesprächsabsicht der Pflegekraft an die deterministische Simulations-Engine.',
      parameters: {
        type: 'object',
        properties: {
          intentId: {
            type: 'string',
            enum: allowedIds,
            description: 'Exakte Intent-ID aus der erlaubten Szenario-Liste.',
          },
          confidence: {
            type: 'number',
            description: 'Erkennungssicherheit zwischen 0.0 und 1.0.',
          },
          evidenceQuote: {
            type: 'string',
            description: 'Kurzer Auszug der Aussage des Lernenden.',
          },
          isClaimedActionOnly: {
            type: 'boolean',
            description: 'True, wenn eine physische Maßnahme nur behauptet statt ausgeführt wurde.',
          },
        },
        required: ['intentId', 'confidence', 'evidenceQuote'],
      },
    },
  ];
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.bufferedAmount > 512 * 1024) {
    ws.terminate();
    return;
  }
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // Socket bereits geschlossen
    }
  }
}

export function attachLiveWebSocketHandler(
  ws: WebSocket,
  sessionId: string,
  config: ServerConfig,
  store: SessionStore,
  connect: (url: string, options: ClientOptions) => WebSocket = (url, opts) => new WebSocket(url, opts),
  releaseSlot: () => void = () => {},
): void {
  let realtimeWs: WebSocket | null = null;
  let patientText = '';
  let openingWs: WebSocket | undefined;
  let initialized = false;
  let alive = true;
  let audioCredit = 128_000;
  let lastFrameTime = Date.now();
  const allowText = rateLimit(24);
  const allowFrame = rateLimit(220, 5000);
  let closed = false;
  let currentScenario: ScenarioDefinition | null = null;
  let currentState: GameState | null = null;
  let speechItem: string | undefined;
  let audioSent = false;
  let pendingWrites = 0;
  let incomplete = false;
  let fencePending = false;
  let commitPending = false;
  let finishing: Promise<boolean> | undefined;
  let resolveFinish: ((complete: boolean) => void) | undefined;
  let finishTimer: ReturnType<typeof setTimeout> | undefined;
  const transcribing = new Set<string>();
  const transcribed = new Set<string>();
  const turns = new RealtimeTurns(() => sendUpstream({ type: 'response.create' }), () => {
    incomplete = true;
    fail();
  });

  function sendUpstream(event: Record<string, unknown>): void {
    if (!closed && realtimeWs?.readyState === WebSocket.OPEN) realtimeWs.send(JSON.stringify(event));
  }

  function hasPendingSpeech(): boolean {
    return turns.busy || Boolean(speechItem) || transcribing.size > 0 ||
      fencePending || commitPending || pendingWrites > 0;
  }

  function resolveDrain(complete: boolean): void {
    clearTimeout(finishTimer);
    const resolve = resolveFinish;
    resolveFinish = undefined;
    resolve?.(complete);
  }

  function checkDrain(): void {
    if (resolveFinish && !hasPendingSpeech()) {
      resolveDrain(!incomplete);
      cleanup();
    }
  }

  function finish(): Promise<boolean> {
    if (finishing) return finishing;
    finishing = new Promise((resolve) => { resolveFinish = resolve; });
    finishTimer = setTimeout(() => {
      incomplete = true;
      resolveDrain(false);
      cleanup();
    }, DRAIN_TIMEOUT_MS);
    // The session update is an ordered fence after the last audio append.
    if (audioSent && realtimeWs?.readyState === WebSocket.OPEN) {
      fencePending = true;
      sendUpstream({ type: 'session.update', session: { type: 'realtime' } });
    }
    checkDrain();
    return finishing;
  }

  const cleanup = () => {
    if (closed) return;
    const lostSpeech = incomplete || hasPendingSpeech();
    closed = true;
    resolveDrain(!lostSpeech);
    turns.close();
    if (lostSpeech && config.deployment) {
      // Queue this before a following completion transaction can read the state.
      void store.update(sessionId, (state) => ({
        state: state.liveTranscriptIncomplete ? state : { ...state, liveTranscriptIncomplete: true },
      })).catch(() => {});
    }
    clearTimeout(initTimeout);
    clearTimeout(lifetime);
    clearInterval(heartbeat);
    openingWs?.terminate();
    openingWs = undefined;
    if (ws.readyState === WebSocket.OPEN) {
      ws.close(1000, 'Session closed');
      const terminate = setTimeout(() => ws.terminate(), 1000);
      terminate.unref();
      ws.once('close', () => clearTimeout(terminate));
    }
    if (realtimeWs) {
      try {
        realtimeWs.terminate();
      } catch {
        // ignore close errors
      }
      realtimeWs = null;
    }
    if (activeBridges.get(sessionId)?.close === cleanup) {
      activeBridges.delete(sessionId);
    }
    releaseSlot();
  };

  const initTimeout = setTimeout(cleanup, 5000);
  const lifetime = setTimeout(cleanup, config.deployment?.liveDurationMs ?? 900_000);
  const heartbeat = setInterval(() => {
    if (!alive) { cleanup(); return; }
    alive = false;
    if (ws.readyState === WebSocket.OPEN) ws.ping();
  }, 25_000);
  initTimeout.unref();
  lifetime.unref();
  heartbeat.unref();
  ws.on('pong', () => { alive = true; });
  const fail = () => {
    if (closed) return;
    sendJson(ws, { type: 'error', ...classifyOpenAiError(undefined) });
    cleanup();
  };

  async function saveTranscript(speaker: 'trainee' | 'patient', text: string, id: string, source: 'voice' | 'text' = 'voice') {
    if (!config.deployment || closed || !text.trim()) return;
    pendingWrites++;
    try {
      const state = await store.appendTranscript(sessionId, {
        speaker, text: text.trim().slice(0, 2000), id, source, timestamp: Date.now(),
      });
      if (!closed) sendJson(ws, { type: 'game_state', state });
    } catch (error) {
      incomplete = true;
      if (!(error instanceof Error) || error.message !== 'TRANSCRIPT_LIMIT') throw error;
      sendJson(ws, { type: 'error', code: 'SESSION_LIMIT',
        message: 'Das Gesprächslimit ist erreicht. Die Simulation kann ausgewertet werden.', retryable: false });
      cleanup();
    } finally {
      pendingWrites--;
    }
  }

  closeLiveBridgeForSession(sessionId);
  activeBridges.set(sessionId, {
    close: cleanup,
    finish,
    notifyActionContext: (summary: string) => {
      if (!realtimeWs || closed || finishing || realtimeWs.readyState !== WebSocket.OPEN) return;
      if (realtimeWs.bufferedAmount > 256 * 1024) { fail(); return; }
      try {
        realtimeWs.send(
          JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'message',
              role: 'user',
              content: [
                {
                  type: 'input_text',
                  text: `[SIMULATIONS-SYSTEMHINWEIS AN DEINE PATIENTENROLLE – NICHT LAUT VORLESEN]: ${summary}`,
                },
              ],
            },
          })
        );
      } catch {
        // ignore context update error when closing
      }
    },
  });

  ws.on('close', cleanup);
  ws.on('error', cleanup);

  async function onClientMessage(rawData: RawData, binary: boolean) {
    if (closed) return;

    let msg: Record<string, unknown>;
    try {
      if (binary) throw new Error('Unsupported frame');
      msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
      if (!msg || typeof msg !== 'object' || Array.isArray(msg)) throw new Error('Invalid frame');
    } catch {
      sendJson(ws, {
        type: 'error',
        code: 'INVALID_MESSAGE',
        message: 'Ungültige JSON-Nachricht im WebSocket empfangen.',
        retryable: false,
      });
      return;
    }

    if (msg.type === 'stop') {
      cleanup();
      try {
        ws.close(1000, 'Stopped by client');
      } catch {
        // ignore
      }
      return;
    }

    if (finishing) return;

    if (msg.type === 'init') {
      if (initialized) return;
      const parsedInit = LiveClientInitMessageSchema.safeParse(msg);
      if (!parsedInit.success) {
        sendJson(ws, {
          type: 'error',
          code: 'INVALID_MESSAGE',
          message: 'Ungültige Live-Initialisierungsparameter.',
          retryable: false,
        });
        return;
      }

      initialized = true;
      clearTimeout(initTimeout);
      const init = parsedInit.data;
      const loadedState = await store.get(sessionId);
      if (closed) return;
      if (!loadedState || (config.deployment && loadedState.status !== 'ACTIVE')) {
        sendJson(ws, {
          type: 'error',
          code: 'SESSION_NOT_FOUND',
          message: 'Keine aktive Simulation verfügbar.',
          retryable: false,
        });
        return;
      }

      const scenario = getScenarioById(loadedState.scenarioId);
      if (!scenario) {
        sendJson(ws, {
          type: 'error',
          code: 'SESSION_NOT_FOUND',
          message: 'Zugehöriges Szenario nicht gefunden.',
          retryable: false,
        });
        return;
      }

      currentScenario = scenario;
      currentState = loadedState;

      const byokKey = config.deployment ? undefined : init.localByokApiKey?.trim();
      const effectiveApiKey = byokKey || config.geminiApiKey;

      if (!effectiveApiKey) {
        sendJson(ws, {
          type: 'error',
          code: 'MISSING_CREDENTIALS',
          message:
            'Die Sprachverbindung ist serverseitig nicht konfiguriert.',
          retryable: false,
        });
        cleanup();
        return;
      }

      sendJson(ws, {
        type: 'status',
        status: 'CONNECTING',
        message: 'Verbindung zur OpenAI Realtime API wird aufgebaut…',
      });

      const candidateModels = [...new Set([config.liveModel, config.liveFallbackModel])].filter(
        (model): model is string => Boolean(model && !model.includes('preview'))
      );
      const voiceName =
        scenario.patientProfile.voiceName?.trim() ||
        scenario.patientProfile.fallbackVoiceName?.trim() ||
        'alloy';
      const resumingSession = isResumedSimulation(currentState);
      const systemPrompt = buildRealtimeSessionPrompt(scenario, currentState);
      const tools = buildRealtimeTools(scenario);

      let connectedModel = '';
      let lastConnectError: unknown = null;
      const handshakeDeadline = Date.now() + (config.deployment?.liveHandshakeMs ?? 8000);


      for (const model of candidateModels) {
        if (closed) return;
        if (Date.now() >= handshakeDeadline) break;

        let socketRef: WebSocket | null = null;
        let setupConfirmed = false;
        let connectTimedOut = false;
        let timeoutId: ReturnType<typeof setTimeout> | null = null;

        try {
          const upstreamWs = await new Promise<WebSocket>((resolve, reject) => {
            timeoutId = setTimeout(() => {
              connectTimedOut = true;
              reject(new Error(`Zeitüberschreitung beim Live-Handshake für ${model} (8s)`));
            }, handshakeDeadline - Date.now());

            const candidateWs = connect(
              `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
              {
                maxPayload: 256 * 1024,
                perMessageDeflate: false,
                headers: {
                  Authorization: `Bearer ${effectiveApiKey}`,
                },
              }
            );
            socketRef = candidateWs;
            openingWs = candidateWs;

            const onUpstreamMessage = async (data: RawData) => {
              if (closed || connectTimedOut) return;
              let payload: Record<string, unknown>;
              try {
                payload = JSON.parse(data.toString('utf-8')) as Record<string, unknown>;
              } catch {
                return;
              }

              const eventType = typeof payload.type === 'string' ? payload.type : '';

              if (eventType === 'session.created') {
                const updateMsg = {
                  type: 'session.update',
                  session: {
                    type: 'realtime',
                    output_modalities: init.enableVoiceOutput ? ['audio'] : ['text'],
                    instructions: systemPrompt,
                    audio: {
                      input: {
                        format: { type: 'audio/pcm', rate: 24000 },
                        noise_reduction: { type: 'near_field' },
                        transcription: {
                          model: config.transcriptionModel ?? 'gpt-4o-transcribe',
                          language: 'de',
                          prompt: buildTranscriptionPrompt(scenario),
                        },
                        turn_detection: {
                          type: 'server_vad',
                          create_response: false,
                          interrupt_response: true,
                          threshold: 0.55,
                          prefix_padding_ms: 400,
                          silence_duration_ms: 950,
                        },
                      },
                      output: {
                        format: { type: 'audio/pcm', rate: 24000 },
                        voice: voiceName,
                      },
                    },
                    tools,
                    tool_choice: 'auto',
                    max_output_tokens: 512,
                  },
                };

                if (candidateWs.readyState === WebSocket.OPEN) {
                  candidateWs.send(JSON.stringify(updateMsg));
                }
                return;
              }

              if (eventType === 'session.updated') {
                if (!setupConfirmed) {
                  setupConfirmed = true;
                  if (timeoutId !== null) {
                    clearTimeout(timeoutId);
                    timeoutId = null;
                  }
                  resolve(candidateWs);
                } else if (fencePending) {
                  fencePending = false;
                  if (speechItem && !transcribing.has(speechItem)) {
                    commitPending = true;
                    sendUpstream({ type: 'input_audio_buffer.commit' });
                  }
                }
                return;
              }

              if (eventType === 'response.created') {
                const id = realtimeResponseId((payload.response as { id?: unknown } | undefined)?.id);
                if (id && turns.created(id)) patientText = '';
                return;
              }

              if (eventType === 'error') {
                const errObj = payload.error as { message?: string; code?: string } | undefined;
                const errMsg = errObj?.message || 'OpenAI Realtime-Fehler.';
                if (!setupConfirmed) {
                  connectTimedOut = true;
                  if (timeoutId !== null) {
                    clearTimeout(timeoutId);
                    timeoutId = null;
                  }
                  reject(payload.error ?? new Error(errMsg));
                  return;
                }
                if (finishing && errObj?.code === 'input_audio_buffer_commit_empty') {
                  if (commitPending) {
                    commitPending = false;
                    incomplete ||= Boolean(speechItem);
                    speechItem = undefined;
                  }
                  return;
                }
                sendJson(ws, { type: 'error', ...classifyOpenAiError(payload) });
                cleanup();
                return;
              }

              if (eventType === 'input_audio_buffer.speech_started') {
                speechItem = realtimeResponseId(payload.item_id);

                sendJson(ws, { type: 'interrupted' });
                return;
              }

              if (eventType === 'input_audio_buffer.committed') {
                const id = realtimeResponseId(payload.item_id);
                if (!id || transcribing.has(id) || transcribed.has(id)) return;
                if (transcribing.size + transcribed.size >= 160) { fail(); return; }
                speechItem = undefined;
                const manual = commitPending;
                commitPending = false;
                transcribing.add(id);
                // VAD still detects turns and interrupts, while the relay serializes response.create.
                if (!manual) turns.request();
                return;
              }

              const responseId = realtimeResponseId(payload.response_id);
              if (eventType === 'conversation.item.input_audio_transcription.failed') {
                const id = realtimeResponseId(payload.item_id);
                if (id && transcribing.delete(id)) {
                  transcribed.add(id);
                  incomplete = true;
                }
                return;
              }

              if (
                eventType === 'response.output_audio.delta' ||
                eventType === 'response.audio.delta'
              ) {
                const delta = typeof payload.delta === 'string' ? payload.delta : '';
                if (delta && responseId && turns.owns(responseId)) {
                  sendJson(ws, {
                    type: 'media',
                    mimeType: 'audio/pcm;rate=24000',
                    data: delta,
                  });
                }
                return;
              }

              if (
                eventType === 'response.output_audio_transcript.delta' ||
                eventType === 'response.audio_transcript.delta' ||
                eventType === 'response.output_text.delta' ||
                eventType === 'response.text.delta'
              ) {
                const delta = typeof payload.delta === 'string' ? payload.delta : '';
                if (delta && responseId && turns.owns(responseId)) {
                  patientText = (patientText + delta).slice(0, 2000);
                  sendJson(ws, {
                    type: 'transcript',
                    speaker: 'patient',
                    text: delta,
                    isPartial: true,
                  });
                }
                return;
              }

              if (eventType === 'conversation.item.input_audio_transcription.completed') {
                const transcript =
                  typeof payload.transcript === 'string' ? payload.transcript : '';
                const itemId = realtimeResponseId(payload.item_id);
                if (!itemId || !transcribing.delete(itemId)) return;
                transcribed.add(itemId);
                if (transcript.trim()) {
                  await saveTranscript('trainee', transcript, `live_in_${itemId}`);
                  sendJson(ws, { type: 'transcript', speaker: 'trainee', text: transcript, isPartial: false });
                }
                return;
              }

              if (eventType === 'response.function_call_arguments.done') {
                const callId = typeof payload.call_id === 'string' ? payload.call_id : '';
                const fnName = typeof payload.name === 'string' ? payload.name : '';
                let rawArgs: Record<string, unknown> = {};
                if (typeof payload.arguments === 'string' && payload.arguments.trim()) {
                  try {
                    rawArgs = JSON.parse(payload.arguments) as Record<string, unknown>;
                  } catch {
                    rawArgs = {};
                  }
                }

                if (responseId && realtimeResponseId(callId) && fnName && turns.startTool(responseId, callId)) {
                  let outputPayload: Record<string, unknown>;
                  if (
                    fnName === 'report_communication_intent' &&
                    currentScenario &&
                    currentState
                  ) {
                    const parsedArgs = ReportCommunicationIntentToolSchema.safeParse(rawArgs);
                    if (parsedArgs.success) {
                      const args = parsedArgs.data;
                      const intentId = args.isClaimedActionOnly
                        ? 'intent_claimed_action_only'
                        : args.intentId;
                      const activeScenario = currentScenario;
                      const event: GameEvent = {
                        id: `ai_intent_${callId}`,
                        sessionId,
                        type: 'COMMUNICATION_INTENT',
                        intentId,
                        confidence: args.confidence,
                        source: 'VOICE_AI',
                        timestamp: Date.now(),
                      };
                      const result = await store.update(sessionId, (latest) => {
                        if (closed || !turns.canSendTool(responseId) || latest.status !== 'ACTIVE' ||
                          (config.deployment && latest.eventHistory.length >= 200)) {
                          return { state: latest, accepted: false, pointsDelta: 0, rejectionReason: undefined };
                        }
                        return applyGameEvent(activeScenario, latest, event);
                      });
                      if (closed) return;
                      currentState = result.state;

                      sendJson(ws, {
                        type: 'game_state',
                        state: currentState,
                        accepted: result.accepted,
                        rejectionReason: result.rejectionReason,
                        pointsDelta: result.pointsDelta,
                      });

                      outputPayload = {
                        accepted: result.accepted,
                        pointsDelta: result.pointsDelta,
                        patientState: currentState.patientState,
                        note:
                          result.rejectionReason ??
                          'Gesprächsabsicht deterministisch verarbeitet.',
                      };
                    } else {
                      outputPayload = {
                        accepted: false,
                        error: 'Ungültiges Tool-Argumentformat.',
                      };
                    }
                  } else {
                    outputPayload = {
                      accepted: false,
                      error: 'Unbekannte Funktion abgelehnt.',
                    };
                  }

                  if (turns.canSendTool(responseId) && candidateWs.readyState === WebSocket.OPEN) {
                    try {
                      candidateWs.send(
                        JSON.stringify({
                          type: 'conversation.item.create',
                          item: {
                            type: 'function_call_output',
                            call_id: callId,
                            output: JSON.stringify(outputPayload),
                          },
                        })
                      );
                      turns.toolSent(responseId, callId);
                    } catch {
                      // ignore if closed
                    }
                  }
                }
                return;
              }

              if (eventType === 'response.done') {
                const response = payload.response as {
                  id?: unknown;
                  status?: string;
                  status_details?: { error?: unknown };
                  output?: Array<{ type?: string; call_id?: unknown; status?: string;
                    content?: Array<{ type?: string; text?: string; transcript?: string }> }>;
                } | undefined;
                const id = realtimeResponseId(response?.id);
                if (!id || !turns.owns(id)) return;
                const completed = response?.status === 'completed';
                const displayed = patientText;
                patientText = '';
                if (completed) {
                  const content = (response?.output ?? []).flatMap((item) => item.content ?? []);
                  const fullText = content.map((item) =>
                    item.type === 'output_audio' ? item.transcript : item.type === 'output_text' ? item.text : ''
                  ).filter(Boolean).join(' ');
                  await saveTranscript('patient', fullText || displayed, `live_out_${id}`);
                } else if ((finishing || response?.status !== 'cancelled') && displayed) {
                  incomplete = true;
                }
                if (closed) return;
                if (response?.status === 'failed') {
                  sendJson(ws, { type: 'error', ...classifyOpenAiError({
                    error: response.status_details?.error,
                  }) });
                  cleanup();
                  return;
                }
                const calls = (response?.output ?? []).flatMap((item) => {
                  const callId = realtimeResponseId(item.call_id);
                  return item.type === 'function_call' && callId && (!item.status || item.status === 'completed') ? [callId] : [];
                });
                if (turns.done(id, completed, calls)) sendJson(ws, { type: 'turn_complete' });
              }
            };
            candidateWs.on('message', (data) => {
              void onUpstreamMessage(data).then(checkDrain).catch(fail);
            });

            candidateWs.on('error', (err) => {
              if (connectTimedOut || closed) return;
              const errMsg = extractErrorMessage(err);
              if (!setupConfirmed) {
                connectTimedOut = true;
                if (timeoutId !== null) {
                  clearTimeout(timeoutId);
                  timeoutId = null;
                }
                reject(new Error(errMsg));
                return;
              }
              const classified = classifyOpenAiError(errMsg);
              sendJson(ws, {
                type: 'error',
                code: classified.code,
                message: classified.message,
                retryable: classified.retryable,
              });
              cleanup();
            });

            candidateWs.on('close', (code, reasonBuf) => {
              if (connectTimedOut) return;
              const reason = reasonBuf?.toString('utf-8') || '';
              if (!setupConfirmed) {
                connectTimedOut = true;
                if (timeoutId !== null) {
                  clearTimeout(timeoutId);
                  timeoutId = null;
                }
                reject(
                  new Error(
                    `Live-Verbindung geschlossen (Code ${code}${reason ? `: ${reason}` : ''}).`
                  )
                );
                return;
              }
              if (code !== 1000) {
                sendJson(ws, {
                  type: 'error',
                  code: 'CONNECTION_ERROR',
                  message: 'Die Sprachverbindung wurde unterbrochen. Der Textdialog bleibt verfügbar.',
                  retryable: true,
                });
              }
              cleanup();
            });
          });

          openingWs = undefined;
          if (closed) { upstreamWs.terminate(); return; }
          realtimeWs = upstreamWs;
          connectedModel = model;
          break;
        } catch (err) {
          if (timeoutId !== null) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
          if (socketRef) {
            try {
              (socketRef as WebSocket).close();
            } catch {
              // ignore
            }
          }
          connectedModel = '';
          realtimeWs = null;
          lastConnectError = err;

          openingWs = undefined;
          if (closed) return;
          const classified = classifyOpenAiError(err);
          if (classified.code !== 'MODEL_UNAVAILABLE') break;
        }
      }

      if (!realtimeWs) {
        if (closed) return;
        const classified = classifyOpenAiError(lastConnectError);
        sendJson(ws, {
          type: 'error',
          code: classified.code,
          message: classified.message,
          retryable: classified.retryable,
        });
        cleanup();
        return;
      }

      const latest = await store.get(sessionId);
      if (closed || !latest || (config.deployment && latest.status !== 'ACTIVE')) {
        cleanup();
        return;
      }
      if (!config.deployment && latest.status === 'READY') {
        const started = await store.update(sessionId, (state) => applyGameEvent(scenario, state, {
          id: `live_start_${randomUUID()}`, sessionId, type: 'SESSION_STARTED',
          source: 'SYSTEM', timestamp: Date.now(),
        }));
        currentState = started.state;
        sendJson(ws, { type: 'game_state', state: currentState });
      }

      sendJson(ws, {
        type: 'status',
        status: 'ACTIVE',
        model: connectedModel,
        avatarMode: 'simplified',
        message: resumingSession
          ? `Verbunden mit ${connectedModel} (Gespräch ab Pausenstand fortgesetzt • Audio aktiv)`
          : `Verbunden mit ${connectedModel} (Echtzeit-Sprachdialog aktiv • Vereinfachter Avatar)`,
      });

      if (!resumingSession) {
        try {
          if (realtimeWs.readyState === WebSocket.OPEN) {
            realtimeWs.send(
              JSON.stringify({
                type: 'conversation.item.create',
                item: {
                  type: 'message',
                  role: 'user',
                  content: [
                    {
                      type: 'input_text',
                      text: `Die Simulation beginnt jetzt. Sprich in deiner Rolle als ${scenario.patientProfile.displayName} (${scenario.patientProfile.age} Jahre) mit altersentsprechender Stimme und passendem Sprechtempo (${scenario.patientProfile.voiceDirective ?? 'ruhig und authentisch'}). Begrüße die Pflegekraft direkt auf Deutsch mit deiner ersten Äußerung: "${scenario.initialGreeting}"`,
                    },
                  ],
                },
              })
            );
            turns.request();
          }
        } catch {
          // ignore if immediately closed
        }
      }
      return;
    }

    if (msg.type === 'audio' && realtimeWs && realtimeWs.readyState === WebSocket.OPEN) {
      const data = typeof msg.data === 'string' ? msg.data : '';
      if (!data || data.length > 12_000 || data.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return;
      const now = Date.now();
      audioCredit = Math.min(128_000, audioCredit + (now - lastFrameTime) * 70);
      lastFrameTime = now;
      if (!allowFrame() || data.length > audioCredit || realtimeWs.bufferedAmount > 256 * 1024) {
        fail();
        return;
      }
      audioCredit -= data.length;
      audioSent = true;
      try {
        realtimeWs.send(
          JSON.stringify({
            type: 'input_audio_buffer.append',
            audio: data,
          })
        );
      } catch {
        // ignore transient frame error
      }
      return;
    }

    if (msg.type === 'text' && realtimeWs && realtimeWs.readyState === WebSocket.OPEN) {
      const text = typeof msg.text === 'string' ? msg.text.trim() : '';
      if (!text || text.length > 1200 || !allowText() || realtimeWs.bufferedAmount > 256 * 1024) {
        fail();
        return;
      }
      pendingWrites++;
      try {
        await saveTranscript('trainee', text, `live_text_${randomUUID()}`, 'text');
        if (closed) return;
        sendUpstream({
          type: 'conversation.item.create',
          item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] },
        });
        turns.request();
      } finally {
        pendingWrites--;
        checkDrain();
      }
    }
  }
  ws.on('message', (data, binary) => { void onClientMessage(data, binary).catch(fail); });
}
