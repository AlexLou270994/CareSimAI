import fs from 'node:fs/promises';
import path from 'node:path';
import {
  getScenarioById,
  type GameState,
  type PersistedSessionSummary,
} from '@caresim/shared';

interface StorePayload {
  sessions: Record<string, GameState>;
  owners?: Record<string, string>;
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
  private readonly sessions = new Map<string, GameState>();
  private readonly owners = new Map<string, string>();
  private loading?: Promise<void>;
  private writeQueue: Promise<void> = Promise.resolve();
  private pendingWrites = 0;

  constructor(
    private readonly filePath: string,
    private readonly retention?: { sessionTtlMs: number; resultTtlMs: number; maxSessions: number }
  ) {}

  async ready(): Promise<void> {
    this.loading ??= this.load();
    await this.loading;
  }

  private async load(): Promise<void> {
    const raw = await fs.readFile(this.filePath, 'utf-8').catch((err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') return undefined;
      throw err;
    });
    if (raw === undefined) return;
    const parsed = JSON.parse(raw) as StorePayload;
    if (!parsed?.sessions || typeof parsed.sessions !== 'object' || Array.isArray(parsed.sessions)) {
      throw new Error('Ungültige CareSim-Sitzungsdatei.');
    }
    for (const [id, state] of Object.entries(parsed.sessions)) {
      this.sessions.set(id, normalizeLegacySession(state));
      const owner = parsed.owners?.[id];
      if (typeof owner === 'string') this.owners.set(id, owner);
    }
  }

  private transact<T>(operation: (
    states: Map<string, GameState>, owners: Map<string, string>
  ) => { result: T; changed: boolean }): Promise<T> {
    if (this.pendingWrites >= 192) return Promise.reject(new Error('SESSION_STORE_BUSY'));
    this.pendingWrites++;
    const next = this.writeQueue.then(async () => {
      await this.ready();
      const states = new Map(this.sessions);
      const owners = new Map(this.owners);
      const { result, changed } = operation(states, owners);
      if (changed) {
        const payload: StorePayload = {
          sessions: Object.fromEntries(states),
          owners: Object.fromEntries(owners),
        };
        await fs.mkdir(path.dirname(this.filePath), { recursive: true, mode: 0o700 });
        const tmpPath = `${this.filePath}.tmp`;
        await fs.writeFile(tmpPath, JSON.stringify(payload), { encoding: 'utf-8', mode: 0o600 });
        await fs.rename(tmpPath, this.filePath);
        this.sessions.clear();
        this.owners.clear();
        for (const entry of states) this.sessions.set(...entry);
        for (const entry of owners) this.owners.set(...entry);
      }
      return result;
    }).finally(() => { this.pendingWrites--; });
    this.writeQueue = next.then(() => {}, () => {});
    return next;
  }

  private expired(state: GameState, now = Date.now()): boolean {
    if (!this.retention) return false;
    return state.endedAt
      ? now - state.endedAt >= this.retention.resultTtlMs
      : now - state.startedAt >= this.retention.sessionTtlMs;
  }

  async prune(): Promise<string[]> {
    return this.transact((states, owners) => {
      const removed: string[] = [];
      const now = Date.now();
      for (const [id, state] of states) {
        if (!this.expired(state, now)) continue;
        states.delete(id);
        owners.delete(id);
        removed.push(id);
      }
      return { result: removed, changed: removed.length > 0 };
    });
  }

  async save(state: GameState, owner?: string): Promise<GameState> {
    return this.transact((states, owners) => {
      if (this.retention && !states.has(state.sessionId) && states.size >= this.retention.maxSessions) {
        throw new Error('SESSION_CAPACITY');
      }
      states.set(state.sessionId, state);
      if (owner) owners.set(state.sessionId, owner);
      return { result: state, changed: true };
    });
  }

  async update<T extends { state: GameState }>(
    sessionId: string,
    transform: (state: GameState) => T
  ): Promise<T> {
    return this.transact((states) => {
      const previous = states.get(sessionId);
      if (!previous || this.expired(previous)) throw new Error('SESSION_NOT_FOUND');
      const result = transform(previous);
      if (result.state === previous) return { result, changed: false };
      const state = { ...result.state, revision: (previous.revision ?? 0) + 1 };
      states.set(sessionId, state);
      return { result: { ...result, state }, changed: true };
    });
  }

  async appendTranscript(sessionId: string, entry: GameState['transcript'][number]): Promise<GameState> {
    const { state } = await this.update(sessionId, (latest) => {
      if (latest.transcript.some((item) => item.id === entry.id)) return { state: latest };
      if (this.retention) {
        if (latest.status !== 'ACTIVE') return { state: latest };
        if (!this.hasTranscriptRoom(latest, entry.text.length)) throw new Error('TRANSCRIPT_LIMIT');
      }
      return { state: { ...latest, transcript: [...latest.transcript, entry] } };
    });
    return state;
  }

  hasTranscriptRoom(state: GameState, chars: number, entries = 1): boolean {
    return !this.retention || (state.transcript.length + entries <= 160 &&
      state.transcript.reduce((sum, item) => sum + item.text.length, chars) <= 48_000);
  }

  async get(sessionId: string, owner?: string): Promise<GameState | undefined> {
    await this.ready();
    const state = this.sessions.get(sessionId);
    if (!state || this.expired(state) || (owner !== undefined && this.owners.get(sessionId) !== owner)) {
      return undefined;
    }
    return state;
  }

  async listSummaries(owner?: string): Promise<PersistedSessionSummary[]> {
    await this.ready();
    const list: PersistedSessionSummary[] = [];

    for (const st of this.sessions.values()) {
      if (this.expired(st) || (owner !== undefined && this.owners.get(st.sessionId) !== owner)) continue;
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
