import { defineConfig, devices } from '@playwright/test';

// Locally this uses your installed Chrome. CI downloads Chromium.
const channel = process.env.CI ? undefined : 'chrome';

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: 'http://localhost:4199', channel,
    launchOptions: process.env.CI ? {} : { args: ['--enable-gpu', '--use-angle=d3d11'] },
    screenshot: 'only-on-failure',
  },
  webServer: {
    // The "e2e" build exposes the session to tests; the real build does not.
    command: 'npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4199 --strictPort',
    url: 'http://localhost:4199',
    timeout: 60_000,
  },
  projects: [
    { name: 'laptop', use: { viewport: { width: 1366, height: 700 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
    { name: 'phone-sideways', use: { ...devices['Pixel 7 landscape'], channel } },
  ],
});
