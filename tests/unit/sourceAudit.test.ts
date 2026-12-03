import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const SCRIPT = fileURLToPath(new URL('../../scripts/audit-source.mjs', import.meta.url))

it.each([
  ['.env', false],
  ['.env.local', false],
  ['nested/.npmrc', false],
  ['nested/mcp.json', false],
  ['provisioning/defaults.json', false],
  ['certificates/public.crt', false],
  ['.env.example', true],
  ['mcp.example.json', true]
])('checks tracked configuration boundaries: %s', (path, allowed) => {
  const fixture = mkdtempSync(join(tmpdir(), 'tandem-audit-'))
  try {
    execFileSync('git', ['init', '-q', fixture])
    mkdirSync(dirname(join(fixture, path)), { recursive: true })
    writeFileSync(join(fixture, path), 'test-only-sentinel')
    execFileSync('git', ['add', path], { cwd: fixture })
    const result = spawnSync(process.execPath, [SCRIPT], { cwd: fixture, encoding: 'utf8' })
    expect(result.status).toBe(allowed ? 0 : 1)
    expect(result.stderr).not.toContain('test-only-sentinel')
  } finally {
    rmSync(fixture, { recursive: true, force: true })
  }
})
