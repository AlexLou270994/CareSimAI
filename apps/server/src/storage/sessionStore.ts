import fs from 'node:fs/promises';
import path from 'node:path';
import {
  getScenarioById,
  type GameState,
  type PersistedSessionSummary,
} from '@caresim/shared';

interface StorePayload {
  sessions: Record<string, GameState>;
}

function normalizeLegacySession(raw: GameState): GameState {
  const mode = (raw.mode as string) === 'demo' ? 'local' : raw.mode;
  const transcript = Array.isArray(raw.transcript)
    ? raw.transcript.map((t) => ({
        ...t,
        source: ((t.source as string) === 'demo' ? 'local' : t.source) as GameState['transcript'][number]['source'],
      }))
    : [];
  const eventHistory = Array.isArray(raw.eventHistory)
    ? raw.eventHistory.map((e) => ({
        ...e,
        source: ((e.source as string) === 'DEMO_DIALOG'
          ? 'LOCAL_DIALOG'
          : e.source) as GameState['eventHistory'][number]['source'],
      }))
    : [];

  return {
    ...raw,
    mode,
    transcript,
    eventHistory,
  };
}

/**
 * Datensparsame lokale JSON-Persistenz für fiktive Übungssitzungen.
 * Speichert keine Audioaufnahmen und keine API-Zugangsdaten.
 */
export class SessionStore {
  private sessions: Map<string, GameState> = new Map();
  private loaded = false;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(private readonly filePath: string) {}

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as StorePayload;
      if (parsed && typeof parsed.sessions === 'object' && parsed.sessions !== null) {
        for (const [id, st] of Object.entries(parsed.sessions)) {
          this.sessions.set(id, normalizeLegacySession(st));
        }
      }
    } catch {
      // Datei existiert beim ersten Start noch nicht -> leer beginnen
    }
    this.loaded = true;
  }

  private async flush(): Promise<void> {
    const dir = path.dirname(this.filePath);
    const payload: StorePayload = {
      sessions: Object.fromEntries(this.sessions.entries()),
    };
    const serialized = JSON.stringify(payload, null, 2);

    const nextWrite = this.writeQueue
      .catch(() => {})
      .then(async () => {
        await fs.mkdir(dir, { recursive: true });
        const tmpPath = `${this.filePath}.tmp`;
        await fs.writeFile(tmpPath, serialized, 'utf-8');
        await fs.rename(tmpPath, this.filePath);
      });
    this.writeQueue = nextWrite.catch(() => {});

    await nextWrite;
  }

  async save(state: GameState): Promise<GameState> {
    await this.ensureLoaded();
    this.sessions.set(state.sessionId, state);
    await this.flush();
    return state;
  }

  async get(sessionId: string): Promise<GameState | undefined> {
    await this.ensureLoaded();
    return this.sessions.get(sessionId);
  }

  async listSummaries(): Promise<PersistedSessionSummary[]> {
    await this.ensureLoaded();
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
