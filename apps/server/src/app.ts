import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  applyGameEvent,
  ChatTurnRequestSchema,
  computeDebriefing,
  CreateSessionRequestSchema,
  createInitialGameState,
  getScenarioById,
  SCENARIOS,
  SubmitGameEventRequestSchema,
  type GameEvent,
} from '@caresim/shared';
import { getServerCapabilities, loadServerConfig, type ServerConfig } from './config.js';
import {
  attachLiveWebSocketHandler,
  closeLiveBridgeForSession,
  notifyLiveSessionActionContext,
} from './live/geminiLiveBridge.js';
import {
  discoverGeminiModels,
  evaluateEmpathyAndCommunication,
  generateDebriefNarrative,
  generatePatientTextTurn,
} from './live/geminiTextClient.js';
import { SessionStore } from './storage/sessionStore.js';

const AppendTranscriptSchema = z.object({
  speaker: z.enum(['trainee', 'patient', 'system']),
  text: z.string().trim().min(1).max(2000),
  source: z.enum(['voice', 'text', 'local', 'system']).default('voice'),
});

const DebriefRequestSchema = z.object({
  includeEmpathyEvaluation: z.boolean().optional().default(true),
  includeAiNarrative: z.boolean().optional().default(false),
  forceRefresh: z.boolean().optional().default(false),
  localByokApiKey: z.string().trim().min(10).max(256).optional(),
});

const TestApiKeySchema = z.object({
  localByokApiKey: z.string().trim().min(10).max(256).optional(),
});

export interface BuildAppOptions {
  config?: ServerConfig;
  store?: SessionStore;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? loadServerConfig();
  const store = options.store ?? new SessionStore(config.dataFilePath);

  const hasServerCreds = Boolean(config.geminiApiKey || config.googleCloudProject);
  const resolveLiveCredentials = (localByokApiKey?: string) => {
    const byokKey = localByokApiKey?.trim() || undefined;
    return {
      byokKey,
      hasCreds: Boolean(byokKey || hasServerCreds),
    };
  };

  const classifyAiHttpError = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    const lower = msg.toLowerCase();
    const isAuthError =
      lower.includes('no_api_credentials') ||
      lower.includes('401') ||
      lower.includes('403') ||
      lower.includes('invalid_api_key') ||
      lower.includes('incorrect api key') ||
      lower.includes('api key not valid') ||
      lower.includes('permission');
    const statusCode = isAuthError
      ? 401
      : lower.includes('429') ||
          lower.includes('quota') ||
          lower.includes('no credits') ||
          lower.includes('billing')
      ? 429
      : 502;
    return { msg, isAuthError, statusCode };
  };

  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  await app.register(websocket);

  // Gesundheits- und Fähigkeitsstatus (ohne geheime Schlüssel preiszugeben!)
  app.get('/api/health', async () => {
    return {
      ok: true,
      capabilities: getServerCapabilities(config),
    };
  });

  // Verfügbare Pflegeszenarien abrufen
  app.get('/api/scenarios', async () => {
    return {
      scenarios: SCENARIOS,
    };
  });

  // Bisherige Durchläufe (datensparsam: nur fiktive Übungsstatistiken)
  app.get('/api/sessions', async () => {
    const summaries = await store.listSummaries();
    return { sessions: summaries };
  });

  // Neue Simulationssitzung anlegen
  app.post('/api/sessions', async (request, reply) => {
    const parsed = CreateSessionRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: 'Ungültige Anfrage zur Sitzungserstellung.',
        details: parsed.error.flatten(),
      });
    }

    const scenario = getScenarioById(parsed.data.scenarioId);
    if (!scenario) {
      return reply.code(404).send({
        error: 'SCENARIO_NOT_FOUND',
        message: `Szenario "${parsed.data.scenarioId}" existiert nicht.`,
      });
    }

    const { hasCreds } = resolveLiveCredentials(parsed.data.localByokApiKey);
    if (!hasCreds) {
      return reply.code(401).send({
        error: 'MISSING_API_CREDENTIALS',
        message:
          'Für den Start einer Simulation ist ein funktionierender Gemini API-Schlüssel erforderlich. Bitte unter „Einstellungen“ eingeben und testen.',
      });
    }

    const sessionId = randomUUID();
    const initialState = createInitialGameState(
      scenario,
      sessionId,
      parsed.data.mode,
      Date.now(),
      parsed.data.traineeName
    );
    await store.save(initialState);

    return reply.code(201).send({
      state: initialState,
      scenario,
    });
  });

  // Sitzungszustand + Auswertung laden
  app.get<{ Params: { id: string } }>('/api/sessions/:id', async (request, reply) => {
    const state = await store.get(request.params.id);
    if (!state) {
      return reply.code(404).send({
        error: 'SESSION_NOT_FOUND',
        message: 'Sitzung nicht gefunden.',
      });
    }
    const scenario = getScenarioById(state.scenarioId);
    if (!scenario) {
      return reply.code(500).send({
        error: 'SCENARIO_MISSING',
        message: 'Szenariodefinition nicht mehr verfügbar.',
      });
    }

    const isEnded = state.status === 'COMPLETED' || state.status === 'FAILED';
    return {
      state,
      scenario,
      debriefing: isEnded ? computeDebriefing(scenario, state) : undefined,
    };
  });

  // Autoritative Ereignisverarbeitung (Aktionen, Beobachtungen, Statuswechsel, Dokumentation)
  app.post<{ Params: { id: string } }>(
    '/api/sessions/:id/events',
    async (request, reply) => {
      const state = await store.get(request.params.id);
      if (!state) {
        return reply.code(404).send({
          error: 'SESSION_NOT_FOUND',
          message: 'Sitzung nicht gefunden.',
        });
      }
      const scenario = getScenarioById(state.scenarioId);
      if (!scenario) {
        return reply.code(500).send({
          error: 'SCENARIO_MISSING',
          message: 'Szenario nicht gefunden.',
        });
      }

      const parsed = SubmitGameEventRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'INVALID_EVENT',
          message: 'Ungültiges Spielereignis.',
          details: parsed.error.flatten(),
        });
      }

      const event: GameEvent = {
        id: `ev_${randomUUID()}`,
        sessionId: state.sessionId,
        type: parsed.data.type,
        actionId: parsed.data.actionId,
        intentId: parsed.data.intentId,
        confidence: parsed.data.confidence,
        source: parsed.data.source,
        documentationText: parsed.data.documentationText,
        timestamp: Date.now(),
      };

      const result = applyGameEvent(scenario, state, event);

      if (result.accepted) {
        // Falls eine Aktion eine Patientenreaktion auslöst, im Transkript festhalten (außer bei Live-Audio, dort spricht ggf. die Rolle)
        if (result.patientReaction && state.mode === 'local') {
          result.state.transcript.push({
            id: `tr_act_${randomUUID()}`,
            speaker: 'patient',
            text: result.patientReaction,
            timestamp: Date.now(),
            source: 'local',
          });
        }
        await store.save(result.state);

        if (
          (event.type === 'ACTION_SELECTED' || event.type === 'OBSERVATION_COMPLETED') &&
          event.actionId
        ) {
          const action = scenario.actions.find((a) => a.id === event.actionId);
          if (action) {
            const extraHint =
              event.type === 'OBSERVATION_COMPLETED' && result.unlockedObservation
                ? ' Frage in deiner Patientenrolle bei passender Gelegenheit natürlich nach, was diese gemessenen Werte bedeuten, falls die Pflegekraft sie dir noch nicht erklärt hat.'
                : '';
            notifyLiveSessionActionContext(
              state.sessionId,
              `Die Pflegekraft hat soeben diese Maßnahme/Kontrolle tatsächlich ausgeführt: "${action.label}". ${result.unlockedObservation ?? ''} Neuer Patientenzustand: ${result.state.patientState}.${extraHint}`
            );
          }
        }

        if (result.state.status === 'COMPLETED' || result.state.status === 'FAILED') {
          closeLiveBridgeForSession(state.sessionId);
        }
      }

      const isEnded =
        result.state.status === 'COMPLETED' || result.state.status === 'FAILED';

      return {
        accepted: result.accepted,
        rejectionReason: result.rejectionReason,
        state: result.state,
        patientReaction: result.patientReaction,
        unlockedObservation: result.unlockedObservation,
        pointsDelta: result.pointsDelta,
        debriefing: isEnded ? computeDebriefing(scenario, result.state) : undefined,
      };
    }
  );

  // Dialog-Turn über Text / Lokalen Dialog / Live-Text-Fallback
  app.post<{ Params: { id: string } }>(
    '/api/sessions/:id/chat',
    async (request, reply) => {
      const state = await store.get(request.params.id);
      if (!state) {
        return reply.code(404).send({
          error: 'SESSION_NOT_FOUND',
          message: 'Sitzung nicht gefunden.',
        });
      }
      const scenario = getScenarioById(state.scenarioId);
      if (!scenario) {
        return reply.code(500).send({
          error: 'SCENARIO_MISSING',
          message: 'Szenario nicht gefunden.',
        });
      }
      if (state.status === 'COMPLETED' || state.status === 'FAILED') {
        return reply.code(409).send({
          error: 'SESSION_ENDED',
          message: 'Die Simulation ist bereits beendet.',
        });
      }
      if (state.status === 'PAUSED') {
        return reply.code(409).send({
          error: 'SESSION_PAUSED',
          message: 'Die Simulation ist pausiert. Bitte zuerst fortsetzen.',
        });
      }

      const parsed = ChatTurnRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'VALIDATION_ERROR',
          message: 'Ungültige Chat-Nachricht.',
          details: parsed.error.flatten(),
        });
      }

      const { message, inputMethod, localByokApiKey } = parsed.data;
      const { byokKey, hasCreds } = resolveLiveCredentials(localByokApiKey);
      if (!hasCreds) {
        return reply.code(401).send({
          error: 'MISSING_API_CREDENTIALS',
          message:
            'Für den KI-Patientendialog ist ein funktionierender OpenAI API-Schlüssel erforderlich. Bitte unter „Einstellungen“ eingeben und testen.',
        });
      }

      let nextState = state;
      if (nextState.status === 'READY' || nextState.status === 'CONNECTING') {
        const startRes = applyGameEvent(scenario, nextState, {
          id: `ev_autostart_${randomUUID()}`,
          sessionId: state.sessionId,
          type: 'SESSION_STARTED',
          source: 'SYSTEM',
          timestamp: Date.now(),
        });
        nextState = startRes.state;
      }

      const now = Date.now();

      nextState.transcript.push({
        id: `tr_in_${randomUUID()}`,
        speaker: 'trainee',
        text: message,
        timestamp: now,
        source: inputMethod,
      });

      try {
        const aiRes = await generatePatientTextTurn(
          config,
          scenario,
          nextState,
          message,
          byokKey
        );

        let pointsDelta = 0;
        const resolvedIntentId = aiRes.isClaimedActionOnly
          ? 'intent_claimed_action_only'
          : aiRes.detectedIntentId;

        if (resolvedIntentId) {
          const intentResult = applyGameEvent(scenario, nextState, {
            id: `ev_ai_text_${randomUUID()}`,
            sessionId: state.sessionId,
            type: 'COMMUNICATION_INTENT',
            intentId: resolvedIntentId,
            confidence: aiRes.confidence,
            source: 'VOICE_AI',
            timestamp: Date.now(),
          });
          nextState = intentResult.state;
          pointsDelta = intentResult.pointsDelta;
        }

        nextState.transcript.push({
          id: `tr_out_${randomUUID()}`,
          speaker: 'patient',
          text: aiRes.patientReply,
          timestamp: Date.now(),
          source: inputMethod,
        });
        await store.save(nextState);

        return {
          state: nextState,
          replyText: aiRes.patientReply,
          detectedIntentId: resolvedIntentId,
          confidence: aiRes.confidence,
          pointsDelta,
          isLocalMode: false,
          modelUsed: aiRes.modelUsed,
        };
      } catch (err) {
        const { msg, isAuthError, statusCode } = classifyAiHttpError(err);
        return reply.code(statusCode).send({
          error: isAuthError ? 'MISSING_API_CREDENTIALS' : 'AI_TEXT_ERROR',
          message: `KI-Dialogfehler: ${msg}`,
        });
      }
    }
  );

  // Transkript-Einträge aus Live-Voice-Turns nachvollziehbar speichern
  app.post<{ Params: { id: string } }>(
    '/api/sessions/:id/transcript',
    async (request, reply) => {
      const state = await store.get(request.params.id);
      if (!state) {
        return reply.code(404).send({ error: 'SESSION_NOT_FOUND', message: 'Sitzung nicht gefunden.' });
      }
      const parsed = AppendTranscriptSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'VALIDATION_ERROR', message: 'Ungültiger Transkripteintrag.' });
      }
      state.transcript.push({
        id: `tr_${randomUUID()}`,
        speaker: parsed.data.speaker,
        text: parsed.data.text,
        source: parsed.data.source,
        timestamp: Date.now(),
      });
      await store.save(state);
      return { ok: true };
    }
  );

  // Auswertung (deterministisch + KI-Empathie-Evaluation mit Begründung)
  app.post<{ Params: { id: string } }>(
    '/api/sessions/:id/debrief',
    async (request, reply) => {
      const state = await store.get(request.params.id);
      if (!state) {
        return reply.code(404).send({ error: 'SESSION_NOT_FOUND', message: 'Sitzung nicht gefunden.' });
      }
      const scenario = getScenarioById(state.scenarioId);
      if (!scenario) {
        return reply.code(500).send({ error: 'SCENARIO_MISSING', message: 'Szenario nicht gefunden.' });
      }
      const parsed = DebriefRequestSchema.safeParse(request.body ?? {});
      const includeEmpathy = parsed.success ? parsed.data.includeEmpathyEvaluation : true;
      const includeNarrative = parsed.success ? parsed.data.includeAiNarrative : false;
      const forceRefresh = parsed.success ? parsed.data.forceRefresh : false;
      const rawByokKey = parsed.success ? parsed.data.localByokApiKey : undefined;

      const { byokKey, hasCreds: hasLiveCreds } = resolveLiveCredentials(rawByokKey);

      let workingState = state;
      const needsEval =
        includeEmpathy &&
        (!workingState.empathyEvaluation ||
          forceRefresh ||
          workingState.empathyEvaluation.evaluatedBy !== 'ai');

      if ((needsEval || includeNarrative) && !hasLiveCreds) {
        return reply.code(401).send({
          error: 'MISSING_API_CREDENTIALS',
          message:
            'Für die KI-Auswertung ist ein gültiger Gemini API-Schlüssel erforderlich. Bitte unter „Einstellungen“ eingeben/testen und die Auswertung erneut starten.',
        });
      }

      try {
        if (needsEval) {
          const empathyEvaluation = await evaluateEmpathyAndCommunication(
            config,
            scenario,
            workingState,
            byokKey
          );
          workingState = {
            ...workingState,
            empathyEvaluation,
          };
          await store.save(workingState);
        }

        const debriefing = computeDebriefing(scenario, workingState);

        if (includeNarrative) {
          debriefing.aiNarrative = await generateDebriefNarrative(
            config,
            scenario,
            debriefing,
            byokKey
          );
        }

        return { debriefing, state: workingState };
      } catch (err) {
        const { msg, isAuthError, statusCode } = classifyAiHttpError(err);
        return reply.code(statusCode).send({
          error: isAuthError ? 'MISSING_API_CREDENTIALS' : 'AI_EVALUATION_FAILED',
          message: isAuthError
            ? `OpenAI API-Schlüssel fehlt oder wurde abgelehnt (${msg}). Bitte unter „Einstellungen“ prüfen.`
            : `KI-Empathie-Auswertung fehlgeschlagen: ${msg}`,
        });
      }
    }
  );

  // API-Schlüssel gegen OpenAI /v1/models prüfen (keine Speicherung auf Festplatte)
  app.post('/api/test-key', async (request, reply) => {
    const parsed = TestApiKeySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({
        ok: false,
        message: 'Bitte einen vollständigen OpenAI API-Schlüssel (mind. 10 Zeichen) angeben.',
      });
    }
    const keyToTest = parsed.data.localByokApiKey || config.geminiApiKey;
    if (!keyToTest) {
      return reply.code(400).send({
        ok: false,
        message: 'Kein API-Schlüssel übergeben und kein OPENAI_API_KEY im Server gesetzt.',
      });
    }
    try {
      const discovered = await discoverGeminiModels(keyToTest, 5000);
      return {
        ok: true,
        liveModels: discovered.liveModels,
        textModels: discovered.textModels,
      };
    } catch (err) {
      return reply.code(400).send({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Verbindung zur OpenAI API fehlgeschlagen.',
      });
    }
  });

  // Kurzlebiges Client-Secret für OpenAI Realtime API (optional)
  app.post('/api/live/ephemeral-token', async (request, reply) => {
    const apiKey = config.geminiApiKey;
    if (!apiKey) {
      return reply.code(400).send({
        error: 'MISSING_OPENAI_API_KEY',
        message:
          'Ephemeral Tokens erfordern einen im Backend gesetzten OPENAI_API_KEY.',
      });
    }

    try {
      const res = await fetch('https://api.openai.com/v1/realtime/client_secrets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          session: {
            type: 'realtime',
            model: config.liveModel,
          },
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        value?: string;
        expires_at?: number;
        error?: { message?: string };
      };
      if (!res.ok || !body.value) {
        throw new Error(body.error?.message || `HTTP ${res.status}`);
      }
      return {
        tokenName: body.value,
        expireTime: body.expires_at
          ? new Date(body.expires_at * 1000).toISOString()
          : new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      };
    } catch (err) {
      return reply.code(502).send({
        error: 'EPHEMERAL_TOKEN_FAILED',
        message: `Ephemeral Token konnte nicht erzeugt werden: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });

  // Bidirektionaler WebSocket-Relay für Gemini 3.8 Live / Audio & Video Avatar
  app.get<{ Params: { sessionId: string } }>(
    '/ws/live/:sessionId',
    { websocket: true },
    (socket, request) => {
      attachLiveWebSocketHandler(socket, request.params.sessionId, config, store);
    }
  );

  // Gebautes Frontend ausliefern, falls vorhanden (Production / npm start)
  if (fs.existsSync(config.webDistPath)) {
    await app.register(fastifyStatic, {
      root: config.webDistPath,
      prefix: '/',
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/') || request.url.startsWith('/ws/')) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: 'Endpunkt nicht gefunden.' });
      }
      return reply.sendFile('index.html', config.webDistPath);
    });
  }

  return app;
}
