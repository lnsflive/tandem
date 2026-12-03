import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

// Uses an isolated browser and an explicitly illustrative conversation.
// No real account, AI request, design file, or credential is loaded.
const baseURL = process.env.SCREENSHOT_BASE_URL || 'http://localhost:3101'
const directory = fileURLToPath(new URL('../docs/screenshots/', import.meta.url))
await mkdir(directory, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' })
  await page.route('**/api/dev/bootstrap', route => route.fulfill({ json: { enabled: false, credentials: null } }))
  await page.route('**/auth/login', route => route.fulfill({ json: { autoLoginEnabled: false } }))
  await page.route('**/api/health', route => route.fulfill({ json: {
    ok: true,
    llm: { configured: true, model: 'Design assistant' },
    designTool: { id: 'penpot', label: 'Penpot', configured: false, baseUrl: '', defaultWorkspace: null },
    agent: { autoApproveAll: false, requireApproval: true }
  } }))
  // Fail closed if a future startup path tries to connect to a configured service.
  await page.route('**/api/sessions/*/chat', route => route.abort())
  await page.addInitScript(() => {
    localStorage.clear()
    localStorage.setItem('tandem:chat:00000000-0000-4000-8000-000000000002', JSON.stringify([
      { id: 'example-user', role: 'user', parts: [{ type: 'text', text: 'What can we work on together in a design file?' }] },
      { id: 'example-assistant', role: 'assistant', parts: [{ type: 'text', text: '## A design partner beside your canvas\n\nWith a design file connected, you can ask me to:\n\n- Describe screens and selected elements\n- Walk through your design system\n- Generate code snippets\n- Read and edit the file through MCP\n\nUse **@selected** to refer to the current selection, or **/** to browse commands.\n\nThis is an illustrative conversation for the portfolio.' }] }
    ]))
  })
  await page.goto(`${baseURL}/workspace?team-id=00000000-0000-4000-8000-000000000001&file-id=00000000-0000-4000-8000-000000000002`)
  const rail = page.locator('aside')
  await expect(rail.getByText('A design partner beside your canvas')).toBeVisible({ timeout: 60000 })
  await page.evaluate(() => document.fonts.ready)
  await page.addStyleTag({ content: '#nuxt-devtools-container { display: none !important; }' })
  await expect(page.getByText('Add your Penpot login in Settings to enable file/page tracking.', { exact: true })).toBeHidden({ timeout: 15000 })
  // Icons load independently of the chat text in development.
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toBeVisible()
  await rail.screenshot({ path: `${directory}chat.png`, animations: 'disabled' })
  const composer = rail.locator('textarea')
  await composer.fill('/')
  await expect(page.getByRole('listbox', { name: 'Chat commands' })).toBeVisible()
  await expect(page.getByRole('listbox', { name: 'Chat commands' })).toHaveCSS('width', '320px')
  await rail.screenshot({ path: `${directory}commands.png`, animations: 'disabled' })
  await composer.fill('')
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog')
  await expect(settings).toBeVisible()
  await settings.screenshot({ path: `${directory}settings.png`, animations: 'disabled' })
} finally {
  await browser.close()
}
