import {
  applyGameEvent,
  computeDebriefing,
  createInitialGameState,
  getScenarioById,
  SCENARIOS,
  type DebriefingResult,
  type GameEvent,
  type GameEventType,
  type GameState,
  type PersistedSessionSummary,
  type ScenarioDefinition,
  type ServerCapabilities,
  type SimulationMode,
} from '@caresim/shared';
import {
  discoverGeminiModels,
  evaluateEmpathyAndCommunication,
  generateDebriefNarrative,
  generatePatientTextTurn,
} from './browserGeminiClient';
import {
  BrowserLiveSocket,
  closeLiveBridgeForSession,
  finishLiveBridgeForSession,
  notifyLiveSessionActionContext,
} from './browserLiveSocket';
import { browserSessionStore } from './browserSessionStore';

export interface HealthResponse {
  ok: boolean;
  capabilities: ServerCapabilities;
}

export interface CreateSessionResponse {
  state: GameState;
  scenario: ScenarioDefinition;
}

export interface SubmitEventResponse {
  accepted: boolean;
  rejectionReason?: string;
  state: GameState;
  patientReaction?: string;
  unlockedObservation?: string;
  pointsDelta: number;
  debriefing?: DebriefingResult;
}

export interface ChatTurnResponse {
  state: GameState;
  replyText: string;
  detectedIntentId?: string;
  confidence?: number;
  pointsDelta: number;
  isLocalMode: boolean;
  modelUsed?: string;
}

function readStoredApiKey(explicitKey?: string): string | undefined {
  const clean = explicitKey?.trim();
  if (clean && clean.length >= 10) return clean;
  try {
    if (window.sessionStorage.getItem('CARESIM_BYOK_ENABLED') === '1') {
      const stored = window.sessionStorage.getItem('CARESIM_BYOK_KEY')?.trim();
      if (stored && stored.length >= 10) return stored;
    }
  } catch {
    // ignore storage unavailable
  }
  return undefined;
}

function getStandaloneCapabilities(): ServerCapabilities {
  return {
    hasGeminiApiKey: false,
    hasVertexAiConfig: false,
    requiresApiKey: true,
    liveAvatarVideoEnabled: false,
    liveModel: 'gpt-realtime',
    textModel: 'gpt-4.1-mini',
    availableLiveAvatarPresets: ['Kira', 'Ben'],
    recommendedMode: 'live',
    notes: [
      'GitHub Pages Standalone-Edition: Alle Szenarien, die deterministische Bewertungs-Engine, der OpenAI Realtime-Sprachdialog und die KI-Empathie-Auswertung laufen direkt im Browser.',
    ],
  };
}

export const apiClient = {
  allowsBrowserKey: true,
  async getHealth(): Promise<HealthResponse> {
    return {
      ok: true,
      capabilities: getStandaloneCapabilities(),
    };
  },

  async getScenarios(): Promise<{ scenarios: ScenarioDefinition[] }> {
    return { scenarios: SCENARIOS };
  },

  async getSessions(): Promise<{ sessions: PersistedSessionSummary[] }> {
    return { sessions: browserSessionStore.listSummaries() };
  },

  async createSession(
    scenarioId: string,
    mode: SimulationMode = 'live',
    traineeName?: string,
    localByokApiKey?: string
  ): Promise<CreateSessionResponse> {
    const scenario = getScenarioById(scenarioId);
    if (!scenario) {
      throw new Error(`Szenario "${scenarioId}" existiert nicht.`);
    }

    const apiKey = readStoredApiKey(localByokApiKey);
    if (!apiKey) {
      throw new Error(
        'Für den Start einer Simulation ist ein funktionierender OpenAI API-Schlüssel erforderlich. Bitte unter „Einstellungen“ eingeben und testen.'
      );
    }

    const sessionId = crypto.randomUUID();
    const initialState = createInitialGameState(
      scenario,
      sessionId,
      mode,
      Date.now(),
      traineeName?.trim() || undefined
    );
    browserSessionStore.save(initialState);

    return {
      state: initialState,
      scenario,
    };
  },

  async getSession(sessionId: string): Promise<{
    state: GameState;
    scenario: ScenarioDefinition;
    debriefing?: DebriefingResult;
  }> {
    const state = browserSessionStore.get(sessionId);
    if (!state) {
      throw new Error('Sitzung nicht gefunden.');
    }
    const scenario = getScenarioById(state.scenarioId);
    if (!scenario) {
      throw new Error('Szenariodefinition nicht mehr verfügbar.');
    }
    const isEnded = state.status === 'COMPLETED' || state.status === 'FAILED';
    return {
      state,
      scenario,
      debriefing: isEnded ? computeDebriefing(scenario, state) : undefined,
    };
  },

  async submitEvent(
    sessionId: string,
    payload: {
      type: GameEventType;
      actionId?: string;
      intentId?: string;
      confidence?: number;
      source?: 'USER_ACTION' | 'VOICE_AI' | 'TEXT_PARSER' | 'LOCAL_DIALOG' | 'SYSTEM';
      documentationText?: string;
    }
  ): Promise<SubmitEventResponse> {
    let state = browserSessionStore.get(sessionId);
    if (!state) {
      throw new Error('Sitzung nicht gefunden.');
    }
    const scenario = getScenarioById(state.scenarioId);
    if (!scenario) {
      throw new Error('Szenario nicht gefunden.');
    }

    const event: GameEvent = {
      id: `ev_${crypto.randomUUID()}`,
      sessionId: state.sessionId,
      type: payload.type,
      actionId: payload.actionId,
      intentId: payload.intentId,
      confidence: payload.confidence,
      source: payload.source ?? 'USER_ACTION',
      documentationText: payload.documentationText,
      timestamp: Date.now(),
    };

    let result = applyGameEvent(scenario, state, event);
    if (result.accepted && (result.state.status === 'COMPLETED' || result.state.status === 'FAILED')) {
      const finish = finishLiveBridgeForSession(sessionId);
      if (finish) {
        await finish;
        state = browserSessionStore.get(sessionId) ?? state;
        result = applyGameEvent(scenario, state, event);
      }
    }

    if (result.accepted) {
      if (result.patientReaction && state.mode === 'local') {
        result.state.transcript.push({
          id: `tr_act_${crypto.randomUUID()}`,
          speaker: 'patient',
          text: result.patientReaction,
          timestamp: Date.now(),
          source: 'local',
        });
      }
      browserSessionStore.save(result.state);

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
  },

  async sendChatTurn(
    sessionId: string,
    payload: {
      message: string;
      inputMethod: 'text' | 'voice' | 'local';
      localByokApiKey?: string;
    }
  ): Promise<ChatTurnResponse> {
    const state = browserSessionStore.get(sessionId);
    if (!state) {
      throw new Error('Sitzung nicht gefunden.');
    }
    const scenario = getScenarioById(state.scenarioId);
    if (!scenario) {
      throw new Error('Szenario nicht gefunden.');
    }
    if (state.status === 'COMPLETED' || state.status === 'FAILED') {
      throw new Error('Die Simulation ist bereits beendet.');
    }
    if (state.status === 'PAUSED') {
      throw new Error('Die Simulation ist pausiert. Bitte zuerst fortsetzen.');
    }

    const apiKey = readStoredApiKey(payload.localByokApiKey);
    if (!apiKey) {
      throw new Error(
        'Für den KI-Patientendialog ist ein funktionierender OpenAI API-Schlüssel erforderlich. Bitte unter „Einstellungen“ eingeben und testen.'
      );
    }

    let nextState = state;
    if (nextState.status === 'READY' || nextState.status === 'CONNECTING') {
      const startRes = applyGameEvent(scenario, nextState, {
        id: `ev_autostart_${crypto.randomUUID()}`,
        sessionId: state.sessionId,
        type: 'SESSION_STARTED',
        source: 'SYSTEM',
        timestamp: Date.now(),
      });
      nextState = startRes.state;
    }

    nextState.transcript.push({
      id: `tr_in_${crypto.randomUUID()}`,
      speaker: 'trainee',
      text: payload.message.trim(),
      timestamp: Date.now(),
      source: payload.inputMethod,
    });

    const aiRes = await generatePatientTextTurn(
      scenario,
      nextState,
      payload.message.trim(),
      apiKey
    );

    let pointsDelta = 0;
    const resolvedIntentId = aiRes.isClaimedActionOnly
      ? 'intent_claimed_action_only'
      : aiRes.detectedIntentId;

    if (resolvedIntentId) {
      const intentResult = applyGameEvent(scenario, nextState, {
        id: `ev_ai_text_${crypto.randomUUID()}`,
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
      id: `tr_out_${crypto.randomUUID()}`,
      speaker: 'patient',
      text: aiRes.patientReply,
      timestamp: Date.now(),
      source: payload.inputMethod,
    });
    browserSessionStore.save(nextState);

    return {
      state: nextState,
      replyText: aiRes.patientReply,
      detectedIntentId: resolvedIntentId,
      confidence: aiRes.confidence,
      pointsDelta,
      isLocalMode: false,
      modelUsed: aiRes.modelUsed,
    };
  },

  async appendTranscript(
    sessionId: string,
    payload: {
      speaker: 'trainee' | 'patient' | 'system';
      text: string;
      source: 'voice' | 'text' | 'local' | 'system';
    }
  ): Promise<{ ok: boolean }> {
    const state = browserSessionStore.get(sessionId);
    if (!state) {
      throw new Error('Sitzung nicht gefunden.');
    }
    const cleanText = payload.text.trim();
    if (!cleanText) {
      return { ok: true };
    }
    state.transcript.push({
      id: `tr_${crypto.randomUUID()}`,
      speaker: payload.speaker,
      text: cleanText,
      source: payload.source,
      timestamp: Date.now(),
    });
    browserSessionStore.save(state);
    return { ok: true };
  },

  async fetchDebriefing(
    sessionId: string,
    options?: {
      includeEmpathyEvaluation?: boolean;
      includeAiNarrative?: boolean;
      forceRefresh?: boolean;
      localByokApiKey?: string;
    }
  ): Promise<{ debriefing: DebriefingResult; state?: GameState }> {
    const state = browserSessionStore.get(sessionId);
    if (!state) {
      throw new Error('Sitzung nicht gefunden.');
    }
    const scenario = getScenarioById(state.scenarioId);
    if (!scenario) {
      throw new Error('Szenario nicht gefunden.');
    }

    const includeEmpathy = !state.liveTranscriptIncomplete && (options?.includeEmpathyEvaluation ?? true);
    const includeNarrative = !state.liveTranscriptIncomplete && (options?.includeAiNarrative ?? false);
    const forceRefresh = options?.forceRefresh ?? false;
    const apiKey = readStoredApiKey(options?.localByokApiKey);

    let workingState = state;
    const needsEval =
      includeEmpathy &&
      (!workingState.empathyEvaluation ||
        forceRefresh ||
        workingState.empathyEvaluation.evaluatedBy !== 'ai');

    if ((needsEval || includeNarrative) && !apiKey) {
      throw new Error(
        'Für die KI-Auswertung ist ein gültiger OpenAI API-Schlüssel erforderlich. Bitte unter „Einstellungen“ eingeben/testen und die Auswertung erneut starten.'
      );
    }

    if (needsEval && apiKey) {
      const empathyEvaluation = await evaluateEmpathyAndCommunication(
        scenario,
        workingState,
        apiKey
      );
      workingState = {
        ...workingState,
        empathyEvaluation,
      };
      browserSessionStore.save(workingState);
    }

    const debriefing = computeDebriefing(scenario, workingState);

    if (includeNarrative && apiKey) {
      debriefing.aiNarrative = await generateDebriefNarrative(debriefing, apiKey);
    }

    return { debriefing, state: workingState };
  },

  async testApiKey(localByokApiKey?: string): Promise<{
    ok: boolean;
    liveModels: string[];
    textModels: string[];
  }> {
    const keyToTest = localByokApiKey?.trim();
    if (!keyToTest || keyToTest.length < 10) {
      throw new Error('Bitte einen vollständigen OpenAI API-Schlüssel (mind. 10 Zeichen) angeben.');
    }
    const discovered = await discoverGeminiModels(keyToTest, 5000);
    return {
      ok: true,
      liveModels: discovered.liveModels,
      textModels: discovered.textModels,
    };
  },

  buildLiveWsUrl(sessionId: string): string {
    return `standalone://live/${encodeURIComponent(sessionId)}`;
  },

  createLiveSocket(sessionId: string): WebSocket {
    return new BrowserLiveSocket(sessionId) as unknown as WebSocket;
  },
};
