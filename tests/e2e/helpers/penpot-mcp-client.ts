import http from 'node:http'
import https from 'node:https'
import { parseMcpBody } from '../../../server/utils/mcp/transport'

const MCP_ACCEPT = 'application/json, text/event-stream'
const MCP_PROTOCOL = '2025-03-26'

interface McpSession {
  endpoint: string
  sessionId: string
}

function nodeFetch(url: string, init: { method?: string, headers?: Record<string, string>, body?: string }) {
  const u = new URL(url)
  const lib = u.protocol === 'https:' ? https : http

  return new Promise<{ status: number, headers: Record<string, string>, body: string }>((resolve, reject) => {
    const req = lib.request(
      {
        method: init.method ?? 'GET',
        hostname: u.hostname,
        port: u.port || (u.protocol === 'https:' ? 443 : 80),
        path: `${u.pathname}${u.search}`,
        headers: init.headers
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          const headers: Record<string, string> = {}
          for (const [key, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) headers[key] = value.join(', ')
            else if (value != null) headers[key] = String(value)
          }
          resolve({
            status: res.statusCode ?? 0,
            headers,
            body: Buffer.concat(chunks).toString('utf8')
          })
        })
        res.on('error', reject)
      }
    )
    req.on('error', reject)
    if (init.body) req.write(init.body)
    req.end()
  })
}

function sessionHeaderName(headers: Record<string, string>): string | null {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === 'mcp-session-id' && value) return value
  }
  return null
}

async function mcpPost(
  endpoint: string,
  body: Record<string, unknown>,
  sessionId?: string
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': MCP_ACCEPT
  }
  if (sessionId) headers['mcp-session-id'] = sessionId

  const res = await nodeFetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  })
  return res
}

async function openSession(endpoint: string): Promise<McpSession> {
  const init = await mcpPost(endpoint, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: MCP_PROTOCOL,
      capabilities: {},
      clientInfo: { name: 'tandem-e2e', version: '0.1.0' }
    }
  })

  if (init.status < 200 || init.status >= 300) {
    throw new Error(`MCP initialize failed (${init.status}): ${init.body}`)
  }

  const sessionId = sessionHeaderName(init.headers)
  if (!sessionId) {
    throw new Error('MCP initialize succeeded but no mcp-session-id header was returned')
  }

  await mcpPost(endpoint, {
    jsonrpc: '2.0',
    method: 'notifications/initialized'
  }, sessionId)

  return { endpoint, sessionId }
}

export function penpotMcpEndpoint(baseUrl: string, mcpToken: string): string {
  const path = process.env.PENPOT_MCP_PATH ?? '/mcp/stream'
  const url = new URL(`${baseUrl.replace(/\/$/, '')}${path}`)
  url.searchParams.set('userToken', mcpToken)
  return url.toString()
}

export async function penpotExecuteCode(
  baseUrl: string,
  mcpToken: string,
  code: string
): Promise<unknown> {
  const endpoint = penpotMcpEndpoint(baseUrl, mcpToken)
  const session = await openSession(endpoint)
  const res = await mcpPost(session.endpoint, {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'tools/call',
    params: { name: 'execute_code', arguments: { code } }
  }, session.sessionId)

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`execute_code failed (${res.status}): ${res.body}`)
  }

  const parsed = parseMcpBody(res.body)
  if (parsed?.error) {
    throw new Error(parsed.error.message ?? 'execute_code MCP error')
  }

  const result = parsed?.result as {
    content?: Array<{ type: string, text?: string }>
    structuredContent?: unknown
  } | undefined

  if (result?.structuredContent !== undefined) return result.structuredContent

  const text = result?.content
    ?.filter(part => part.type === 'text' && part.text)
    .map(part => part.text!)
    .join('\n')

  if (text) {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }

  return result ?? null
}

export const SETUP_SELECTION_RECT_CODE = `
const page = penpot.currentPage;
if (!page) throw new Error('No current Penpot page');

let shape = penpot.selection[0];
if (!shape) {
  shape = penpot.createRectangle();
  shape.resize(160, 80);
  shape.x = 320;
  shape.y = 240;
  penpot.selection = [shape];
}

return {
  id: shape.id,
  width: shape.width,
  height: shape.height,
  name: shape.name
};
`.trim()

export const READ_SELECTION_BOUNDS_CODE = `
const shape = penpot.selection[0];
if (!shape) return { error: 'nothing selected' };
const w = shape.width;
const h = shape.height;
return {
  id: shape.id,
  width: w,
  height: h,
  isSquare: Math.abs(w - h) < 2
};
`.trim()
