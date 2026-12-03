import { expect, test } from '@playwright/test'
import { seedPenpotCredentials, penpotHealthJson } from './helpers'
import { tandemWorkspacePath, WORKSPACE } from './fixtures/penpot-workspace'

test.describe('chat workspace context', () => {
  test('workspace route shows file name in chat header when metadata is available', async ({ page }) => {
    await seedPenpotCredentials(page)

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

    await page.goto(tandemWorkspacePath(WORKSPACE))

    await expect(page.getByText('Demo Design System')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText(/Page · Primitives/)).toBeVisible()
  })
})
