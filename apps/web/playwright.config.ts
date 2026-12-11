import { defineConfig } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3210);

/** B15: Playwright against `next start` with FIXTURE_MODE=1. Run `pnpm e2e` from the repo root. */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    // Use a preinstalled Chromium when one is given (the cloud container has one at this path).
    // SwiftShader gives headless Chromium WebGL2, so the globe tests run without a GPU.
    launchOptions: {
      ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}),
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    },
  },
  webServer: {
    command: `next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { FIXTURE_MODE: '1', DATABASE_URL: '', ADMIN_PASSWORD: 'e2e-admin-password' },
  },
});
