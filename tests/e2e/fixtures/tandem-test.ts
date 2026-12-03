import { test as base, expect } from '@playwright/test'
import {
  hasLiveCredentials,
  liveSkipReason,
  resolveLiveCredentials,
  type TandemTestCredentials
} from '../../fixtures/credentials'
import { TANDEM_STORAGE_KEYS } from '../../fixtures/localStorage'
import {
  clearTandemLocalStorage,
  loadLiveCredentials,
  seedMockCredentials,
  blockDevBootstrap
} from '../helpers/credentials'

type TandemFixtures = {
  /** Clears Tandem localStorage keys before navigation. */
  tandemClearStorage: undefined
  /** Seeds mock PAT/MCP; clears keys after the test. */
  tandemMockAuth: undefined
  /** Seeds live credentials from .env; skips when PAT is unset; clears after. */
  tandemLiveAuth: TandemTestCredentials
}

async function wipeTandemKeys(page: import('@playwright/test').Page) {
  await page.evaluate((keys) => {
    for (const key of Object.values(keys)) localStorage.removeItem(key)
  }, TANDEM_STORAGE_KEYS)
}

export const test = base.extend<TandemFixtures>({
  tandemClearStorage: async ({ page }, use) => {
    await blockDevBootstrap(page)
    await clearTandemLocalStorage(page)
    await use()
  },

  tandemMockAuth: async ({ page }, use) => {
    await seedMockCredentials(page)
    await use()
    await wipeTandemKeys(page)
  },

  tandemLiveAuth: async ({ page }, use, testInfo) => {
    if (!hasLiveCredentials()) {
      testInfo.skip(true, liveSkipReason())
    }
    const creds = resolveLiveCredentials()
    await loadLiveCredentials(page)
    await use(creds)
    await wipeTandemKeys(page)
  }
})

export { expect }
