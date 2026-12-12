import { defineConfig } from '@playwright/test';

const port = Number(process.env.CARESIM_BROWSER_TEST_PORT || 3199);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    channel: 'chrome',
    headless: true,
    launchOptions: { args: ['--use-fake-device-for-media-stream'] },
    trace: 'retain-on-failure',
  },
  webServer: process.env.CARESIM_BROWSER_TEST_EXTERNAL === '1' ? undefined : {
    command: 'npm run build && node scripts/browser-test-server.mjs',
    url: `http://127.0.0.1:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { OPENAI_API_KEY: '', CARESIM_MODE: 'server' },
  },
});
