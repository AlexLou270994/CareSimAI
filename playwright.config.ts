import { defineConfig } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

const e2eDataFile = path.join(os.tmpdir(), 'caresim-playwright-sessions.json');

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: 'http://127.0.0.1:3199',
    channel: 'chrome',
    headless: true,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `rm -f "${e2eDataFile}" && npm run build && node apps/server/dist/index.js`,
    url: 'http://127.0.0.1:3199/api/health',
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...process.env,
      PORT: '3199',
      HOST: '127.0.0.1',
      CARESIM_DATA_FILE: e2eDataFile,
      GEMINI_API_KEY: '',
      GOOGLE_CLOUD_PROJECT: '',
      ENABLE_LIVE_AVATAR_VIDEO: 'false',
    },
  },
});
