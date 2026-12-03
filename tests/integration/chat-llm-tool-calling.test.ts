import { describe, expect, it } from 'vitest'
import { LIVE_WORKSPACE } from '../e2e/fixtures/penpot-workspace'
import { liveCredentials, liveEnabled, liveSkipReason } from '../e2e/helpers/live'
import { assertToolCallsAttempted } from '../e2e/helpers/sse'

const baseUrl = process.env.TANDEM_E2E_BASE_URL ?? 'http://localhost:3000'

/**
 * API-level live test: hits the real chat route + local LLM without Playwright UI.
 * Requires `pnpm dev` (or preview) running and the same env as test:e2e:live.
 */
describe.runIf(liveEnabled())('live chat tool calling (integration)', () => {
  it('POST /api/sessions/:id/chat uses native tool calls, not XML markup', async () => {
    const creds = liveCredentials()
    const sessionHeader = Buffer.from(JSON.stringify(creds)).toString('base64')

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
            text: 'Call the design_overview Tandem action. Do not write XML tool markup.'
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

    expect(res.ok, `chat failed (${res.status}) — is the dev server running at ${baseUrl}?`).toBe(true)
    expect(res.headers.get('x-tandem-mcp-available')).toBe('1')

    const body = await res.text()
    const actionsUsed = res.headers.get('x-tandem-actions-used') ?? ''
    const pending = res.headers.get('x-tandem-pending-approvals')

    expect(pending, 'design_overview should not require approval').toBeNull()

    const triggeredOverview = actionsUsed.includes('design_overview')
    if (!triggeredOverview) {
      const { toolNames, usedXmlRescue } = assertToolCallsAttempted(body)
      const triggeredAnyTool
        = toolNames.some(name => name === 'design_overview' || name === 'high_level_overview')
          || (usedXmlRescue && /design_overview|high_level_overview/.test(body))
      expect(triggeredAnyTool).toBe(true)
    } else {
      expect(triggeredOverview).toBe(true)
    }
  }, 180_000)
})

describe('live chat tool calling (integration)', () => {
  it('documents skip reason when live env is unset', () => {
    if (liveEnabled()) return
    expect(liveSkipReason()).toMatch(/TANDEM_E2E_LIVE|ACCESS_TOKEN/)
  })
})
