import { createHash, randomBytes, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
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
  finishLiveBridgeForSession,
  notifyLiveSessionActionContext,
} from './live/geminiLiveBridge.js';
import {
  discoverGeminiModels,
  evaluateEmpathyAndCommunication,
  generateDebriefNarrative,
  generatePatientTextTurn,
} from './live/geminiTextClient.js';
import { AiQueue, overloaded, rateLimit, ServiceError } from './capacity.js';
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
  connectRealtime?: Parameters<typeof attachLiveWebSocketHandler>[4];
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const config = options.config ?? loadServerConfig();
  const deployment = config.deployment;
  const store = options.store ?? new SessionStore(config.dataFilePath, deployment);
  await store.ready();
  if (deployment) await store.prune();

  const hasServerCreds = Boolean(config.geminiApiKey);
  const credentialsMessage = 'Die KI-Verbindung ist serverseitig nicht verfügbar. Bitte wenden Sie sich an die Veranstaltungsbetreuung.';
  const resolveLiveCredentials = (localByokApiKey?: string) => {
    const byokKey = deployment ? undefined : localByokApiKey?.trim() || undefined;
    return { byokKey, hasCreds: Boolean(byokKey || hasServerCreds) };
  };

  const app = Fastify({
    logger: false,
    trustProxy: false,
    bodyLimit: 16_384,
    requestTimeout: 15_000,
    connectionTimeout: 110_000,
  });
  const aiQueue = deployment && new AiQueue(
    deployment.aiConcurrency, deployment.aiQueueSize, deployment.aiQueueTimeoutMs
  );
  const allowHttp = deployment && rateLimit(deployment.httpRpm);
  const allowLiveStart = deployment && rateLimit(deployment.liveStartsPerMinute);
  const aiSessions = new Map<string, AbortController>();
  const liveSockets = new Map<string, Parameters<typeof attachLiveWebSocketHandler>[0]>();
  const finishingSessions = new Set<string>();
  const secureCookie = deployment?.publicOrigin?.startsWith('https://') ?? false;
  const cookieName = secureCookie ? '__Host-caresim_owner' : 'caresim_owner';

  function owner(request: FastifyRequest, reply?: FastifyReply): string | undefined {
    if (!deployment) return undefined;
    const token = request.headers.cookie?.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    const validToken = token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
    if (!reply) return validToken ? createHash('sha256').update(validToken).digest('hex') : '';
    const browserToken = validToken ?? randomBytes(32).toString('base64url');
    reply.header('Set-Cookie', `${cookieName}=${browserToken}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${
      Math.max(deployment.resultTtlMs, deployment.sessionTtlMs) / 1000
    }${secureCookie ? '; Secure' : ''}`);
    return createHash('sha256').update(browserToken).digest('hex');
  }

  function allowOrigin(request: FastifyRequest, required = false): boolean {
    const origin = request.headers.origin;
    if (request.headers['sec-fetch-site'] === 'cross-site') return false;
    if (!origin) return !required;
    if (deployment?.publicOrigin) return origin === deployment.publicOrigin;
    return /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(origin)
      && origin === `http://${request.headers.host}`;
  }

  async function runAi<T>(
    sessionId: string, reply: FastifyReply, run: (signal: AbortSignal) => Promise<T>
  ): Promise<T> {
    if (aiSessions.has(sessionId)) {
      throw new ServiceError(409, 'AI_IN_PROGRESS', 'Eine KI-Anfrage für diese Simulation läuft bereits.');
    }
    const controller = new AbortController();
    aiSessions.set(sessionId, controller);
    const abort = () => controller.abort();
    reply.raw.once('close', abort);
    if (reply.raw.destroyed) abort();
    try {
      return await (aiQueue ? aiQueue.run(controller.signal, () => run(controller.signal)) : run(controller.signal));
    } finally {
      reply.raw.off('close', abort);
      aiSessions.delete(sessionId);
    }
  }

  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof ServiceError) {
      if (err.status === 503 || err.status === 429) reply.header('Retry-After', '5');
      return reply.code(err.status).send({ error: err.code, message: err.message });
    }
    const error = err as Error & { status?: number; statusCode?: number };
    if (error.message === 'SESSION_NOT_FOUND') {
      return reply.code(404).send({ error: 'SESSION_NOT_FOUND', message: 'Sitzung nicht gefunden.' });
    }
    if (error.message === 'TRANSCRIPT_LIMIT') {
      return reply.code(409).send({ error: 'SESSION_LIMIT',
        message: 'Das Gesprächslimit ist erreicht. Die Simulation kann ausgewertet werden.' });
    }
    if (error.message === 'SESSION_CAPACITY' || error.message === 'SESSION_STORE_BUSY') {
      return reply.code(503).header('Retry-After', '5').send({ error: 'SERVER_BUSY', message: overloaded().message });
    }
    const status = error.status ?? error.statusCode;
    if (status === 401 || status === 403 || error.message === 'NO_API_CREDENTIALS') {
      return reply.code(401).send({ error: 'MISSING_API_CREDENTIALS', message: credentialsMessage });
    }
    if (status === 429) {
      return reply.code(429).header('Retry-After', '5').send({
        error: 'AI_LIMIT', message: 'OpenAI-Kontingent oder Anfragegrenze erreicht. Bitte in Kürze erneut versuchen.',
      });
    }
    if (status === 400 || status === 413 || status === 415) {
      return reply.code(status).send({ error: 'INVALID_REQUEST', message: 'Anfrageformat oder -größe ungültig.' });
    }
    const isAi = /\/(chat|debrief)$/.test(_request.routeOptions.url ?? '');
    return reply.code(isAi ? 502 : 500).send({
      error: isAi ? 'AI_UNAVAILABLE' : 'SERVER_ERROR',
      message: isAi
        ? 'Die KI-Anfrage konnte gerade nicht abgeschlossen werden. Bitte erneut versuchen.'
        : 'Die Serveranfrage konnte nicht abgeschlossen werden.',
    });
  });
  await app.register(websocket, {
    options: { maxPayload: 16_384 },
    errorHandler(_error, socket) { socket.terminate(); },
    preClose(done) {
      for (const controller of aiSessions.values()) controller.abort();
      for (const id of liveSockets.keys()) closeLiveBridgeForSession(id);
      for (const client of this.websocketServer.clients) client.terminate();
      this.websocketServer.close();
      done();
    },
  });

  if (deployment) {
    app.addHook('onRequest', async (request, reply) => {
      const route = request.routeOptions.url ?? '';
      if (!route.startsWith('/api/') && !route.startsWith('/ws/')) return;
      reply.header('Cache-Control', 'no-store');
      if (route === '/api/health') return;
      const isLive = route.startsWith('/ws/');
      if (!allowOrigin(request, isLive)) {
        throw new ServiceError(403, 'ORIGIN_DENIED', 'Diese Herkunft ist für CareSim AI nicht zugelassen.');
      }
      if (!isLive && !allowHttp!()) {
        throw new ServiceError(429, 'SERVER_BUSY', 'Zu viele Anfragen. Bitte in Kürze erneut versuchen.');
      }
      const params = request.params as { id?: string; sessionId?: string };
      const id = params.id ?? params.sessionId;
      if (id && !await store.get(id, owner(request))) throw new Error('SESSION_NOT_FOUND');
      if (id && finishingSessions.has(id) && (request.method === 'POST' || isLive)) {
        throw new ServiceError(409, 'SESSION_FINISHING', 'Die Simulation wird gerade abgeschlossen.');
      }
      if (isLive && id) {
        const state = await store.get(id, owner(request));
        if (state?.status !== 'ACTIVE') {
          throw new ServiceError(409, 'SESSION_INACTIVE', 'Die Simulation ist gerade nicht aktiv.');
        }
      }
    });
    const prune = setInterval(() => {
      void store.prune().then((ids) => ids.forEach(closeLiveBridgeForSession)).catch(() => {
        console.error('Die CareSim-Sitzungsbereinigung ist fehlgeschlagen.');
      });
    }, 60_000);
    prune.unref();
    app.addHook('onClose', async () => { clearInterval(prune); });
  }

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
  app.get('/api/sessions', async (request, reply) => {
    const summaries = await store.listSummaries(owner(request, reply));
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
        message: credentialsMessage,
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
    await store.save(initialState, owner(request, reply));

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
        id: parsed.data.requestId ?? `ev_${randomUUID()}`,
        sessionId: state.sessionId,
        type: parsed.data.type,
        actionId: parsed.data.actionId,
        intentId: parsed.data.intentId,
        confidence: parsed.data.confidence,
        source: parsed.data.source,
        documentationText: parsed.data.documentationText,
        timestamp: Date.now(),
      };

      if (deployment && !['SESSION_STARTED', 'SESSION_PAUSED', 'SESSION_RESUMED',
        'ACTION_SELECTED', 'OBSERVATION_COMPLETED', 'DOCUMENTATION_SUBMITTED',
        'SCENARIO_COMPLETED'].includes(event.type)) {
        throw new ServiceError(400, 'INVALID_EVENT', 'Dieses Spielereignis ist serverintern.');
      }
      const endsLiveRun = deployment && liveSockets.has(state.sessionId) &&
        (event.type === 'SCENARIO_COMPLETED' ||
          (event.type === 'ACTION_SELECTED' && applyGameEvent(scenario, state, event).state.status === 'FAILED'));
      if (finishingSessions.has(state.sessionId)) {
        throw new ServiceError(409, 'SESSION_FINISHING', 'Die Simulation wird gerade abgeschlossen.');
      }
      const apply = (speechComplete: boolean) => store.update(state.sessionId, (latest) => {
        if (deployment && latest.eventHistory.length >= 200 && event.type !== 'SCENARIO_COMPLETED') {
          throw new ServiceError(409, 'SESSION_LIMIT', 'Das Aktionslimit dieser Simulation ist erreicht.');
        }
        const result = applyGameEvent(scenario, latest, event);
        if (!speechComplete && result.accepted) {
          result.state = { ...result.state, liveTranscriptIncomplete: true };
        }
        if (result.accepted && result.patientReaction && latest.mode === 'local') {
          result.state.transcript.push({
            id: `tr_act_${randomUUID()}`,
            speaker: 'patient',
            text: result.patientReaction,
            timestamp: Date.now(),
            source: 'local',
          });
        }
        return result;
      });

      let result: Awaited<ReturnType<typeof apply>>;
      if (endsLiveRun) {
        finishingSessions.add(state.sessionId);
        try {
          result = await apply(await finishLiveBridgeForSession(state.sessionId));
        } finally {
          finishingSessions.delete(state.sessionId);
        }
      } else {
        result = await apply(true);
      }

      if (result.accepted) {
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

        if (['PAUSED', 'COMPLETED', 'FAILED'].includes(result.state.status)) {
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
      if (!hasCreds) throw new ServiceError(401, 'MISSING_API_CREDENTIALS', credentialsMessage);

      return runAi(state.sessionId, reply, async (signal) => {
        const snapshot = await store.get(state.sessionId);
        if (!snapshot) throw new Error('SESSION_NOT_FOUND');
        const canChat = (current: typeof snapshot) => ['READY', 'CONNECTING', 'ACTIVE'].includes(current.status);
        if (!canChat(snapshot)) throw new ServiceError(409, 'SESSION_INACTIVE', 'Die Simulation ist gerade nicht aktiv.');
        const incoming = {
          id: `tr_in_${randomUUID()}`,
          speaker: 'trainee' as const,
          text: message,
          timestamp: Date.now(),
          source: inputMethod,
        };
        if (!store.hasTranscriptRoom(snapshot, message.length, 2)) throw new Error('TRANSCRIPT_LIMIT');
        const aiRes = await generatePatientTextTurn(config, scenario, snapshot, message, byokKey, signal);
        const resolvedIntentId = aiRes.isClaimedActionOnly ? 'intent_claimed_action_only' : aiRes.detectedIntentId;
        const result = await store.update(state.sessionId, (latest) => {
          signal.throwIfAborted();
          if (finishingSessions.has(state.sessionId) || !canChat(latest) || latest.eventHistory.slice(snapshot.eventHistory.length)
            .some((event) => event.type === 'SESSION_PAUSED')) {
            throw new ServiceError(409, 'SESSION_INACTIVE', 'Die Simulation wurde inzwischen pausiert oder beendet.');
          }
          if (!store.hasTranscriptRoom(latest, message.length + aiRes.patientReply.length, 2)) {
            throw new Error('TRANSCRIPT_LIMIT');
          }
          let next = latest;
          if (next.status === 'READY' || next.status === 'CONNECTING') {
            next = applyGameEvent(scenario, next, {
              id: `ev_autostart_${randomUUID()}`,
              sessionId: latest.sessionId,
              type: 'SESSION_STARTED',
              source: 'SYSTEM',
              timestamp: Date.now(),
            }).state;
          }
          let pointsDelta = 0;
          if (resolvedIntentId && (!deployment || next.eventHistory.length < 200)) {
            const intent = applyGameEvent(scenario, next, {
              id: `ev_ai_text_${randomUUID()}`,
              sessionId: latest.sessionId,
              type: 'COMMUNICATION_INTENT',
              intentId: resolvedIntentId,
              confidence: aiRes.confidence,
              source: 'VOICE_AI',
              timestamp: Date.now(),
            });
            next = intent.state;
            pointsDelta = intent.pointsDelta;
          }
          return { state: { ...next, transcript: [
            ...next.transcript,
            incoming,
            { id: `tr_out_${randomUUID()}`, speaker: 'patient' as const,
              text: aiRes.patientReply, timestamp: Date.now(), source: inputMethod },
          ] }, pointsDelta };
        });
        return { ...result, replyText: aiRes.patientReply, detectedIntentId: resolvedIntentId,
          confidence: aiRes.confidence, isLocalMode: false, modelUsed: aiRes.modelUsed };
      });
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
      if (deployment && state.status !== 'ACTIVE') {
        throw new ServiceError(409, 'SESSION_INACTIVE', 'Die Simulation ist gerade nicht aktiv.');
      }
      await store.appendTranscript(state.sessionId, {
        id: `tr_${randomUUID()}`, timestamp: Date.now(), ...parsed.data,
      });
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
      if (!parsed.success) throw new ServiceError(400, 'VALIDATION_ERROR', 'Ungültige Auswertungsanfrage.');
      const { includeEmpathyEvaluation, includeAiNarrative, forceRefresh, localByokApiKey } = parsed.data;
      if (deployment && !['COMPLETED', 'FAILED'].includes(state.status)) {
        if (!hasServerCreds) throw new ServiceError(401, 'MISSING_API_CREDENTIALS', credentialsMessage);
        throw new ServiceError(409, 'SESSION_INACTIVE', 'Die Auswertung ist nach Abschluss der Simulation verfügbar.');
      }
      if (state.liveTranscriptIncomplete && (includeEmpathyEvaluation || includeAiNarrative)) {
        throw new ServiceError(409, 'TRANSCRIPT_INCOMPLETE',
          'Das Sprachgespräch konnte nur teilweise gespeichert werden. Die KI-Auswertung wurde ausgelassen.');
      }
      const needsEvaluation = includeEmpathyEvaluation &&
        (!state.empathyEvaluation || forceRefresh || state.empathyEvaluation.evaluatedBy !== 'ai');
      if (!needsEvaluation && !includeAiNarrative) {
        return { debriefing: computeDebriefing(scenario, state), state };
      }
      const { byokKey, hasCreds } = resolveLiveCredentials(localByokApiKey);
      if (!hasCreds) throw new ServiceError(401, 'MISSING_API_CREDENTIALS', credentialsMessage);

      return runAi(state.sessionId, reply, async (signal) => {
        let workingState = (await store.get(state.sessionId)) ?? state;
        if (needsEvaluation && (forceRefresh || !workingState.empathyEvaluation ||
          workingState.empathyEvaluation.evaluatedBy !== 'ai')) {
          const empathyEvaluation = await evaluateEmpathyAndCommunication(
            config, scenario, workingState, byokKey, undefined, signal
          );
          const saved = await store.update(state.sessionId, (latest) => {
            signal.throwIfAborted();
            return { state: { ...latest, empathyEvaluation } };
          });
          workingState = saved.state;
        }
        const debriefing = computeDebriefing(scenario, workingState);
        if (includeAiNarrative) {
          debriefing.aiNarrative = await generateDebriefNarrative(config, scenario, debriefing, byokKey, signal);
        }
        return { debriefing, state: workingState };
      });
    }
  );

  // API-Schlüssel gegen OpenAI /v1/models prüfen (keine Speicherung auf Festplatte)
  if (!deployment) app.post('/api/test-key', async (request, reply) => {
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

  app.get<{ Params: { sessionId: string } }>(
    '/ws/live/:sessionId',
    { websocket: true },
    (socket, request) => {
      const { sessionId } = request.params;
      if (deployment && (liveSockets.has(sessionId) ||
        liveSockets.size >= deployment.liveConcurrency || !allowLiveStart!())) {
        socket.send(JSON.stringify({ type: 'error', code: 'SERVER_BUSY',
          message: 'Alle Sprachplätze sind gerade belegt. Textdialog bleibt verfügbar.', retryable: true }));
        socket.close(1013);
        return;
      }
      liveSockets.set(sessionId, socket);
      const release = () => {
        if (liveSockets.get(sessionId) === socket) liveSockets.delete(sessionId);
      };
      socket.once('close', release);
      attachLiveWebSocketHandler(socket, sessionId, config, store, options.connectRealtime, release);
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
