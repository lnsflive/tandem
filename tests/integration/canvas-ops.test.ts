import { describe, expect, it } from 'vitest'
import { LIVE_WORKSPACE } from '../e2e/fixtures/penpot-workspace'
import { liveEnabled, liveSkipReason, sessionHeader } from '../e2e/helpers/live'

const baseUrl = process.env.TANDEM_E2E_BASE_URL ?? 'http://localhost:3000'

/**
 * API-level live test for canvas-ops (no Playwright UI).
 * Requires dev server + MCP plugin connected in a Penpot tab with the same token.
 */
describe.runIf(liveEnabled())('live canvas-ops (integration)', () => {
  it('GET /api/designTool/canvas-ops returns catalog', async () => {
    const res = await fetch(`${baseUrl}/api/designTool/canvas-ops`)
    expect(res.ok).toBe(true)
    const body = await res.json() as { ops: Array<{ id: string }> }
    expect(body.ops.length).toBeGreaterThan(5)
  })

  it('POST create-rectangle + read-selection when plugin connected', async () => {
    const header = sessionHeader()

    const mcpTest = await fetch(`${baseUrl}/api/designTool/mcp-test`, {
      method: 'POST',
      headers: { 'x-tandem-session': header }
    })
    const mcpBody = await mcpTest.json() as { pluginConnected: boolean, message: string }
    if (!mcpBody.pluginConnected) {
      console.warn(`[integration] skipping canvas op — ${mcpBody.message}`)
      return
    }

    await fetch(`${baseUrl}/api/designTool/canvas-ops/delete-by-name-prefix`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tandem-session': header
      },
      body: JSON.stringify({ prefix: 'tandem-test-' })
    })

    const createRes = await fetch(`${baseUrl}/api/designTool/canvas-ops/create-rectangle`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tandem-session': header
      },
      body: JSON.stringify({
        x: 360,
        y: 280,
        width: 100,
        height: 60,
        name: 'tandem-test-rect'
      })
    })
    expect(createRes.ok).toBe(true)
    const created = await createRes.json() as {
      ok: boolean
      pluginConnected: boolean
      result: { id: string, width: number }
    }
    expect(created.ok).toBe(true)
    expect(created.pluginConnected).toBe(true)
    expect(created.result.width).toBe(100)

    const ctxRes = await fetch(`${baseUrl}/api/designTool/canvas-ops/read-context`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tandem-session': header
      },
      body: JSON.stringify({})
    })
    const ctx = await ctxRes.json() as { ok: boolean, result: { fileId?: string } | null }
    expect(ctx.ok).toBe(true)
    if (ctx.result?.fileId) {
      expect(ctx.result.fileId).toBe(LIVE_WORKSPACE.fileId)
    }

    await fetch(`${baseUrl}/api/designTool/canvas-ops/delete-by-name-prefix`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tandem-session': header
      },
      body: JSON.stringify({ prefix: 'tandem-test-' })
    })
  }, 120_000)
})

describe('live canvas-ops (integration) — skipped', () => {
  it.skipIf(liveEnabled())('requires TANDEM_E2E_LIVE=1', () => {
    expect(liveSkipReason()).toBeTruthy()
  })
})
