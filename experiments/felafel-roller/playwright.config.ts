import { defineConfig } from '@playwright/test';

declare const process: { env: Partial<Record<string, string>> };

const url = 'http://127.0.0.1:4173';

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: url,
    viewport: { width: 800, height: 600 },
    hasTouch: true,
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: { command: 'node build.mjs --serve 4173', url },
});
