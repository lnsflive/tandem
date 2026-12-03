import { defineConfig, devices } from '@playwright/test'
import { loadTandemEnv } from './tests/e2e/helpers/load-env'

loadTandemEnv()

const isLive = process.env.TANDEM_E2E_LIVE === '1'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: !isLive,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  timeout: isLive ? 240_000 : 30_000,
  globalSetup: isLive ? './tests/e2e/live/global-setup.ts' : undefined,
  use: {
    baseURL: process.env.TANDEM_E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    headless: process.env.TANDEM_E2E_HEADED === '1' ? false : undefined
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: '**/live/**',
      use: { ...devices['Desktop Chrome'] }
    },
    ...(isLive
      ? [{
          name: 'live',
          testMatch: '**/live/**/*.spec.ts',
          use: { ...devices['Desktop Chrome'] }
        }]
      : [])
  ],
  webServer: process.env.TANDEM_E2E_SKIP_SERVER
    ? undefined
    : {
        command: process.env.CI ? 'pnpm preview' : 'pnpm dev',
        url: 'http://localhost:3000',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        env: {
          ...process.env,
          // Mock e2e seeds localStorage; dev bootstrap would overwrite with real .env PATs.
          TANDEM_DEV_BOOTSTRAP: '0',
          TANDEM_AUTO_LOGIN: '0'
        }
      }
})
