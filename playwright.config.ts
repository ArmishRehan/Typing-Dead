import { defineConfig, devices } from '@playwright/test';

// Locally this uses your installed Chrome. CI downloads Chromium.
const channel = process.env.CI ? undefined : 'chrome';
// Sessions working in separate git worktrees can run their tests side by side on different ports: E2E_PORT=4299.
const port = Number(process.env.E2E_PORT) || 4199;

export default defineConfig({
  testDir: 'e2e',
  workers: 1,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: `http://localhost:${port}`, channel,
    launchOptions: process.env.CI ? {} : { args: ['--enable-gpu', '--use-angle=d3d11'] },
    screenshot: 'only-on-failure',
    // Every test begins as someone who has had the practice for new players. practice.spec.ts begins without.
    storageState: { cookies: [], origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: 'deadkeys.practised', value: '1' }] }] },
  },
  webServer: {
    // The "e2e" build exposes the session to tests; the real build does not.
    command: `npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    timeout: 60_000,
  },
  projects: [
    { name: 'laptop', use: { viewport: { width: 1366, height: 700 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel } },
    { name: 'phone-sideways', use: { ...devices['Pixel 7 landscape'], channel } },
  ],
});
