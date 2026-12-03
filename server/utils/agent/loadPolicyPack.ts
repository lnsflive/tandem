import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export interface DesignPolicyPack {
  brand: string | null
  tokens: Record<string, unknown> | null
  components: Record<string, unknown> | null
  nuxtUiMap: Record<string, unknown> | null
  examples: string | null
  loadedFrom: string | null
}

const PACK_DIR_ENV = 'TANDEM_POLICY_PACK_DIR'

let cachedPack: DesignPolicyPack | null = null

function resolvePackDir(): string | null {
  const configured = process.env[PACK_DIR_ENV]
  if (configured) {
    const abs = resolve(configured)
    return existsSync(abs) ? abs : null
  }

  // Do not auto-load ./design-system unless explicitly enabled (avoids loading a policy pack that the user did not enable).
  if (process.env.TANDEM_POLICY_PACK !== '1') {
    return null
  }

  const candidates = [
    resolve(process.cwd(), 'design-system'),
    resolve(process.cwd(), '..', 'design-system')
  ]

  for (const dir of candidates) {
    if (existsSync(dir)) return dir
  }

  return null
}

function readTextFile(dir: string, name: string): string | null {
  const path = join(dir, name)
  if (!existsSync(path)) return null
  return readFileSync(path, 'utf8').trim() || null
}

function readJsonFile(dir: string, name: string): Record<string, unknown> | null {
  const raw = readTextFile(dir, name)
  if (!raw) return null
  try {
    return JSON.parse(raw) as Record<string, unknown>
  } catch {
    return null
  }
}

/**
 * Load an explicitly configured design policy pack from disk.
 *
 * Policy content is rebuilt on every call when `reload` is true; otherwise a
 * process-level cache is used until the server restarts.
 */
export function loadDesignPolicyPack(reload = false): DesignPolicyPack {
  if (cachedPack && !reload) return cachedPack

  const dir = resolvePackDir()
  if (!dir) {
    cachedPack = {
      brand: null,
      tokens: null,
      components: null,
      nuxtUiMap: null,
      examples: null,
      loadedFrom: null
    }
    return cachedPack
  }

  cachedPack = {
    brand: readTextFile(dir, 'brand.md'),
    tokens: readJsonFile(dir, 'tokens.json'),
    components: readJsonFile(dir, 'components.json'),
    nuxtUiMap: readJsonFile(dir, 'nuxt-ui-map.json'),
    examples: readTextFile(dir, 'examples.md'),
    loadedFrom: dir
  }

  return cachedPack
}

/**
 * Render policy pack sections for injection into managed agent context.
 */
export function formatPolicyPackForContext(pack: DesignPolicyPack): string {
  const sections: string[] = []

  if (pack.brand) {
    sections.push('## Brand rules\n', pack.brand)
  }

  if (pack.tokens) {
    sections.push('## Design tokens\n', '```json\n', JSON.stringify(pack.tokens, null, 2), '\n```')
  }

  if (pack.components) {
    sections.push('## Approved components\n', '```json\n', JSON.stringify(pack.components, null, 2), '\n```')
  }

  if (pack.nuxtUiMap) {
    sections.push('## Nuxt UI map\n', '```json\n', JSON.stringify(pack.nuxtUiMap, null, 2), '\n```')
  }

  if (pack.examples) {
    sections.push('## Examples\n', pack.examples)
  }

  if (!sections.length) return ''

  return [
    '## Design policy pack',
    'Follow these company-specific rules when suggesting or executing design changes.',
    sections.join('\n')
  ].join('\n\n')
}

export function clearDesignPolicyPackCache() {
  cachedPack = null
}
