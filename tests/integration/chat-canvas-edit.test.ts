import { describe, expect, it } from 'vitest'
import { LIVE_WORKSPACE } from '../e2e/fixtures/penpot-workspace'
import { liveCredentials, liveEnabled, liveSkipReason } from '../e2e/helpers/live'
import { collectAssistantText, parseSseEvents } from '../e2e/helpers/sse'

const baseUrl = process.env.TANDEM_E2E_BASE_URL ?? 'http://localhost:3000'

/**
 * Verifies chat auto-approves editor writes by default and strips markup.
 */
describe.runIf(liveEnabled())('live chat canvas edit (integration)', () => {
  it('POST chat strips markup and attempts execute_code without explicit autoApproveAll', async () => {
    const creds = liveCredentials()
    const sessionHeader = Buffer.from(JSON.stringify(creds)).toString('base64')

    const mcpTest = await fetch(`${baseUrl}/api/designTool/mcp-test`, {
      method: 'POST',
      headers: { 'x-tandem-session': sessionHeader }
    })
    const mcpBody = await mcpTest.json() as { pluginConnected: boolean, message: string }
    if (!mcpBody.pluginConnected) {
      console.warn(`[integration] skipping — ${mcpBody.message}`)
      return
    }

    await fetch(`${baseUrl}/api/designTool/canvas-ops/setup-test-rectangle`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tandem-session': sessionHeader
      },
      body: JSON.stringify({})
    })

    const res = await fetch(`${baseUrl}/api/sessions/${LIVE_WORKSPACE.fileId}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-tandem-session': sessionHeader
      },
      body: JSON.stringify({
        messages: [{
          id: 'user-1',
          role: 'user',
          parts: [{
            type: 'text',
            text: '@selected Put a matching blue box to the right of the selected shape using design_execute_code.'
          }]
        }],
        context: {
          fileId: LIVE_WORKSPACE.fileId,
          pageId: LIVE_WORKSPACE.pageId,
          teamId: LIVE_WORKSPACE.teamId,
          adapterId: 'penpot'
        }
      })
    })

    expect(res.ok, `chat failed (${res.status})`).toBe(true)
    expect(res.headers.get('x-tandem-mcp-available')).toBe('1')

    const body = await res.text()
    const events = parseSseEvents(body)
    const assistantText = collectAssistantText(events)

    expect(assistantText).not.toMatch(/TOOL_CALL|END_TOOL_CALL|<tool_call>/)

    const actionsUsed = res.headers.get('x-tandem-actions-used') ?? ''
    const pending = res.headers.get('x-tandem-pending-approvals')
    expect(pending, 'editor writes should auto-approve by default').toBeNull()

    const attemptedWrite = actionsUsed.includes('design_execute_code')
      || assistantText.toLowerCase().includes('design_execute_code')
      || body.includes('design_execute_code')
    expect(attemptedWrite).toBe(true)
  }, 240_000)
})

describe('live chat canvas edit (integration)', () => {
  it('documents skip reason when live env is unset', () => {
    if (liveEnabled()) return
    expect(liveSkipReason()).toMatch(/TANDEM_E2E_LIVE|ACCESS_TOKEN/)
  })
})
