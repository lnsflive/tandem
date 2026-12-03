import { expect, request as apiRequest, test } from '@playwright/test'
import { LIVE_WORKSPACE, tandemWorkspacePath } from '../fixtures/penpot-workspace'
import { loadLiveCredentials } from '../helpers'
import {
  callCanvasOp,
  waitForPenpotPlugin
} from '../helpers/canvas-ops-api'
import {
  liveEnabled,
  liveSkipReason
} from '../helpers/live'
import { assertToolCallsAttempted } from '../helpers/sse'
import { llmReachable, llmSkipReason } from '../helpers/llm'

/**
 * Live harness: real local LLM (OPENAI_BASE_URL / LLM_CHAT_MODEL from .env),
 * real Penpot REST + MCP, and the workspace file from penpot.example.com.
 *
 * Prerequisites:
 *   TANDEM_E2E_LIVE=1
 *   PENPOT_ACCESS_TOKEN=<pat>   (or TANDEM_E2E_ACCESS_TOKEN)
 *   Optional: PENPOT_MCP_TOKEN if different from access token
 *
 * The Penpot MCP plugin must be connected in the Tandem iframe tab (same token).
 * Run headed if the plugin needs a visible canvas: TANDEM_E2E_HEADED=1
 *
 *   pnpm test:e2e:live
 */
test.describe.configure({ mode: 'serial', timeout: 240_000 })

test.describe('live: LLM + Penpot MCP edit via chat', () => {
  test.beforeEach(async () => {
    test.skip(!liveEnabled(), liveSkipReason())
    test.skip(!(await llmReachable()), llmSkipReason())
  })

  test('workspace loads the real Penpot file', async ({ page }) => {
    await loadLiveCredentials(page)

    await page.goto(tandemWorkspacePath(LIVE_WORKSPACE))

    // Real metadata from Penpot REST — not mocked.
    await expect(page.getByRole('textbox')).toBeEnabled({ timeout: 30_000 })
    await expect(page.locator('iframe[title="Penpot workspace"]')).toBeVisible({ timeout: 30_000 })
  })

  test('LLM invokes native MCP tools (smoke)', async ({ page, baseURL }) => {
    await loadLiveCredentials(page)

    const api = await apiRequest.newContext({ baseURL })
    await waitForPenpotPlugin(api)

    await page.goto(tandemWorkspacePath(LIVE_WORKSPACE))
    await page.locator('iframe[title="Penpot workspace"]').waitFor({ timeout: 30_000 })

    const chatResponse = page.waitForResponse(
      res => res.url().includes(`/api/sessions/${LIVE_WORKSPACE.fileId}/chat`)
        && res.request().method() === 'POST',
      { timeout: 180_000 }
    )

    const prompt = page.getByRole('textbox')
    await prompt.fill(
      'Use the high_level_overview Penpot MCP tool now. Do not describe the API in prose — call the tool.'
    )
    await prompt.press('Enter')

    const response = await chatResponse
    expect(response.headers()['x-tandem-mcp-available']).toBe('1')

    const body = await response.text()
    const { toolNames, usedXmlRescue } = assertToolCallsAttempted(body)

    if (usedXmlRescue) {
      console.warn('[live] LLM emitted XML tool calls; server-side rescue executed them.')
    }

    // Either path counts: native tool events OR XML rescue.
    const triggeredAnyTool = toolNames.length > 0 || usedXmlRescue
    expect(triggeredAnyTool).toBe(true)

    await api.dispose()
  })

  test('chat squares a selected rectangle via execute_code', async ({ page, baseURL }) => {
    await loadLiveCredentials(page)

    const api = await apiRequest.newContext({ baseURL })
    await waitForPenpotPlugin(api)

    await page.goto(tandemWorkspacePath(LIVE_WORKSPACE))
    await page.locator('iframe[title="Penpot workspace"]').waitFor({ timeout: 30_000 })

    const setup = await callCanvasOp<{ width: number, height: number }>(api, 'setup-test-rectangle')
    expect(setup.ok).toBe(true)
    expect(setup.result.width).toBeGreaterThan(setup.result.height ?? 0)

    const chatResponse = page.waitForResponse(
      res => res.url().includes(`/api/sessions/${LIVE_WORKSPACE.fileId}/chat`)
        && res.request().method() === 'POST',
      { timeout: 180_000 }
    )

    const prompt = page.getByRole('textbox')
    await prompt.fill(
      'A rectangle is selected on the canvas (wider than tall). '
      + 'Resize the selected shape so width and height are equal — make it a square. '
      + 'You must use the execute_code tool to apply the change in Penpot.'
    )
    await prompt.press('Enter')

    const response = await chatResponse
    expect(response.headers()['x-tandem-mcp-available']).toBe('1')

    const body = await response.text()
    const { toolNames, usedXmlRescue } = assertToolCallsAttempted(body)

    // The LLM must have asked for execute_code somehow — either as a
    // native tool call (visible in the SSE stream) or as XML markup in
    // text that the server rescued.
    const askedForExecuteCode
      = toolNames.includes('execute_code')
        || (usedXmlRescue && body.includes('execute_code'))
    expect(askedForExecuteCode).toBe(true)

    // Poll canvas via canvas-ops API until the selection is square.
    let squared = false
    for (let attempt = 0; attempt < 15; attempt++) {
      const bounds = await callCanvasOp<{
        count: number
        items: Array<{ width?: number, height?: number }>
      }>(api, 'read-selection')

      const shape = bounds.result.items[0]
      if (shape?.width != null && shape?.height != null
        && Math.abs(shape.width - shape.height) < 2) {
        squared = true
        break
      }
      await page.waitForTimeout(2_000)
    }

    expect(squared).toBe(true)

    await api.dispose()
  })

  test('multi-turn chat: overview then edit selected shape', async ({ page, baseURL }) => {
    await loadLiveCredentials(page)

    const api = await apiRequest.newContext({ baseURL })
    await waitForPenpotPlugin(api)

    await page.goto(tandemWorkspacePath(LIVE_WORKSPACE))
    await page.locator('iframe[title="Penpot workspace"]').waitFor({ timeout: 30_000 })

    await callCanvasOp(api, 'setup-test-rectangle')

    const prompt = page.getByRole('textbox')

    // Turn 1 — read context
    const turn1 = page.waitForResponse(
      res => res.url().includes(`/api/sessions/${LIVE_WORKSPACE.fileId}/chat`)
        && res.request().method() === 'POST',
      { timeout: 180_000 }
    )
    await prompt.fill('Call design_overview to inspect this file. One sentence summary only.')
    await prompt.press('Enter')
    const res1 = await turn1
    expect(res1.ok, 'turn 1 chat should succeed — is the LLM running?').toBe(true)
    expect(res1.headers()['x-tandem-mcp-available']).toBe('1')

    // Turn 2 — edit via execute_code
    const turn2 = page.waitForResponse(
      res => res.url().includes(`/api/sessions/${LIVE_WORKSPACE.fileId}/chat`)
        && res.request().method() === 'POST',
      { timeout: 180_000 }
    )
    await prompt.fill(
      '@selected Make the selected rectangle a square using design_execute_code.'
    )
    await prompt.press('Enter')
    const res2 = await turn2
    expect(res2.ok).toBe(true)

    const body2 = await res2.text()
    const { toolNames, usedXmlRescue } = assertToolCallsAttempted(body2)
    const askedForExecuteCode
      = toolNames.some(n => n.includes('execute_code'))
        || (usedXmlRescue && body2.includes('execute_code'))
    expect(askedForExecuteCode).toBe(true)

    let squared = false
    for (let attempt = 0; attempt < 15; attempt++) {
      const bounds = await callCanvasOp<{
        items: Array<{ width?: number, height?: number }>
      }>(api, 'read-selection')
      const shape = bounds.result.items[0]
      if (shape?.width != null && shape?.height != null
        && Math.abs(shape.width - shape.height) < 2) {
        squared = true
        break
      }
      await page.waitForTimeout(2_000)
    }
    expect(squared).toBe(true)

    await api.dispose()
  })
})
