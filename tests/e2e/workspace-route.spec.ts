import { expect, test } from '@playwright/test'
import { seedPenpotCredentials, penpotHealthJson } from './helpers'
import { tandemWorkspacePath, WORKSPACE } from './fixtures/penpot-workspace'

test.describe('workspace route', () => {
  test('matches Penpot query shape and hydrates chat context', async ({ page }) => {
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

    const path = tandemWorkspacePath(WORKSPACE)
    expect(path).toBe(
      '/workspace?team-id=00000000-0000-4000-8000-000000000001'
      + '&file-id=00000000-0000-4000-8000-000000000002'
      + '&page-id=00000000-0000-4000-8000-000000000003'
    )

    await page.goto(path)

    await expect(page).toHaveURL(new RegExp(`/workspace\\?.*file-id=${WORKSPACE.fileId}`))
    await expect(page.getByText('Demo Design System')).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText(/Page · Primitives/)).toBeVisible()
  })
})
