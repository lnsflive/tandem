import { nodeFetch } from '../designTool/transport'

const MCP_ACCEPT = 'application/json, text/event-stream'
const MCP_PROTOCOL = '2025-03-26'

export interface McpSession {
  endpoint: string
  sessionId: string
}

interface JsonRpcResponse {
  jsonrpc?: string
  id?: number | string
  result?: unknown
  error?: { code?: number, message?: string, data?: unknown }
}

/**
 * Parse a Streamable HTTP response body. Penpot and Figma may return either
 * a single JSON object or an SSE stream of `data:` lines.
 */
export function parseMcpBody(text: string): JsonRpcResponse | null {
  const trimmed = text.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed) as JsonRpcResponse
    } catch {
      return null
    }
  }

  const dataLines = trimmed
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.startsWith('data:'))
    .map(line => line.slice(5).trim())
    .filter(Boolean)

  for (let i = dataLines.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(dataLines[i]!) as JsonRpcResponse
      if (parsed.result !== undefined || parsed.error !== undefined) {
        return parsed
      }
    } catch {
      // try earlier event
    }
  }

  return null
}

function sessionHeaderName(headers: Record<string, string>): string | null {
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === 'mcp-session-id' && v) return v
  }
  return null
}

async function mcpPost(
  endpoint: string,
  body: Record<string, unknown>,
  sessionId?: string,
  extraHeaders?: Record<string, string>
): Promise<{ status: number, headers: Record<string, string>, body: string }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': MCP_ACCEPT,
    ...extraHeaders
  }
  if (sessionId) {
    headers['mcp-session-id'] = sessionId
  }

  const res = await nodeFetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, body: text }
}

/**
 * Open a Streamable HTTP MCP session (initialize → initialized).
 */
export async function openMcpSession(
  endpoint: string,
  extraHeaders?: Record<string, string>
): Promise<McpSession> {
  const init = await mcpPost(endpoint, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: MCP_PROTOCOL,
      capabilities: {},
      clientInfo: { name: 'tandem', version: '0.1.0' }
    }
  }, undefined, extraHeaders)

  if (init.status < 200 || init.status >= 300) {
    throw createError({
      statusCode: 502,
      message: `MCP initialize failed (${init.status})`,
      data: init.body
    })
  }

  const sessionId = sessionHeaderName(init.headers)
  if (!sessionId) {
    throw createError({
      statusCode: 502,
      message: 'MCP initialize succeeded but no mcp-session-id header was returned'
    })
  }

  await mcpPost(endpoint, {
    jsonrpc: '2.0',
    method: 'notifications/initialized'
  }, sessionId, extraHeaders)

  return { endpoint, sessionId }
}

export async function listMcpTools(session: McpSession, extraHeaders?: Record<string, string>) {
  const res = await mcpPost(session.endpoint, {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/list',
    params: {}
  }, session.sessionId, extraHeaders)

  const parsed = parseMcpBody(res.body)
  if (parsed?.error) {
    throw createError({
      statusCode: 502,
      message: parsed.error.message ?? 'MCP tools/list failed',
      data: parsed.error
    })
  }
  const tools = (parsed?.result as { tools?: Array<{ name: string, description?: string, inputSchema?: unknown }> } | undefined)?.tools
  return tools ?? []
}

export async function callMcpTool(
  session: McpSession,
  name: string,
  args: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Promise<unknown> {
  const res = await mcpPost(session.endpoint, {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'tools/call',
    params: { name, arguments: args }
  }, session.sessionId, extraHeaders)

  if (res.status < 200 || res.status >= 300) {
    throw createError({
      statusCode: 502,
      message: `MCP tool ${name} failed (${res.status})`,
      data: res.body
    })
  }

  const parsed = parseMcpBody(res.body)
  if (parsed?.error) {
    throw createError({
      statusCode: 502,
      message: parsed.error.message ?? `MCP tool ${name} returned an error`,
      data: parsed.error
    })
  }

  const result = parsed?.result as {
    content?: Array<{ type: string, text?: string }>
    structuredContent?: unknown
    isError?: boolean
  } | undefined

  if (result?.structuredContent !== undefined) {
    return result.structuredContent
  }

  if (result?.content?.length) {
    const textParts = result.content
      .filter(part => part.type === 'text' && part.text)
      .map(part => part.text!)
    if (textParts.length === 1) {
      const single = textParts[0]!
      try {
        return JSON.parse(single)
      } catch {
        return single
      }
    }
    return textParts.join('\n')
  }

  return result ?? null
}
