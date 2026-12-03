import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

describe('build-plugin-manifest.mjs', () => {
  it.each([
    undefined,
    'https://api.example.com/v1',
    'http://localhost:1234/v1',
    'not-a-url'
  ])('permits user-selected providers regardless of build-time URL: %s', (baseUrl) => {
    const fixture = mkdtempSync(join(tmpdir(), 'tandem-manifest-'))
    try {
      for (const path of ['scripts/build-plugin-manifest.mjs', 'plugins/figma/manifest.template.json']) {
        mkdirSync(dirname(join(fixture, path)), { recursive: true })
        cpSync(join(ROOT, path), join(fixture, path))
      }
      if (baseUrl !== undefined) {
        writeFileSync(join(fixture, '.env'), `OPENAI_BASE_URL=${baseUrl}\n`)
      }
      execFileSync(process.execPath, [join(fixture, 'scripts/build-plugin-manifest.mjs'), '--tool', 'figma'])

      const manifest = JSON.parse(readFileSync(join(fixture, 'plugins/figma/manifest.json'), 'utf8'))
      expect(manifest.name).toBe('Tandem (Figma)')
      expect(manifest.main).toBe('code.js')
      expect(manifest.ui).toBe('ui.html')
      expect(manifest.networkAccess.allowedDomains).toEqual(['*'])
      expect(manifest.networkAccess.reasoning).toContain('chosen by the user')
      expect(manifest.networkAccess.devAllowedDomains).toBeUndefined()
    } finally {
      rmSync(fixture, { recursive: true, force: true })
    }
  })
})
