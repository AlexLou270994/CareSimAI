import {
  getScenarioById,
  type GameState,
  type PersistedSessionSummary,
} from '@caresim/shared';

const STORAGE_KEY = 'CARESIM_STANDALONE_SESSIONS_V1';
const MAX_STORED_SESSIONS = 30;

interface StoredPayload {
  sessions: Record<string, GameState>;
}

/**
 * Browser-Sitzungsspeicher (Speicher + localStorage) für die GitHub Pages Standalone-Edition.
 * Speichert ausschließlich fiktive Übungsverläufe ohne API-Schlüssel oder Audiodaten.
 */
class BrowserSessionStore {
  private sessions = new Map<string, GameState>();
  private loaded = false;

  private ensureLoaded(): void {
    if (this.loaded) return;
    this.loaded = true;
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredPayload;
      if (parsed && typeof parsed.sessions === 'object' && parsed.sessions !== null) {
        for (const [id, state] of Object.entries(parsed.sessions)) {
          if (state && typeof state.sessionId === 'string') {
            this.sessions.set(id, state);
          }
        }
      }
    } catch {
      // Speicher nicht verfügbar oder defekt -> leer starten
    }
  }

  private flush(): void {
    if (typeof window === 'undefined') return;
    const recent = Array.from(this.sessions.values())
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, MAX_STORED_SESSIONS);

    const payload: StoredPayload = {
      sessions: Object.fromEntries(recent.map((s) => [s.sessionId, s])),
    };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Speicherlimit erreicht -> ohne Abbruch im Arbeitsspeicher weiterarbeiten
    }
  }

  save(state: GameState): GameState {
    this.ensureLoaded();
    this.sessions.set(state.sessionId, state);
    this.flush();
    return state;
  }

  get(sessionId: string): GameState | undefined {
    this.ensureLoaded();
    return this.sessions.get(sessionId);
  }

  listSummaries(): PersistedSessionSummary[] {
    this.ensureLoaded();
    const list: PersistedSessionSummary[] = [];

    for (const st of this.sessions.values()) {
      const scenario = getScenarioById(st.scenarioId);
      const maxScore = st.maxScore || 100;
      const percentage = maxScore > 0 ? Math.round((st.score / maxScore) * 100) : 0;
      const flagSet = new Set(st.flags);
      const missingMandatory = scenario
        ? scenario.mandatorySafetyFlags.filter((f) => !flagSet.has(f))
        : [];
      const passed =
        st.status === 'COMPLETED' &&
        !st.criticalFailure &&
        missingMandatory.length === 0 &&
        st.score >= (scenario?.completionConditions.minScoreToPass ?? 60);

      list.push({
        sessionId: st.sessionId,
        scenarioId: st.scenarioId,
        scenarioTitle: scenario?.title ?? st.scenarioId,
        mode: st.mode,
        ...(st.traineeName ? { traineeName: st.traineeName } : {}),
        status: st.status,
        score: st.score,
        maxScore,
        percentage,
        passed,
        startedAt: st.startedAt,
        endedAt: st.endedAt,
      });
    }

    return list.sort((a, b) => b.startedAt - a.startedAt);
  }
}

export const browserSessionStore = new BrowserSessionStore();
