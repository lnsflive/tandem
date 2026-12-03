import { expect, test } from '@playwright/test'
import { seedPenpotCredentials, penpotHealthJson } from './helpers'
import { tandemWorkspacePath, WORKSPACE } from './fixtures/penpot-workspace'

/**
 * Guards against iframe navigation loops (workspace ↔ dashboard flicker).
 * Canvas-context polling must not re-push the iframe on every tick.
 */
test.describe('penpot iframe navigation stability', () => {
  test('does not spam iframe navigations after load', async ({ page }) => {
    await seedPenpotCredentials(page)

    let canvasPolls = 0
    await page.route('**/api/health', async (route) => {
      await route.fulfill({ json: penpotHealthJson({ proxyPath: '/penpot' }) })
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

    // Simulate MCP canvas sync reporting a page that DIFFERS from the route's
    // boot page-id (the real-world case the user hit). The iframe must follow
    // in the URL bar/store but must NOT be re-navigated/reloaded.
    await page.route('**/api/designTool/canvas-context', async (route) => {
      canvasPolls += 1
      await route.fulfill({
        json: {
          connected: canvasPolls > 1,
          message: canvasPolls > 1 ? 'synced' : 'waiting',
          workspace: canvasPolls > 1
            ? {
                teamId: WORKSPACE.teamId,
                projectId: null,
                fileId: WORKSPACE.fileId,
                fileName: 'Demo Design System',
                pageId: 'a-different-page-id',
                pageName: 'Components',
                selection: []
              }
            : null
        }
      })
    })

    await page.goto(tandemWorkspacePath(WORKSPACE))
    await expect(page.getByText('Demo Design System')).toBeVisible({ timeout: 10_000 })

    // Let canvas sync poll several times (3s interval in app).
    await page.waitForTimeout(8_000)

    const metrics = await page.evaluate(() =>
      (window as unknown as { __tandemPenpotNavMetrics?: { count: number, log: string[] } }).__tandemPenpotNavMetrics
    )

    expect(canvasPolls, 'canvas-context should have been polled').toBeGreaterThan(1)
    expect(metrics?.count ?? 0, `nav log: ${metrics?.log?.join(' | ') ?? 'none'}`).toBeLessThanOrEqual(2)
  })
})
