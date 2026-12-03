import { expect, type Page } from '@playwright/test'
import {
  MOCK_CREDENTIALS,
  resolveLiveCredentials,
  toMockCredentials,
  type TandemTestCredentials
} from '../../fixtures/credentials'
import {
  TANDEM_STORAGE_KEYS,
  parseStoredCredentials,
  type TandemLocalStorageSnapshot
} from '../../fixtures/localStorage'

export interface SeedLocalStorageOptions {
  credentials: TandemTestCredentials
  /** Mark Settings as verified (default true). */
  verified?: boolean
  /** Remove Tandem keys before seeding (default true). */
  clearFirst?: boolean
}

const ALL_TANDEM_KEYS = Object.values(TANDEM_STORAGE_KEYS)

/** Inject init script that clears Tandem localStorage keys before page load. */
export async function clearTandemLocalStorage(page: Page) {
  await blockDevBootstrap(page)
  await page.addInitScript((keys) => {
    for (const key of keys) localStorage.removeItem(key)
  }, ALL_TANDEM_KEYS)
}

/** Prevent dev bootstrap from overwriting seeded localStorage when reusing a running dev server. */
export async function blockDevBootstrap(page: Page) {
  await page.route('**/auth/login', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        json: {
          autoLoginEnabled: false,
          baseUrl: null,
          penpotLoginUrl: null,
          hasPat: false,
          hasPasswordCredentials: false
        }
      })
      return
    }
    await route.fulfill({
      status: 403,
      json: { message: 'auth/login blocked in e2e' }
    })
  })
  await page.route('**/api/dev/bootstrap', async (route) => {
    await route.fulfill({
      json: { enabled: false, credentials: null }
    })
  })
}

/** Seed credentials + optional verified marker via init script (call before goto). */
export async function seedTandemLocalStorage(
  page: Page,
  opts: SeedLocalStorageOptions
) {
  await blockDevBootstrap(page)
  const verified = opts.verified !== false
  const clearFirst = opts.clearFirst !== false

  await page.addInitScript(({ keys, payload, verifiedAt, wipe }) => {
    if (wipe) {
      for (const key of Object.values(keys)) localStorage.removeItem(key)
    }
    localStorage.setItem(keys.credentials, JSON.stringify(payload))
    if (verifiedAt) {
      localStorage.setItem(keys.penpotVerifiedAt, verifiedAt)
    }
  }, {
    keys: TANDEM_STORAGE_KEYS,
    payload: opts.credentials,
    verifiedAt: verified ? String(Date.now()) : null,
    wipe: clearFirst
  })
}

/** Mock PAT/MCP for routed e2e tests. */
export async function seedMockCredentials(
  page: Page,
  overrides: Partial<TandemTestCredentials> = {}
) {
  await seedTandemLocalStorage(page, {
    credentials: toMockCredentials(overrides)
  })
}

/** Load real credentials from .env into the browser profile. */
export async function loadLiveCredentials(page: Page) {
  await seedTandemLocalStorage(page, {
    credentials: resolveLiveCredentials()
  })
}

/** Back-compat wrapper — accepts partial mock or live credential overrides. */
export async function seedPenpotCredentials(
  page: Page,
  opts: Partial<TandemTestCredentials> = {}
) {
  const credentials: TandemTestCredentials = {
    baseUrl: opts.baseUrl ?? MOCK_CREDENTIALS.baseUrl,
    accessToken: opts.accessToken ?? MOCK_CREDENTIALS.accessToken,
    mcpToken: opts.mcpToken ?? MOCK_CREDENTIALS.mcpToken
  }
  await seedTandemLocalStorage(page, { credentials })
}

/** Read persisted Tandem keys after navigation (for assertions). */
export async function readTandemLocalStorage(page: Page): Promise<TandemLocalStorageSnapshot> {
  return page.evaluate((keys) => {
    const rawCreds = localStorage.getItem(keys.credentials)
    const rawVerified = localStorage.getItem(keys.penpotVerifiedAt)
    let credentials = null
    if (rawCreds) {
      try {
        credentials = JSON.parse(rawCreds)
      } catch {
        credentials = null
      }
    }
    return {
      credentials,
      penpotVerifiedAt: rawVerified ? Number(rawVerified) : null
    }
  }, TANDEM_STORAGE_KEYS)
}

export async function expectStoredCredentials(
  page: Page,
  expected: Partial<TandemTestCredentials>
) {
  const snapshot = await readTandemLocalStorage(page)
  expect(snapshot.credentials).not.toBeNull()
  if (expected.baseUrl) {
    expect(snapshot.credentials!.baseUrl).toBe(expected.baseUrl.replace(/\/$/, ''))
  }
  if (expected.accessToken) {
    expect(snapshot.credentials!.accessToken).toBe(expected.accessToken)
  }
  if (expected.mcpToken) {
    expect(snapshot.credentials!.mcpToken).toBe(expected.mcpToken)
  }
}

export { parseStoredCredentials, MOCK_CREDENTIALS, resolveLiveCredentials }
