import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { createInitialGameState, SCENARIOS } from '@caresim/shared';
import { SessionStore } from '../storage/sessionStore.js';

it('serializes competing writes, persists owners across restart and expires abandoned runs', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'caresim-store-'));
  const file = path.join(temp, 'runs.json');
  const limits = { maxSessions: 4, sessionTtlMs: 120_000, resultTtlMs: 240_000 };
  const makeState = (id: string, start = Date.now()) => createInitialGameState(SCENARIOS[0]!, id, 'live', start);
  try {
    const store = new SessionStore(file, limits);
    await Promise.all([store.save(makeState('a'), 'owner-a'), store.save(makeState('b'), 'owner-b'),
      store.save(makeState('expired', Date.now() - 180_000), 'owner-a')]);
    await Promise.all([1, 2, 3].map(() => store.update('a', state => ({
      state: { ...state, score: state.score + 1 },
    }))));
    const restarted = new SessionStore(file, limits);
    expect(await restarted.get('a', 'owner-a')).toMatchObject({ score: 3, revision: 3 });
    expect(await restarted.get('a', 'owner-b')).toBeUndefined();
    expect((await restarted.listSummaries('owner-b')).map(item => item.sessionId)).toEqual(['b']);
    expect(await restarted.get('expired', 'owner-a')).toBeUndefined();
    expect(await restarted.prune()).toEqual(['expired']);
    expect(Object.keys(JSON.parse(await fs.readFile(file, 'utf8')).sessions).sort()).toEqual(['a', 'b']);
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
});
