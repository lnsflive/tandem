import { expect, test } from '@playwright/test'
import { seedPenpotCredentials, penpotHealthJson } from './helpers'
import { tandemWorkspacePath, WORKSPACE } from './fixtures/penpot-workspace'

/**
 * Mocked E2E: chat on a workspace URL sends file context and renders an
 * execute_code tool part. For real LLM + Penpot + MCP, run `pnpm test:e2e:live`.
 */
test.describe('design edit via chat', () => {
  test('workspace URL sends file context and surfaces execute_code tool', async ({ page }) => {
    await seedPenpotCredentials(page)

    let chatBody: { context?: { fileId?: string, pageId?: string, teamId?: string } } | null = null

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
      chatBody = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream; charset=utf-8' },
        body: [
          'data: {"type":"start"}',
          '',
          'data: {"type":"start-step"}',
          '',
          'data: {"type":"tool-input-start","toolCallId":"call-1","toolName":"execute_code"}',
          '',
          'data: {"type":"tool-input-available","toolCallId":"call-1","toolName":"execute_code","input":{"code":"return penpot.currentPage.name;"}}',
          '',
          'data: {"type":"tool-output-available","toolCallId":"call-1","output":"Primitives"}',
          '',
          'data: {"type":"finish-step"}',
          '',
          'data: {"type":"text-start","id":"txt-1"}',
          '',
          'data: {"type":"text-delta","id":"txt-1","delta":"Updated token swatch on the canvas."}',
          '',
          'data: {"type":"text-end","id":"txt-1"}',
          '',
          'data: {"type":"finish"}',
          ''
        ].join('\n')
      })
    })

    await page.goto(tandemWorkspacePath(WORKSPACE))

    await expect(page.getByText('Demo Design System')).toBeVisible({ timeout: 10_000 })

    const prompt = page.getByRole('textbox')
    await prompt.fill('Add a primary-500 color token to this page')
    await prompt.press('Enter')

    await expect.poll(() => chatBody?.context?.fileId).toBe(WORKSPACE.fileId)
    expect(chatBody?.context?.pageId).toBe(WORKSPACE.pageId)
    expect(chatBody?.context?.teamId).toBe(WORKSPACE.teamId)

    await expect(page.getByRole('button', { name: 'execute_code' })).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText('Updated token swatch on the canvas.')).toBeVisible()
  })
})
