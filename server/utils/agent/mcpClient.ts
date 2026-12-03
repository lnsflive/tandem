import type { H3Event } from 'h3'
import { resolveMcpEndpoint, resolveMcpHeaders } from '../mcp/harness'
import { callMcpTool, listMcpTools, openMcpSession, type McpSession } from '../mcp/transport'
import type { DesignToolCredentials } from '../designTool/types'
import type { TandemChatContext } from '../systemPrompt'
import {
  evaluateActionApproval,
  formatPendingApprovalMessage,
  type ApprovalContext
} from './approval'
import {
  mapTandemActionToAdapterTool,
  validateTandemActionArgs
} from './tandemActions'

export interface TandemMcpClientOptions {
  adapterId: string
  credentials: DesignToolCredentials
  context?: TandemChatContext
  approval?: ApprovalContext
}

export interface TandemActionExecutionResult {
  actionName: string
  adapterToolName: string
  output: unknown
  pendingApproval?: boolean
  error?: string
}

interface CachedMcpClient {
  session: McpSession
  extraHeaders?: Record<string, string>
  toolNames: Set<string>
}

const clientCache = new Map<string, CachedMcpClient>()

function cacheKey(opts: TandemMcpClientOptions): string {
  const token = opts.credentials.mcpToken
    ?? opts.credentials.figmaMcpToken
    ?? opts.credentials.accessToken
    ?? 'anon'
  return `${opts.adapterId}:${opts.credentials.baseUrl}:${token}`
}

/**
 * Open (or reuse) an MCP session for the active design adapter.
 */
export async function getTandemMcpClient(opts: TandemMcpClientOptions): Promise<CachedMcpClient | null> {
  const endpoint = resolveMcpEndpoint(opts.adapterId, opts.credentials)
  if (!endpoint) return null

  const key = cacheKey(opts)
  const existing = clientCache.get(key)
  if (existing) return existing

  const extraHeaders = resolveMcpHeaders(opts.adapterId, opts.credentials)
  const session = await openMcpSession(endpoint, extraHeaders)
  const discovered = await listMcpTools(session, extraHeaders)

  const client: CachedMcpClient = {
    session,
    extraHeaders,
    toolNames: new Set(discovered.map(tool => tool.name))
  }

  clientCache.set(key, client)
  return client
}

export function clearTandemMcpClientCache() {
  clientCache.clear()
}

/**
 * Validate a Tandem action, enforce approval policy, map to the adapter tool,
 * and execute through the MCP client.
 */
export async function executeTandemAction(
  actionName: string,
  args: Record<string, unknown>,
  opts: TandemMcpClientOptions
): Promise<TandemActionExecutionResult> {
  const validation = validateTandemActionArgs(actionName, args)
  if (!validation.ok) {
    return {
      actionName,
      adapterToolName: '',
      output: null,
      error: validation.error
    }
  }

  const approval = evaluateActionApproval(actionName, opts.approval)
  if (!approval.approved) {
    return {
      actionName,
      adapterToolName: '',
      output: formatPendingApprovalMessage(actionName, approval.reason ?? 'Approval required.'),
      pendingApproval: true
    }
  }

  const mapping = mapTandemActionToAdapterTool(actionName, opts.adapterId)
  if (!mapping) {
    return {
      actionName,
      adapterToolName: '',
      output: null,
      error: `No adapter mapping for action "${actionName}" on adapter "${opts.adapterId}".`
    }
  }

  const client = await getTandemMcpClient(opts)
  if (!client) {
    return {
      actionName,
      adapterToolName: mapping.toolName,
      output: null,
      error: 'MCP is not configured. Save an MCP token in Settings and connect the design-tool plugin.'
    }
  }

  if (!client.toolNames.has(mapping.toolName)) {
    return {
      actionName,
      adapterToolName: mapping.toolName,
      output: null,
      error: `Adapter tool "${mapping.toolName}" is not available on the MCP server.`
    }
  }

  const mcpArgs = buildAdapterArgs(actionName, mapping.toolName, validation.args, opts)

  try {
    const output = await callMcpTool(
      client.session,
      mapping.toolName,
      mcpArgs,
      client.extraHeaders
    )

    return {
      actionName,
      adapterToolName: mapping.toolName,
      output
    }
  } catch (err) {
    return {
      actionName,
      adapterToolName: mapping.toolName,
      output: null,
      error: err instanceof Error ? err.message : String(err)
    }
  }
}

function buildAdapterArgs(
  actionName: string,
  adapterToolName: string,
  args: Record<string, unknown>,
  opts: TandemMcpClientOptions
): Record<string, unknown> {
  const out = { ...args }

  if (opts.adapterId === 'penpot' && adapterToolName === 'execute_code') {
    if (typeof out.code === 'string') {
      out.code = prependPenpotWorkspaceComment(out.code, opts.context)
    } else if (actionName === 'design_execute_code' && typeof out.code !== 'string') {
      out.code = prependPenpotWorkspaceComment(String(out.javascript ?? out.script ?? ''), opts.context)
    }
  }

  if (opts.adapterId === 'figma' && adapterToolName === 'use_figma') {
    if (!out.fileKey && opts.context?.fileId) {
      out.fileKey = opts.context.fileId
    }
    if (!out.nodeId && opts.context?.pageId) {
      out.nodeId = opts.context.pageId
    }
  }

  if (opts.adapterId === 'figma' && adapterToolName === 'get_metadata') {
    if (!out.fileKey && opts.context?.fileId) {
      out.fileKey = opts.context.fileId
    }
  }

  if (opts.adapterId === 'figma' && adapterToolName === 'get_design_context') {
    if (!out.fileKey && opts.context?.fileId) {
      out.fileKey = opts.context.fileId
    }
    if (!out.nodeId && opts.context?.pageId) {
      out.nodeId = opts.context.pageId
    }
  }

  return out
}

function prependPenpotWorkspaceComment(code: string, context?: TandemChatContext): string {
  if (code.includes('Tandem workspace')) return code

  const preamble = [
    `// Tandem workspace: file ${context?.fileName ?? context?.fileId ?? '(unknown)'}`,
    context?.pageId
      ? `// page ${context?.pageName ?? context.pageId}`
      : '// page: (none tracked)',
    '// The user must have this file open in Penpot with the MCP plugin connected.',
    ''
  ].join('\n')

  return `${preamble}${code}`
}

/** Convenience wrapper for API routes that already have an H3 event. */
export async function executeTandemActionFromEvent(
  event: H3Event,
  actionName: string,
  args: Record<string, unknown>,
  opts: Omit<TandemMcpClientOptions, 'credentials'> & {
    credentials: DesignToolCredentials
  }
) {
  return executeTandemAction(actionName, args, opts)
}
