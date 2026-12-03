import { tool, type ToolSet } from 'ai'
import { z } from 'zod'
import type { DesignToolCredentials } from '../designTool/types'
import type { TandemChatContext } from '../systemPrompt'
import { getMcpServer } from '../mcpConfig'
import { callMcpTool, listMcpTools, openMcpSession } from './transport'

export interface McpHarnessConfig {
  adapterId: string
  endpoint: string
  extraHeaders?: Record<string, string>
  /** Tool names exposed to the LLM. When omitted, all tools from the server are used. */
  allowTools?: string[]
}

const PENPOT_TOOLS = [
  'high_level_overview',
  'penpot_api_info',
  'execute_code',
  'export_shape'
] as const

const FIGMA_TOOLS = [
  'get_design_context',
  'get_metadata',
  'use_figma',
  'generate_figma_design'
] as const

export function resolveMcpEndpoint(
  adapterId: string,
  credentials: DesignToolCredentials
): string | null {
  const base = credentials.baseUrl.replace(/\/$/, '')

  // mcp.json overrides take precedence (already env-expanded).
  const fromConfig = lookupMcpConfigUrl(adapterId)
  if (fromConfig) return fromConfig

  if (adapterId === 'penpot') {
    const mcpToken = credentials.mcpToken ?? credentials.accessToken
    if (!mcpToken) return null
    const path = process.env.PENPOT_MCP_PATH ?? '/mcp/stream'
    const url = new URL(`${base}${path}`)
    url.searchParams.set('userToken', mcpToken)
    return url.toString()
  }

  if (adapterId === 'figma') {
    const token = credentials.figmaMcpToken ?? credentials.mcpToken
    if (!token) return null
    return process.env.FIGMA_MCP_URL ?? 'https://mcp.figma.com/mcp'
  }

  return null
}

function lookupMcpConfigUrl(adapterId: string): string | null {
  const entry = getMcpServer(adapterId)
  if (!entry?.url) return null
  if (entry.url.includes('${')) return null // unresolved env placeholder
  return entry.url
}

export function resolveMcpHeaders(
  adapterId: string,
  credentials: DesignToolCredentials
): Record<string, string> | undefined {
  if (adapterId !== 'figma') return undefined
  const token = credentials.figmaMcpToken ?? credentials.mcpToken
  if (!token) return undefined
  return { Authorization: `Bearer ${token}` }
}

function allowedToolNames(adapterId: string, discovered: string[]): string[] {
  const catalog = adapterId === 'figma' ? FIGMA_TOOLS : PENPOT_TOOLS
  const allowed = new Set<string>(catalog)
  return discovered.filter(name => allowed.has(name))
}

function jsonSchemaToZod(schema: Record<string, unknown> | undefined): z.ZodTypeAny {
  if (!schema || typeof schema !== 'object') {
    return z.object({}).passthrough()
  }

  const props = schema.properties as Record<string, Record<string, unknown>> | undefined
  const required = new Set((schema.required as string[] | undefined) ?? [])

  if (!props || !Object.keys(props).length) {
    return z.object({}).passthrough()
  }

  const shape: Record<string, z.ZodTypeAny> = {}
  for (const [key, prop] of Object.entries(props)) {
    let field: z.ZodTypeAny
    switch (prop.type) {
      case 'number':
      case 'integer':
        field = z.number()
        break
      case 'boolean':
        field = z.boolean()
        break
      case 'object':
        field = z.record(z.string(), z.unknown())
        break
      default:
        field = z.string()
    }
    if (!required.has(key)) {
      field = field.optional()
    }
    shape[key] = field
  }
  return z.object(shape)
}

/**
 * Build AI SDK tools that proxy to the active design tool's MCP server.
 * Returns null when MCP is not configured (advice-only chat still works).
 */
export async function buildDesignToolMcpTools(opts: {
  adapterId: string
  credentials: DesignToolCredentials
  context?: TandemChatContext
}): Promise<ToolSet | null> {
  const endpoint = resolveMcpEndpoint(opts.adapterId, opts.credentials)
  if (!endpoint) return null

  const extraHeaders = resolveMcpHeaders(opts.adapterId, opts.credentials)
  const session = await openMcpSession(endpoint, extraHeaders)
  const discovered = await listMcpTools(session, extraHeaders)
  const names = allowedToolNames(opts.adapterId, discovered.map(t => t.name))

  if (!names.length) {
    throw createError({
      statusCode: 502,
      message: `MCP server at ${endpoint} returned no usable tools for adapter "${opts.adapterId}"`
    })
  }

  const toolDefs = discovered.filter(t => names.includes(t.name))
  const tools: ToolSet = {}

  for (const def of toolDefs) {
    const inputSchema = jsonSchemaToZod(def.inputSchema as Record<string, unknown> | undefined)
    tools[def.name] = tool({
      description: def.description ?? def.name,
      inputSchema,
      execute: async (input) => {
        const args = { ...(input as Record<string, unknown>) }

        // Penpot execute_code runs in the user's open browser tab — nudge context in.
        if (opts.adapterId === 'penpot' && def.name === 'execute_code' && opts.context?.fileId) {
          const preamble = [
            `// Tandem workspace: file ${opts.context.fileName ?? opts.context.fileId}`,
            opts.context.pageId
              ? `// page ${opts.context.pageName ?? opts.context.pageId}`
              : '// page: (none tracked)',
            '// The user must have this file open in Penpot with the MCP plugin connected.',
            ''
          ].join('\n')
          if (typeof args.code === 'string' && !args.code.includes('Tandem workspace')) {
            args.code = `${preamble}${args.code}`
          }
        }

        if (opts.adapterId === 'figma' && def.name === 'use_figma' && !args.fileKey && opts.context?.fileId) {
          args.fileKey = opts.context.fileId
        }

        return callMcpTool(session, def.name, args, extraHeaders)
      }
    })
  }

  return tools
}
