import { expect, test } from '@playwright/test'
import { seedPenpotCredentials, penpotHealthJson } from './helpers'
import { tandemWorkspacePath, WORKSPACE } from './fixtures/penpot-workspace'

test.describe('MCP-enabled chat', () => {
  test('sends design-tool credentials on chat requests', async ({ page }) => {
    await seedPenpotCredentials(page)

    let chatHeaders: Record<string, string> = {}

    await page.route('**/api/health', async (route) => {
      await route.fulfill({ json: penpotHealthJson() })
    })

    await page.route(`**/api/designTool/files/${WORKSPACE.fileId}`, async (route) => {
      await route.fulfill({
        json: {
          id: WORKSPACE.fileId,
          teamId: WORKSPACE.teamId,
          projectId: 'project-1',
          name: 'Demo Design System',
          isShared: false,
          createdAt: 1,
          modifiedAt: 2,
          pages: [{ id: WORKSPACE.pageId, name: 'Primitives', index: 0 }]
        }
      })
    })

    await page.route(`**/api/sessions/${WORKSPACE.fileId}/chat`, async (route) => {
      chatHeaders = route.request().headers()
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream; charset=utf-8' },
        body: [
          'data: {"type":"start"}',
          '',
          'data: {"type":"start-step"}',
          '',
          'data: {"type":"text-start","id":"txt-1"}',
          '',
          'data: {"type":"text-delta","id":"txt-1","delta":"Done."}',
          '',
          'data: {"type":"text-end","id":"txt-1"}',
          '',
          'data: {"type":"finish-step"}',
          '',
          'data: {"type":"finish"}',
          ''
        ].join('\n')
      })
    })

    await page.goto(tandemWorkspacePath(WORKSPACE))

    await expect(page.getByText('Demo Design System')).toBeVisible({ timeout: 10_000 })

    const prompt = page.getByRole('textbox')
    await prompt.fill('Add a primary color token')
    await prompt.press('Enter')

    await expect.poll(() => chatHeaders['x-tandem-session']).toBeTruthy()

    const decoded = JSON.parse(
      Buffer.from(chatHeaders['x-tandem-session']!, 'base64').toString('utf8')
    )
    expect(decoded.mcpToken).toBe('mcp-test')
    expect(decoded.accessToken).toBe('pat-test')

    await expect(page.getByText('Done.')).toBeVisible({ timeout: 15_000 })
  })
})
