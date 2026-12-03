import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

it('packages only the three Figma runtime files, without provisioning extras', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'tandem-package-'))
  try {
    const scripts = join(fixture, 'scripts')
    mkdirSync(scripts)
    const script = join(scripts, 'package-plugin.mjs')
    cpSync(join(ROOT, 'plugins/figma/scripts/package-plugin.mjs'), script)
    for (const file of ['manifest.json', 'code.js', 'ui.html', 'private-config.json', 'public-ca.pem']) {
      writeFileSync(join(fixture, file), file)
    }
    execFileSync(process.execPath, [script], {
      env: { ...process.env, TANDEM_FIGMA_CA_BUNDLE: join(fixture, 'public-ca.pem'), TANDEM_FIGMA_SETUP_NOTES: join(fixture, 'private-config.json') }
    })
    const contents = execFileSync('unzip', ['-Z', '-1', join(fixture, 'release/tandem-figma-plugin.zip')], { encoding: 'utf8' })
    expect(contents.trim().split('\n').sort()).toEqual([
      'tandem-figma/', 'tandem-figma/code.js', 'tandem-figma/manifest.json', 'tandem-figma/ui.html'
    ])
    expect(readFileSync(join(fixture, 'release/tandem-figma/ui.html'), 'utf8')).toBe('ui.html')
  } finally {
    rmSync(fixture, { recursive: true, force: true })
  }
})
