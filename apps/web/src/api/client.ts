import type {
  DebriefingResult,
  GameEventType,
  GameState,
  PersistedSessionSummary,
  ScenarioDefinition,
  ServerCapabilities,
  SimulationMode,
} from '@caresim/shared';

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

async function requestJson<T>(
  url: string,
  init?: RequestInit,
  timeoutMs = 15000
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: init?.signal ? AbortSignal.any([controller.signal, init.signal]) : controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message =
        (data as { message?: string })?.message || `HTTP ${res.status} Fehler`;
      throw new Error(message);
    }
    return data as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'Zeitüberschreitung bei der Serveranfrage. Bitte erneut versuchen.'
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export const apiClient = {
  allowsBrowserKey: false,
  getHealth(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/health');
  },

  getScenarios(): Promise<{ scenarios: ScenarioDefinition[] }> {
    return requestJson<{ scenarios: ScenarioDefinition[] }>('/api/scenarios');
  },

  getSessions(): Promise<{ sessions: PersistedSessionSummary[] }> {
    return requestJson<{ sessions: PersistedSessionSummary[] }>('/api/sessions');
  },

  createSession(
    scenarioId: string,
    mode: SimulationMode = 'live',
    traineeName?: string,
    localByokApiKey?: string
  ): Promise<CreateSessionResponse> {
    const cleanName = traineeName?.trim() || undefined;
    const cleanKey = localByokApiKey?.trim() || undefined;
    return requestJson<CreateSessionResponse>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify({
        scenarioId,
        mode,
        ...(cleanName ? { traineeName: cleanName } : {}),
        ...(cleanKey ? { localByokApiKey: cleanKey } : {}),
      }),
    });
  },

  getSession(sessionId: string): Promise<{
    state: GameState;
    scenario: ScenarioDefinition;
    debriefing?: DebriefingResult;
  }> {
    return requestJson(`/api/sessions/${encodeURIComponent(sessionId)}`);
  },

  submitEvent(
    sessionId: string,
    payload: {
      type: GameEventType;
      actionId?: string;
      intentId?: string;
      confidence?: number;
      source?: 'USER_ACTION' | 'VOICE_AI' | 'TEXT_PARSER' | 'LOCAL_DIALOG' | 'SYSTEM';
      documentationText?: string;
      requestId?: string;
    }
  ): Promise<SubmitEventResponse> {
    return requestJson<SubmitEventResponse>(
      `/api/sessions/${encodeURIComponent(sessionId)}/events`,
      {
        method: 'POST',
        body: JSON.stringify({ ...payload, requestId: payload.requestId ?? crypto.randomUUID() }),
      },
      18_000
    );
  },

  sendChatTurn(
    sessionId: string,
    payload: {
      message: string;
      inputMethod: 'text' | 'voice' | 'local';
      localByokApiKey?: string;
    },
    signal?: AbortSignal
  ): Promise<ChatTurnResponse> {
    return requestJson<ChatTurnResponse>(
      `/api/sessions/${encodeURIComponent(sessionId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
        signal,
      },
      80_000
    );
  },

  appendTranscript(
    sessionId: string,
    payload: {
      speaker: 'trainee' | 'patient' | 'system';
      text: string;
      source: 'voice' | 'text' | 'local' | 'system';
    }
  ): Promise<{ ok: boolean }> {
    return requestJson(`/api/sessions/${encodeURIComponent(sessionId)}/transcript`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  fetchDebriefing(
    sessionId: string,
    options?: {
      includeEmpathyEvaluation?: boolean;
      includeAiNarrative?: boolean;
      forceRefresh?: boolean;
      localByokApiKey?: string;
    },
    signal?: AbortSignal
  ): Promise<{ debriefing: DebriefingResult; state?: GameState }> {
    return requestJson(
      `/api/sessions/${encodeURIComponent(sessionId)}/debrief`,
      {
        method: 'POST',
        body: JSON.stringify(options ?? {}),
        signal,
      },
      120_000
    );
  },

  testApiKey(localByokApiKey?: string): Promise<{
    ok: boolean;
    liveModels: string[];
    textModels: string[];
  }> {
    return requestJson('/api/test-key', {
      method: 'POST',
      body: JSON.stringify(localByokApiKey ? { localByokApiKey } : {}),
    });
  },

  buildLiveWsUrl(sessionId: string): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/live/${encodeURIComponent(sessionId)}`;
  },
};
