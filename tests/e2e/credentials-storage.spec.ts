import { MOCK_CREDENTIALS } from '../fixtures/credentials'
import { TANDEM_STORAGE_KEYS } from '../fixtures/localStorage'
import { expect, test } from './fixtures/tandem-test'
import {
  expectStoredCredentials,
  readTandemLocalStorage,
  seedTandemLocalStorage
} from './helpers/credentials'
import { penpotHealthJson } from './helpers'

test.describe('Tandem credential localStorage fixtures', () => {
  test('tandemClearStorage leaves credentials unset on first load', async ({ page, tandemClearStorage: _tandemClearStorage }) => {
    await page.route('**/api/health', async (route) => {
      await route.fulfill({ json: penpotHealthJson() })
    })

    await page.goto('/settings')

    const snapshot = await readTandemLocalStorage(page)
    expect(snapshot.credentials).toBeNull()
    expect(snapshot.penpotVerifiedAt).toBeNull()
  })

  test('tandemMockAuth seeds mock PAT/MCP before navigation', async ({ page, tandemMockAuth: _tandemMockAuth }) => {
    await page.route('**/api/health', async (route) => {
      await route.fulfill({ json: penpotHealthJson() })
    })

    await page.goto('/settings')
    await expectStoredCredentials(page, MOCK_CREDENTIALS)
  })

  test('seedTandemLocalStorage can replace credentials mid-test', async ({ page, tandemClearStorage: _tandemClearStorage }) => {
    await seedTandemLocalStorage(page, {
      credentials: MOCK_CREDENTIALS,
      clearFirst: false
    })

    await page.route('**/api/health', async (route) => {
      await route.fulfill({ json: penpotHealthJson() })
    })

    await page.goto('/settings')
    await expectStoredCredentials(page, MOCK_CREDENTIALS)

    await page.evaluate((keys) => {
      localStorage.removeItem(keys.credentials)
      localStorage.removeItem(keys.penpotVerifiedAt)
    }, TANDEM_STORAGE_KEYS)

    const cleared = await readTandemLocalStorage(page)
    expect(cleared.credentials).toBeNull()
    expect(cleared.penpotVerifiedAt).toBeNull()
  })
})
