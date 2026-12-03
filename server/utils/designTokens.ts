import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadMcpConfig } from './mcpConfig'

export interface TandemDesignTokens {
  brand?: { name?: string, primary?: string }
  colors?: Record<string, Record<string, string> | string>
  fonts?: Record<string, string>
  radius?: Record<string, string>
  spacing?: Record<string, string>
  ui?: { primary?: string, neutral?: string }
}

let cached: TandemDesignTokens | null = null
let cachedAt = 0
const CACHE_TTL_MS = process.env.NODE_ENV === 'production' ? Infinity : 1000

function tokensCandidates(): string[] {
  const config = loadMcpConfig()
  const rel = config.tokens?.path ?? 'tandem.tokens.json'
  const root = process.cwd()
  return [
    resolve(root, rel),
    resolve(root, 'tandem.tokens.example.json')
  ]
}

export function loadDesignTokens(): TandemDesignTokens {
  const now = Date.now()
  if (cached && now - cachedAt < CACHE_TTL_MS) return cached

  const path = tokensCandidates().find(p => existsSync(p))
  if (!path) {
    cached = {}
    cachedAt = now
    return cached
  }

  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
    delete raw.$schema
    delete raw._comment
    cached = raw as TandemDesignTokens
    cachedAt = now
    return cached
  } catch (err) {
    console.warn(`[tandem] failed to parse ${path}:`, err instanceof Error ? err.message : err)
    cached = {}
    cachedAt = now
    return cached
  }
}

/** Names of available token presets (filenames in tandem.tokens.presets/). */
export function listTokenPresets(): string[] {
  const dir = resolve(process.cwd(), 'tandem.tokens.presets')
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter(name => name.endsWith('.json'))
    .map(name => name.replace(/\.json$/, ''))
    .sort()
}

/** Plain markdown summary of tokens for the LLM system prompt. */
export function summarizeTokensForPrompt(): string {
  const tokens = loadDesignTokens()
  if (!Object.keys(tokens).length) return ''

  const lines: string[] = ['## Design tokens']
  if (tokens.brand?.name) lines.push(`- Brand: ${tokens.brand.name}${tokens.brand.primary ? ` (primary ${tokens.brand.primary})` : ''}`)
  if (tokens.ui?.primary) lines.push(`- Nuxt UI primary: ${tokens.ui.primary}`)
  if (tokens.ui?.neutral) lines.push(`- Nuxt UI neutral: ${tokens.ui.neutral}`)

  if (tokens.colors) {
    const names = Object.keys(tokens.colors)
    if (names.length) lines.push(`- Color scales: ${names.join(', ')}`)
  }
  if (tokens.fonts) {
    const fonts = Object.entries(tokens.fonts).map(([k, v]) => `${k}=${v}`).join('; ')
    if (fonts) lines.push(`- Fonts: ${fonts}`)
  }
  if (tokens.spacing) {
    const sp = Object.entries(tokens.spacing).map(([k, v]) => `${k}=${v}`).join(', ')
    if (sp) lines.push(`- Spacing: ${sp}`)
  }
  if (tokens.radius) {
    const ra = Object.entries(tokens.radius).map(([k, v]) => `${k}=${v}`).join(', ')
    if (ra) lines.push(`- Radius: ${ra}`)
  }
  lines.push('Bind these tokens when generating Tailwind classes or Penpot fills. Edit `tandem.tokens.json` to change them.')
  return lines.join('\n')
}
