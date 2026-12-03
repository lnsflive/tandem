import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

export interface McpServerEntry {
  type?: 'http' | 'stdio'
  url?: string
  command?: string
  args?: string[]
  tools?: string[]
  description?: string
  disabled?: boolean
  disabledReason?: string
}

export interface McpJsonFile {
  mcpServers: Record<string, McpServerEntry>
  tokens?: { path?: string }
}

let cached: McpJsonFile | null = null
let cachedAt = 0
const CACHE_TTL_MS = process.env.NODE_ENV === 'production' ? Infinity : 1000

function normalizeEntry(raw: Record<string, unknown>): McpServerEntry {
  const entry: McpServerEntry = {
    type: raw.type as McpServerEntry['type'],
    url: typeof raw.url === 'string' ? raw.url : undefined,
    command: typeof raw.command === 'string' ? raw.command : undefined,
    args: Array.isArray(raw.args) ? raw.args.map(String) : undefined,
    tools: Array.isArray(raw.tools) ? raw.tools.map(String) : undefined,
    description: typeof raw._description === 'string'
      ? raw._description
      : typeof raw.description === 'string' ? raw.description : undefined,
    disabled: raw._disabled === true || raw.disabled === true,
    disabledReason: typeof raw._disabledReason === 'string'
      ? raw._disabledReason
      : typeof raw.disabledReason === 'string' ? raw.disabledReason : undefined
  }
  return entry
}

function expandEnv(value: string): string {
  return value.replace(/\$\{([A-Z0-9_]+)\}/g, (match, name) => {
    return process.env[name] ?? match
  })
}

function expandEntryEnv(entry: McpServerEntry): McpServerEntry {
  return {
    ...entry,
    url: entry.url ? expandEnv(entry.url) : undefined,
    args: entry.args?.map(expandEnv)
  }
}

/**
 * Read mcp.json from project root (cached).
 * Falls back to mcp.example.json when no local file exists, so a fresh clone
 * works without requiring a copy step. Returns empty servers if both are missing.
 */
export function loadMcpConfig(): McpJsonFile {
  const now = Date.now()
  if (cached && now - cachedAt < CACHE_TTL_MS) return cached

  const root = process.cwd()
  const localPath = resolve(root, 'mcp.json')
  const examplePath = resolve(root, 'mcp.example.json')
  const path = existsSync(localPath) ? localPath : existsSync(examplePath) ? examplePath : null

  if (!path) {
    cached = { mcpServers: {} }
    cachedAt = now
    return cached
  }

  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
    const servers = (raw.mcpServers ?? {}) as Record<string, Record<string, unknown>>
    const mcpServers: Record<string, McpServerEntry> = {}
    for (const [name, value] of Object.entries(servers)) {
      mcpServers[name] = expandEntryEnv(normalizeEntry(value))
    }
    cached = {
      mcpServers,
      tokens: raw.tokens as McpJsonFile['tokens']
    }
    cachedAt = now
    return cached
  } catch (err) {
    console.warn(`[tandem] failed to parse ${path}:`, err instanceof Error ? err.message : err)
    cached = { mcpServers: {} }
    cachedAt = now
    return cached
  }
}

/** Get a single server entry, with env vars expanded and disabled servers filtered out. */
export function getMcpServer(name: string): McpServerEntry | null {
  const entry = loadMcpConfig().mcpServers[name]
  if (!entry || entry.disabled) return null
  return entry
}

/** List enabled servers for UI/diagnostics. */
export function listMcpServers(): Array<{ name: string } & McpServerEntry> {
  const config = loadMcpConfig()
  return Object.entries(config.mcpServers)
    .filter(([, entry]) => !entry.disabled)
    .map(([name, entry]) => ({ name, ...entry }))
}
