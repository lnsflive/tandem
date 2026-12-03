import { expect, request as apiRequest, test } from '@playwright/test'
import { LIVE_WORKSPACE, tandemWorkspacePath } from '../fixtures/penpot-workspace'
import { loadLiveCredentials } from '../helpers'
import { callCanvasOp, waitForPenpotPlugin } from '../helpers/canvas-ops-api'
import { liveEnabled, liveSkipReason } from '../helpers/live'

/**
 * Live canvas-ops API against the real Penpot workspace (PENPOT_DEFAULT_* in .env).
 * Requires TANDEM_E2E_LIVE=1 and MCP plugin connected in the Tandem iframe tab.
 */
test.describe.configure({ mode: 'serial', timeout: 240_000 })

test.describe('live: canvas-ops API', () => {
  test.beforeEach(() => {
    test.skip(!liveEnabled(), liveSkipReason())
  })

  test('catalog lists common ops', async ({ baseURL }) => {
    const api = await apiRequest.newContext({ baseURL })
    const res = await api.get('/api/designTool/canvas-ops')
    expect(res.ok()).toBe(true)
    const body = await res.json() as { ops: Array<{ id: string }> }
    const ids = body.ops.map(o => o.id)
    expect(ids).toContain('create-rectangle')
    expect(ids).toContain('create-triangle')
    expect(ids).toContain('read-selection')
    await api.dispose()
  })

  test('create rectangle, triangle, read selection, cleanup', async ({ page, baseURL }) => {
    await loadLiveCredentials(page)

    const api = await apiRequest.newContext({ baseURL })
    await waitForPenpotPlugin(api)

    await page.goto(tandemWorkspacePath(LIVE_WORKSPACE))
    await page.locator('iframe[title="Penpot workspace"]').waitFor({ timeout: 30_000 })

    // Cleanup prior test artifacts
    await callCanvasOp(api, 'delete-by-name-prefix', { prefix: 'tandem-test-' })

    const before = await callCanvasOp<{ count: number }>(api, 'count-shapes')
    expect(before.ok).toBe(true)
    expect(before.pluginConnected).toBe(true)

    const rect = await callCanvasOp<{
      id: string
      width: number
      height: number
      name: string
    }>(api, 'create-rectangle', {
      x: 400,
      y: 300,
      width: 140,
      height: 70,
      fill: '#2563eb',
      name: 'tandem-test-rect'
    })
    expect(rect.ok).toBe(true)
    expect(rect.result.width).toBe(140)
    expect(rect.result.height).toBe(70)

    const triangle = await callCanvasOp<{
      id: string
      name: string
    }>(api, 'create-triangle', {
      fill: '#ef4444',
      size: 72,
      aboveSelection: true
    })
    expect(triangle.ok, triangle.error ?? 'create-triangle failed').toBe(true)
    expect(triangle.result.name).toBe('tandem-test-triangle')

    const selection = await callCanvasOp<{
      count: number
      items: Array<{ id: string, name: string | null }>
    }>(api, 'read-selection')
    expect(selection.ok).toBe(true)
    expect(selection.result.count).toBeGreaterThan(0)
    expect(selection.result.items.some(i => i.name === 'tandem-test-triangle')).toBe(true)

    const after = await callCanvasOp<{ count: number }>(api, 'count-shapes')
    expect(after.result.count).toBeGreaterThan(before.result.count)

    const context = await callCanvasOp(api, 'read-context')
    expect(context.ok).toBe(true)
    const workspace = context.result as { fileId?: string, pageId?: string } | null
    if (workspace?.fileId) {
      expect(workspace.fileId).toBe(LIVE_WORKSPACE.fileId)
    }

    const cleanup = await callCanvasOp<{ count: number }>(api, 'delete-by-name-prefix', {
      prefix: 'tandem-test-'
    })
    expect(cleanup.ok).toBe(true)
    expect(cleanup.result.count).toBeGreaterThanOrEqual(2)

    await api.dispose()
  })

  test('setup-test-rectangle then square-selection', async ({ page, baseURL }) => {
    await loadLiveCredentials(page)

    const api = await apiRequest.newContext({ baseURL })
    await waitForPenpotPlugin(api)

    await page.goto(tandemWorkspacePath(LIVE_WORKSPACE))
    await page.locator('iframe[title="Penpot workspace"]').waitFor({ timeout: 30_000 })

    await callCanvasOp(api, 'delete-by-name-prefix', { prefix: 'tandem-test-' })

    const setup = await callCanvasOp<{
      width: number
      height: number
    }>(api, 'setup-test-rectangle')
    expect(setup.ok).toBe(true)
    expect(setup.result.width).toBeGreaterThan(setup.result.height)

    const squared = await callCanvasOp<{
      width: number
      height: number
      isSquare: boolean
    }>(api, 'square-selection')
    expect(squared.ok).toBe(true)
    expect(Math.abs(squared.result.width - squared.result.height)).toBeLessThan(2)

    await callCanvasOp(api, 'delete-by-name-prefix', { prefix: 'tandem-test-' })
    await api.dispose()
  })
})
