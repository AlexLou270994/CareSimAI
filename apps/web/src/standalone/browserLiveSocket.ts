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
import { discoverGeminiModels } from './browserGeminiClient';
import { browserSessionStore } from './browserSessionStore';

const DEFAULT_LIVE_MODEL = 'gpt-realtime';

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
  sessionId: string;
  close: () => void;
  finish: () => Promise<boolean>;
  notifyActionContext: (summary: string) => void;
}

const activeBridges = new Map<string, LiveBridgeHandle>();

export function notifyLiveSessionActionContext(sessionId: string, summary: string): void {
  activeBridges.get(sessionId)?.notifyActionContext(summary);
}

export function closeLiveBridgeForSession(sessionId: string): void {
  const existing = activeBridges.get(sessionId);
  if (existing) {
    existing.close();
    activeBridges.delete(sessionId);
  }
}

export function finishLiveBridgeForSession(sessionId: string): Promise<boolean> | undefined {
  return activeBridges.get(sessionId)?.finish();
}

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
  const payload = err as { error?: { code?: string }; code?: string } | undefined;
  const lower = `${payload?.error?.code ?? payload?.code ?? ''} ${raw}`.toLowerCase();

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
      message: `API-Schlüssel ungültig oder abgelehnt (${raw}). Bitte prüfen Sie Ihren OpenAI API-Key.`,
      retryable: false,
    };
  }
  if (lower.includes('permission') || lower.includes('403') || lower.includes('allowlist')) {
    return {
      code: 'AVATAR_NOT_SUPPORTED',
      message: `Fehlende Berechtigung / Freischaltung für diesen Modus (${raw}).`,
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
    lower.includes('billing')
  ) {
    const isBilling =
      lower.includes('no credits') ||
      lower.includes('insufficient_quota') ||
      lower.includes('billing');
    return {
      code: 'QUOTA_EXCEEDED',
      message: isBilling
        ? `OpenAI-Guthaben erschöpft (${raw}). Bitte Guthaben unter platform.openai.com/settings/organization/billing/ aufladen.`
        : `API-Limit (Quota/Rate-Limit) erreicht (${raw}). Bitte kurz warten und erneut verbinden.`,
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
      message: `Modell oder Modalität nicht verfügbar (${raw}).`,
      retryable: false,
    };
  }
  return {
    code: 'CONNECTION_ERROR',
    message: `Echtzeit-Verbindungsfehler: ${raw}`,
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
            description:
              'True, wenn eine physische Maßnahme nur behauptet statt ausgeführt wurde.',
          },
        },
        required: ['intentId', 'confidence', 'evidenceQuote'],
      },
    },
  ];
}

function readSessionStorageKey(): string | undefined {
  try {
    if (window.sessionStorage.getItem('CARESIM_BYOK_ENABLED') !== '1') return undefined;
    const key = window.sessionStorage.getItem('CARESIM_BYOK_KEY')?.trim();
    return key && key.length >= 10 ? key : undefined;
  } catch {
    return undefined;
  }
}

/**
 * WebSocket-kompatible direkte Browser-Verbindung zur OpenAI Realtime API
 * für die GitHub Pages Standalone-Edition.
 */
export class BrowserLiveSocket {
  readyState = 0; // CONNECTING
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onclose: ((ev: CloseEvent) => void) | null = null;

  private realtimeWs: WebSocket | null = null;
  private closed = false;
  private currentScenario: ScenarioDefinition | null = null;
  private currentState: GameState | null = null;

  private readonly turns = new RealtimeTurns(
    () => this.sendUpstream({ type: 'response.create' }),
    () => this.cleanup(true),
  );
  private readonly transcribing = new Set<string>();
  private readonly transcribed = new Set<string>();
  private speechItem?: string;
  private hadAudio = false;
  private fencePending = false;
  private commitPending = false;
  private incomplete = false;
  private finishing?: Promise<boolean>;
  private resolveFinish?: (complete: boolean) => void;
  private drainTimer?: ReturnType<typeof setTimeout>;

  private sendUpstream(message: Record<string, unknown>): void {
    if (!this.closed && this.realtimeWs?.readyState === 1) this.realtimeWs.send(JSON.stringify(message));
  }

  private hasPendingSpeech(): boolean {
    return this.turns.busy || this.transcribing.size > 0 || Boolean(this.speechItem) ||
      this.fencePending || this.commitPending;
  }

  finish(): Promise<boolean> {
    if (this.finishing) return this.finishing;
    this.finishing = new Promise((resolve) => { this.resolveFinish = resolve; });
    this.drainTimer = setTimeout(() => this.cleanup(true), 12_000);
    if (this.hadAudio && this.realtimeWs?.readyState === 1) {
      this.fencePending = true;
      this.sendUpstream({ type: 'session.update', session: { type: 'realtime' } });
    }
    this.checkDrain();
    return this.finishing;
  }

  private checkDrain(): void {
    if (this.resolveFinish && !this.hasPendingSpeech()) {
      if (!this.incomplete) this.emit({ type: 'turn_complete' });
      this.cleanup(true);
    }
  }

  constructor(private readonly sessionId: string) {
    closeLiveBridgeForSession(sessionId);
    activeBridges.set(sessionId, {
      sessionId,
      close: () => this.cleanup(false),
      finish: () => this.finish(),
      notifyActionContext: (summary: string) => {
        if (!this.realtimeWs || this.closed || this.finishing || this.realtimeWs.readyState !== 1) return;
        try {
          this.realtimeWs.send(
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
          // ignore context update errors
        }
      },
    });

    queueMicrotask(() => {
      if (this.closed) return;
      this.readyState = 1; // OPEN
      this.onopen?.(new Event('open'));
    });
  }

  private emit(payload: Record<string, unknown>): void {
    if (this.closed || this.readyState !== 1) return;
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(payload) }));
  }

  private cleanup(fireOnClose: boolean): void {
    if (this.closed) return;
    const complete = !this.incomplete && !this.hasPendingSpeech();
    this.closed = true;
    clearTimeout(this.drainTimer);
    this.turns.close();
    if (!complete) {
      const state = browserSessionStore.get(this.sessionId);
      if (state) browserSessionStore.save({ ...state, liveTranscriptIncomplete: true });
    }
    this.resolveFinish?.(complete);
    this.resolveFinish = undefined;
    this.readyState = 3; // CLOSED
    if (this.realtimeWs) {
      try {
        this.realtimeWs.close(1000, 'Session closed');
      } catch {
        // ignore
      }
      this.realtimeWs = null;
    }
    activeBridges.delete(this.sessionId);
    if (fireOnClose) {
      this.onclose?.(new CloseEvent('close', { code: 1000 }));
    }
  }

  close(): void {
    this.cleanup(true);
  }

  send(rawData: string): void {
    if (this.closed || this.readyState !== 1) return;
    void this.handleClientMessage(rawData);
  }

  private async handleClientMessage(rawData: string): Promise<void> {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawData) as Record<string, unknown>;
    } catch {
      this.emit({
        type: 'error',
        code: 'INVALID_MESSAGE',
        message: 'Ungültige JSON-Nachricht im Live-Transport empfangen.',
        retryable: false,
      });
      return;
    }

    if (msg.type === 'stop') {
      this.cleanup(true);
      return;
    }

    if (this.finishing) return;

    if (msg.type === 'init') {
      await this.handleInit(msg);
      return;
    }

    if (msg.type === 'audio' && this.realtimeWs && this.realtimeWs.readyState === 1) {
      const data = typeof msg.data === 'string' ? msg.data : '';
      if (!data) return;
      this.hadAudio = true;
      try {
        this.realtimeWs.send(
          JSON.stringify({
            type: 'input_audio_buffer.append',
            audio: data,
          })
        );
      } catch {
        // ignore transient errors
      }
      return;
    }

    if (msg.type === 'text' && this.realtimeWs && this.realtimeWs.readyState === 1) {
      const text = typeof msg.text === 'string' ? msg.text.trim() : '';
      if (!text) return;
      try {
        this.realtimeWs.send(
          JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'message',
              role: 'user',
              content: [{ type: 'input_text', text }],
            },
          })
        );
        this.turns.request();
      } catch {
        this.emit({
          type: 'error',
          code: 'CONNECTION_ERROR',
          message: 'Nachricht konnte nicht an die Live-Sitzung gesendet werden.',
          retryable: true,
        });
      }
    }
  }

  private async handleInit(msg: Record<string, unknown>): Promise<void> {
    const parsedInit = LiveClientInitMessageSchema.safeParse(msg);
    if (!parsedInit.success) {
      this.emit({
        type: 'error',
        code: 'INVALID_MESSAGE',
        message: 'Ungültige Live-Initialisierungsparameter.',
        retryable: false,
      });
      return;
    }

    const init = parsedInit.data;
    const loadedState = browserSessionStore.get(this.sessionId);
    if (!loadedState) {
      this.emit({
        type: 'error',
        code: 'SESSION_NOT_FOUND',
        message: `Sitzung "${this.sessionId}" wurde nicht gefunden.`,
        retryable: false,
      });
      return;
    }

    const scenario = getScenarioById(loadedState.scenarioId);
    if (!scenario) {
      this.emit({
        type: 'error',
        code: 'SESSION_NOT_FOUND',
        message: 'Zugehöriges Szenario nicht gefunden.',
        retryable: false,
      });
      return;
    }

    this.currentScenario = scenario;
    this.currentState = loadedState;

    const apiKey = init.localByokApiKey?.trim() || readSessionStorageKey();
    if (!apiKey) {
      this.emit({
        type: 'error',
        code: 'MISSING_CREDENTIALS',
        message:
          'Kein OpenAI API-Schlüssel vorhanden. Bitte unter „Einstellungen“ eingeben und testen.',
        retryable: false,
      });
      return;
    }

    this.emit({
      type: 'status',
      status: 'CONNECTING',
      message: 'Verbindung zur OpenAI Realtime API wird aufgebaut…',
    });

    let discoveredLiveModels: string[] = [];
    try {
      const discovered = await discoverGeminiModels(apiKey, 4000);
      discoveredLiveModels = discovered.liveModels;
    } catch (discErr) {
      const classified = classifyOpenAiError(discErr);
      if (
        classified.code === 'INVALID_CREDENTIALS' ||
        classified.code === 'QUOTA_EXCEEDED' ||
        classified.code === 'AVATAR_NOT_SUPPORTED'
      ) {
        this.emit({
          type: 'error',
          code: classified.code,
          message: classified.message,
          retryable: classified.retryable,
        });
        return;
      }
    }

    const candidateModels = Array.from(
      new Set(
        discoveredLiveModels.length > 0
          ? [...discoveredLiveModels, DEFAULT_LIVE_MODEL, 'gpt-realtime-mini']
          : [DEFAULT_LIVE_MODEL, 'gpt-realtime-mini']
      )
    ).filter((m) => !m.includes('preview') && !m.includes('whisper') && !m.includes('translate'));

    const voiceName =
      scenario.patientProfile.voiceName?.trim() ||
      scenario.patientProfile.fallbackVoiceName?.trim() ||
      'alloy';
    const resumingSession = isResumedSimulation(this.currentState);
    const systemPrompt = buildRealtimeSessionPrompt(scenario, this.currentState);
    const tools = buildRealtimeTools(scenario);

    let connectedModel = '';
    let lastConnectError: unknown = null;
    const unavailableModels = new Set<string>();

    for (const model of candidateModels) {
      if (this.closed) return;
      if (unavailableModels.has(model)) continue;

      let socketRef: WebSocket | null = null;
      let setupConfirmed = false;
      let connectTimedOut = false;
      let timeoutId: number | null = null;

      try {
        const ws = await new Promise<WebSocket>((resolve, reject) => {
          timeoutId = window.setTimeout(() => {
            connectTimedOut = true;
            reject(new Error(`Zeitüberschreitung beim Live-Handshake für ${model} (8s)`));
          }, 8000);

          const protocols = ['realtime', `openai-insecure-api-key.${apiKey}`];
          const candidateWs = new WebSocket(
            `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
            protocols
          );
          socketRef = candidateWs;

          candidateWs.onmessage = (ev: MessageEvent) => {
            if (this.closed || connectTimedOut) return;
            let payload: Record<string, unknown>;
            try {
              payload = JSON.parse(String(ev.data)) as Record<string, unknown>;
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
                        model: 'gpt-4o-transcribe',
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
                },
              };

              if (candidateWs.readyState === 1) {
                candidateWs.send(JSON.stringify(updateMsg));
              }
              return;
            }

            if (eventType === 'session.updated') {
              if (!setupConfirmed) {
                setupConfirmed = true;
                if (timeoutId !== null) {
                  window.clearTimeout(timeoutId);
                  timeoutId = null;
                }
                resolve(candidateWs);
              } else if (this.fencePending) {
                this.fencePending = false;
                if (this.speechItem && !this.transcribing.has(this.speechItem)) {
                  this.commitPending = true;
                  this.sendUpstream({ type: 'input_audio_buffer.commit' });
                }
                this.checkDrain();
              }
              return;
            }

            if (eventType === 'error') {
              const errObj = payload.error as { message?: string } | undefined;
              const errMsg = errObj?.message || 'OpenAI Realtime-Fehler.';
              if (!setupConfirmed) {
                connectTimedOut = true;
                if (timeoutId !== null) {
                  window.clearTimeout(timeoutId);
                  timeoutId = null;
                }
                reject(payload.error ?? new Error(errMsg));
                return;
              }
              const classified = classifyOpenAiError(payload);
              this.emit({
                type: 'error',
                code: classified.code,
                message: classified.message,
                retryable: classified.retryable,
              });
              this.cleanup(true);
              return;
            }

            if (eventType === 'response.created') {
              const id = realtimeResponseId((payload.response as { id?: unknown } | undefined)?.id);
              if (id) this.turns.created(id);
              return;
            }

            if (eventType === 'input_audio_buffer.speech_started') {
              this.speechItem = realtimeResponseId(payload.item_id);
              this.emit({ type: 'interrupted' });
              return;
            }

            if (eventType === 'input_audio_buffer.committed') {
              const id = realtimeResponseId(payload.item_id);
              if (!id || this.transcribing.has(id) || this.transcribed.has(id)) return;
              this.speechItem = undefined;
              this.transcribing.add(id);
              const manual = this.commitPending;
              this.commitPending = false;
              if (!manual) this.turns.request();
              return;
            }

            if (eventType === 'conversation.item.input_audio_transcription.failed') {
              const id = realtimeResponseId(payload.item_id);
              if (id && this.transcribing.delete(id)) {
                this.transcribed.add(id);
                this.incomplete = true;
              }
              this.checkDrain();
              return;
            }

            const responseId = realtimeResponseId(payload.response_id);
            if (
              eventType === 'response.output_audio.delta' ||
              eventType === 'response.audio.delta'
            ) {
              const delta = typeof payload.delta === 'string' ? payload.delta : '';
              if (delta && responseId && this.turns.owns(responseId)) {
                this.emit({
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
              if (delta && responseId && this.turns.owns(responseId)) {
                this.emit({
                  type: 'transcript',
                  speaker: 'patient',
                  text: delta,
                  isPartial: true,
                });
              }
              return;
            }

            if (eventType === 'conversation.item.input_audio_transcription.completed') {
              const id = realtimeResponseId(payload.item_id);
              if (!id || !this.transcribing.delete(id)) return;
              this.transcribed.add(id);
              const transcript =
                typeof payload.transcript === 'string' ? payload.transcript : '';
              if (transcript) {
                this.emit({
                  type: 'transcript',
                  speaker: 'trainee',
                  text: transcript,
                  isPartial: false,
                });
              }
              if (!this.turns.busy) this.emit({ type: 'turn_complete' });
              this.checkDrain();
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

              if (responseId && realtimeResponseId(callId) && fnName && this.turns.startTool(responseId, callId)) {
                let outputPayload: Record<string, unknown>;
                if (
                  fnName === 'report_communication_intent' &&
                  this.currentScenario &&
                  this.currentState
                ) {
                  const parsedArgs = ReportCommunicationIntentToolSchema.safeParse(rawArgs);
                  if (parsedArgs.success) {
                    const args = parsedArgs.data;
                    const intentId = args.isClaimedActionOnly
                      ? 'intent_claimed_action_only'
                      : args.intentId;
                    const latestState =
                      browserSessionStore.get(this.sessionId) ?? this.currentState;
                    const event: GameEvent = {
                      id: `ai_intent_${callId}`,
                      sessionId: this.sessionId,
                      type: 'COMMUNICATION_INTENT',
                      intentId,
                      confidence: args.confidence,
                      source: 'VOICE_AI',
                      timestamp: Date.now(),
                    };

                    const result = applyGameEvent(this.currentScenario, latestState, event);
                    this.currentState = result.state;
                    browserSessionStore.save(this.currentState);

                    this.emit({
                      type: 'game_state',
                      state: this.currentState,
                      accepted: result.accepted,
                      rejectionReason: result.rejectionReason,
                      pointsDelta: result.pointsDelta,
                    });

                    outputPayload = {
                      accepted: result.accepted,
                      pointsDelta: result.pointsDelta,
                      patientState: this.currentState.patientState,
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

                if (candidateWs.readyState === 1) {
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
                    this.turns.toolSent(responseId, callId);
                    this.checkDrain();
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
              const responseId = realtimeResponseId(response?.id);
              if (!responseId || !this.turns.owns(responseId)) return;
              const completed = response?.status === 'completed';
              if (completed) {
                const content = (response?.output ?? []).flatMap((item) => item.content ?? []);
                const fullText = content.map((item) =>
                  item.type === 'output_audio' ? item.transcript : item.type === 'output_text' ? item.text : ''
                ).filter(Boolean).join(' ');
                if (fullText) this.emit({ type: 'transcript', speaker: 'patient', text: fullText, isPartial: false });
              } else {
                this.incomplete ||= Boolean(this.finishing) || response?.status !== 'cancelled';
                this.emit({ type: 'interrupted' });
              }
              this.emit({ type: 'turn_complete' });
              if (response?.status === 'failed') {
                this.emit({ type: 'error', ...classifyOpenAiError({ error: response.status_details?.error }) });
                this.cleanup(true);
                return;
              }
              const calls = (response?.output ?? []).flatMap((item) => {
                const callId = realtimeResponseId(item.call_id);
                return item.type === 'function_call' && callId && (!item.status || item.status === 'completed') ? [callId] : [];
              });
              this.turns.done(responseId, completed, calls);
              this.checkDrain();
            }
          };

          candidateWs.onerror = () => {
            if (connectTimedOut || this.closed) return;
            if (!setupConfirmed) {
              connectTimedOut = true;
              if (timeoutId !== null) {
                window.clearTimeout(timeoutId);
                timeoutId = null;
              }
              reject(new Error('WebSocket-Verbindung zu OpenAI Realtime fehlgeschlagen.'));
              return;
            }
            this.emit({
              type: 'error',
              code: 'CONNECTION_ERROR',
              message: 'Verbindung zum OpenAI Realtime-Dienst unterbrochen.',
              retryable: true,
            });
            this.cleanup(true);
          };

          candidateWs.onclose = (closeEvent: CloseEvent) => {
            if (connectTimedOut || this.closed) return;
            const reason = closeEvent?.reason || '';
            const code = closeEvent?.code ?? 1000;
            if (!setupConfirmed) {
              connectTimedOut = true;
              if (timeoutId !== null) {
                window.clearTimeout(timeoutId);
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
              this.emit({
                type: 'error',
                code: 'CONNECTION_ERROR',
                message: `Live-Verbindung unerwartet beendet (Code ${code}${reason ? `: ${reason}` : ''}).`,
                retryable: true,
              });
            }
            this.cleanup(true);
          };
        });

        this.realtimeWs = ws;
        connectedModel = model;
        break;
      } catch (err) {
        if (timeoutId !== null) {
          window.clearTimeout(timeoutId);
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
        this.realtimeWs = null;
        lastConnectError = err;

        const lowerErr = extractErrorMessage(err).toLowerCase();
        if (
          lowerErr.includes('404') ||
          lowerErr.includes('model_not_found') ||
          lowerErr.includes('not found') ||
          lowerErr.includes('no longer available')
        ) {
          unavailableModels.add(model);
        }
        const classified = classifyOpenAiError(err);
        if (classified.code === 'INVALID_CREDENTIALS' || classified.code === 'QUOTA_EXCEEDED') {
          this.emit({
            type: 'error',
            code: classified.code,
            message: classified.message,
            retryable: classified.retryable,
          });
          this.cleanup(false);
          return;
        }
      }
    }

    if (!this.realtimeWs) {
      const classified = classifyOpenAiError(lastConnectError);
      this.emit({
        type: 'error',
        code: classified.code,
        message: classified.message,
        retryable: classified.retryable,
      });
      return;
    }

    const latest = browserSessionStore.get(this.sessionId);
    if (latest && latest.status === 'READY') {
      const started = applyGameEvent(scenario, latest, {
        id: `live_start_${crypto.randomUUID()}`,
        sessionId: this.sessionId,
        type: 'SESSION_STARTED',
        source: 'SYSTEM',
        timestamp: Date.now(),
      });
      this.currentState = started.state;
      browserSessionStore.save(this.currentState);
      this.emit({ type: 'game_state', state: this.currentState });
    }

    this.emit({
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
        if (this.realtimeWs.readyState === 1) {
          this.realtimeWs.send(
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
          this.turns.request();
        }
      } catch {
        // ignore if immediately closed
      }
    }
  }
}
