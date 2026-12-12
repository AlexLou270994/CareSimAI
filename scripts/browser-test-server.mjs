import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildApp } from '../apps/server/dist/app.js';
import { loadServerConfig } from '../apps/server/dist/config.js';
import { mockKey, mockOpenAi } from './mock-openai.mjs';

const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'caresim-browser-'));
const mock = await mockOpenAi();
const config = loadServerConfig();
const port = Number(process.env.CARESIM_BROWSER_TEST_PORT || 3199);
const base = {
  ...config,
  deployment: { ...config.deployment, publicOrigin: process.env.CARESIM_BROWSER_TEST_ORIGIN },
};
const app = await buildApp({
  config: { ...base, geminiApiKey: mockKey, dataFilePath: path.join(directory, 'sessions.json') },
  connectRealtime: mock.connectRealtime,
});
const missingKey = await buildApp({
  config: { ...base, geminiApiKey: undefined, dataFilePath: path.join(directory, 'missing-key.json') },
  connectRealtime: mock.connectRealtime,
});
const host = process.env.CARESIM_BROWSER_TEST_HOST || '127.0.0.1';
await app.listen({ port, host });
await missingKey.listen({ port: port + 1, host });
async function stop() {
  await Promise.all([app.close(), missingKey.close()]);
  await mock.close();
  await fs.rm(directory, { recursive: true, force: true });
}
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
