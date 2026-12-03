import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadLlmDefaults } from '../../plugins/figma/llm-defaults'

function withConfig(config: unknown, check: (path: string) => void) {
  const directory = mkdtempSync(join(tmpdir(), 'tandem-defaults-'))
  try {
    const path = join(directory, 'defaults.json')
    writeFileSync(path, JSON.stringify(config))
    check(path)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

describe('Figma distribution defaults', () => {
  it('ships blank settings unless a deployment file is explicitly selected', () => {
    expect(loadLlmDefaults()).toEqual({ baseUrl: '', model: '', apiKey: '' })
  })

  it('accepts endpoint and model without supplying a user credential', () => {
    withConfig({ baseUrl: 'https://model.example.com/v1/', model: 'demo' }, (path) => {
      expect(loadLlmDefaults(path)).toEqual({ baseUrl: 'https://model.example.com/v1', model: 'demo', apiKey: '' })
    })
  })

  it.each([
    { baseUrl: 'https://model.example.com/v1', apiKey: 'test-only-sentinel' },
    { baseUrl: 'https://user:password@example.com/v1' },
    { baseUrl: 'https://model.example.com/v1?key=test-only-sentinel' },
    { baseUrl: 'file:///tmp/model' },
    { baseUrl: 123 },
    { model: 123 },
    null
  ])('rejects credentials or malformed distribution config: %j', (config) => {
    withConfig(config, path => expect(() => loadLlmDefaults(path)).toThrow())
  })
})
