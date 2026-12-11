import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';
import {
  applyGameEvent,
  buildRealtimeSessionPrompt,
  buildTranscriptionPrompt,
  getScenarioById,
  isResumedSimulation,
  LiveClientInitMessageSchema,
  ReportCommunicationIntentToolSchema,
  type GameEvent,
  type GameState,
  type ScenarioDefinition,
} from '@caresim/shared';
import type { ServerConfig } from '../config.js';
import type { SessionStore } from '../storage/sessionStore.js';
import { discoverGeminiModels } from './geminiTextClient.js';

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
  const lower = raw.toLowerCase();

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
            description: 'True, wenn eine physische Maßnahme nur behauptet statt ausgeführt wurde.',
          },
        },
        required: ['intentId', 'confidence', 'evidenceQuote'],
      },
    },
  ];
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === 1) {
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
  store: SessionStore
): void {
  let realtimeWs: WebSocket | null = null;
  let closed = false;
  let currentScenario: ScenarioDefinition | null = null;
  let currentState: GameState | null = null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    if (realtimeWs) {
      try {
        realtimeWs.close(1000, 'Session closed');
      } catch {
        // ignore close errors
      }
      realtimeWs = null;
    }
    if (activeBridges.get(sessionId)?.close === cleanup) {
      activeBridges.delete(sessionId);
    }
  };

  closeLiveBridgeForSession(sessionId);
  activeBridges.set(sessionId, {
    sessionId,
    close: cleanup,
    notifyActionContext: (summary: string) => {
      if (!realtimeWs || closed || realtimeWs.readyState !== WebSocket.OPEN) return;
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

  ws.on('message', async (rawData) => {
    if (closed) return;

    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(rawData.toString('utf-8')) as Record<string, unknown>;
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

    if (msg.type === 'init') {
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

      const init = parsedInit.data;
      const loadedState = await store.get(sessionId);
      if (!loadedState) {
        sendJson(ws, {
          type: 'error',
          code: 'SESSION_NOT_FOUND',
          message: `Sitzung "${sessionId}" wurde nicht gefunden.`,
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

      const byokKey = init.localByokApiKey?.trim();
      const effectiveApiKey = byokKey || config.geminiApiKey;

      if (!effectiveApiKey) {
        sendJson(ws, {
          type: 'error',
          code: 'MISSING_CREDENTIALS',
          message:
            'Kein OPENAI_API_KEY konfiguriert. Für die Live-KI-Simulation ist ein funktionierender OpenAI API-Schlüssel erforderlich.',
          retryable: false,
        });
        return;
      }

      sendJson(ws, {
        type: 'status',
        status: 'CONNECTING',
        message: 'Verbindung zur OpenAI Realtime API wird aufgebaut…',
      });

      let discoveredLiveModels: string[] = [];
      try {
        const discovered = await discoverGeminiModels(effectiveApiKey, 4000);
        discoveredLiveModels = discovered.liveModels;
      } catch (discErr) {
        const classified = classifyOpenAiError(discErr);
        console.error('[OpenAIRealtimeBridge] Model discovery failed:', extractErrorMessage(discErr));
        if (
          classified.code === 'INVALID_CREDENTIALS' ||
          classified.code === 'QUOTA_EXCEEDED' ||
          classified.code === 'AVATAR_NOT_SUPPORTED'
        ) {
          sendJson(ws, {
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
            ? [...discoveredLiveModels, config.liveModel, 'gpt-realtime', 'gpt-realtime-mini']
            : [config.liveModel, 'gpt-realtime', 'gpt-realtime-mini']
        )
      ).filter((m) => !m.includes('preview') && !m.includes('whisper') && !m.includes('translate'));

      const voiceName =
        scenario.patientProfile.voiceName?.trim() ||
        scenario.patientProfile.fallbackVoiceName?.trim() ||
        'alloy';
      const resumingSession = isResumedSimulation(currentState);
      const systemPrompt = buildRealtimeSessionPrompt(scenario, currentState);
      const tools = buildRealtimeTools(scenario);

      let connectedModel = '';
      let lastConnectError: unknown = null;
      const unavailableModels = new Set<string>();

      for (const model of candidateModels) {
        if (closed) return;
        if (unavailableModels.has(model)) continue;

        let socketRef: WebSocket | null = null;
        let setupConfirmed = false;
        let connectTimedOut = false;
        let timeoutId: ReturnType<typeof setTimeout> | null = null;

        try {
          const upstreamWs = await new Promise<WebSocket>((resolve, reject) => {
            timeoutId = setTimeout(() => {
              connectTimedOut = true;
              reject(new Error(`Zeitüberschreitung beim Live-Handshake für ${model} (8s)`));
            }, 8000);

            const candidateWs = new WebSocket(
              `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`,
              {
                headers: {
                  Authorization: `Bearer ${effectiveApiKey}`,
                },
              }
            );
            socketRef = candidateWs;

            candidateWs.on('message', async (data) => {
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
                          model: 'gpt-4o-transcribe',
                          language: 'de',
                          prompt: buildTranscriptionPrompt(scenario),
                        },
                        turn_detection: {
                          type: 'server_vad',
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
                }
                return;
              }

              if (eventType === 'error') {
                const errObj = payload.error as { message?: string } | undefined;
                const errMsg = errObj?.message || 'OpenAI Realtime-Fehler.';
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
                return;
              }

              if (eventType === 'input_audio_buffer.speech_started') {
                sendJson(ws, { type: 'interrupted' });
                return;
              }

              if (
                eventType === 'response.output_audio.delta' ||
                eventType === 'response.audio.delta'
              ) {
                const delta = typeof payload.delta === 'string' ? payload.delta : '';
                if (delta) {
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
                if (delta) {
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
                if (transcript) {
                  sendJson(ws, {
                    type: 'transcript',
                    speaker: 'trainee',
                    text: transcript,
                    isPartial: false,
                  });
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

                if (callId && fnName) {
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
                      const latestState = (await store.get(sessionId)) ?? currentState;
                      const event: GameEvent = {
                        id: `ai_intent_${randomUUID()}`,
                        sessionId,
                        type: 'COMMUNICATION_INTENT',
                        intentId,
                        confidence: args.confidence,
                        source: 'VOICE_AI',
                        timestamp: Date.now(),
                      };

                      const result = applyGameEvent(currentScenario, latestState, event);
                      currentState = result.state;
                      await store.save(currentState);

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

                  if (candidateWs.readyState === WebSocket.OPEN) {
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
                      candidateWs.send(JSON.stringify({ type: 'response.create' }));
                    } catch {
                      // ignore if closed
                    }
                  }
                }
                return;
              }

              if (eventType === 'response.done') {
                const respObj = payload.response as
                  | { status?: string; status_details?: { error?: { message?: string } } }
                  | undefined;
                if (respObj?.status === 'failed') {
                  const failMsg =
                    respObj.status_details?.error?.message ||
                    'OpenAI Realtime-Antwort fehlgeschlagen.';
                  const classified = classifyOpenAiError(failMsg);
                  sendJson(ws, {
                    type: 'error',
                    code: classified.code,
                    message: classified.message,
                    retryable: classified.retryable,
                  });
                }
                sendJson(ws, { type: 'turn_complete' });
              }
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
            });

            candidateWs.on('close', (code, reasonBuf) => {
              if (connectTimedOut || closed) return;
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
                  message: `Live-Verbindung unerwartet beendet (Code ${code}${reason ? `: ${reason}` : ''}).`,
                  retryable: true,
                });
              }
            });
          });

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
          console.error(`[OpenAIRealtimeBridge] Connect attempt failed (${model}):`, extractErrorMessage(err));

          if (classified.code === 'INVALID_CREDENTIALS' || classified.code === 'QUOTA_EXCEEDED') {
            sendJson(ws, {
              type: 'error',
              code: classified.code,
              message: classified.message,
              retryable: classified.retryable,
            });
            cleanup();
            return;
          }
        }
      }

      if (!realtimeWs) {
        const classified = classifyOpenAiError(lastConnectError);
        sendJson(ws, {
          type: 'error',
          code: classified.code,
          message: classified.message,
          retryable: classified.retryable,
        });
        return;
      }

      const latest = await store.get(sessionId);
      if (latest && latest.status === 'READY') {
        const started = applyGameEvent(scenario, latest, {
          id: `live_start_${randomUUID()}`,
          sessionId,
          type: 'SESSION_STARTED',
          source: 'SYSTEM',
          timestamp: Date.now(),
        });
        currentState = started.state;
        await store.save(currentState);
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
            realtimeWs.send(JSON.stringify({ type: 'response.create' }));
          }
        } catch {
          // ignore if immediately closed
        }
      }
      return;
    }

    if (msg.type === 'audio' && realtimeWs && realtimeWs.readyState === WebSocket.OPEN) {
      const data = typeof msg.data === 'string' ? msg.data : '';
      if (!data) return;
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
      if (!text) return;
      try {
        realtimeWs.send(
          JSON.stringify({
            type: 'conversation.item.create',
            item: {
              type: 'message',
              role: 'user',
              content: [{ type: 'input_text', text }],
            },
          })
        );
        realtimeWs.send(JSON.stringify({ type: 'response.create' }));
      } catch {
        sendJson(ws, {
          type: 'error',
          code: 'CONNECTION_ERROR',
          message: 'Nachricht konnte nicht an die Live-Sitzung gesendet werden.',
          retryable: true,
        });
      }
    }
  });
}
