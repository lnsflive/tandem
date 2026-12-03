import { expect, type APIRequestContext } from '@playwright/test'
import { sessionHeader } from './live'

export interface CanvasOpResult<T = unknown> {
  ok: boolean
  op: string
  pluginConnected: boolean
  result: T
  log?: string
  error?: string
}

export async function callCanvasOp<T = unknown>(
  api: APIRequestContext,
  op: string,
  params: Record<string, unknown> = {}
): Promise<CanvasOpResult<T>> {
  const res = await api.post(`/api/designTool/canvas-ops/${op}`, {
    headers: {
      'Content-Type': 'application/json',
      'x-tandem-session': sessionHeader()
    },
    data: params
  })

  expect(res.ok(), `canvas-op ${op} HTTP ${res.status()}`).toBe(true)
  return res.json() as Promise<CanvasOpResult<T>>
}

/** Poll /api/designTool/mcp-test until the Penpot plugin is connected. */
export async function waitForPenpotPlugin(
  api: APIRequestContext,
  timeoutMs = 180_000
) {
  const header = sessionHeader()
  const deadline = Date.now() + timeoutMs
  let lastMessage = '(no response yet)'

  while (Date.now() < deadline) {
    try {
      const res = await api.post('/api/designTool/mcp-test', {
        headers: { 'x-tandem-session': header }
      })
      const body = (await res.json()) as {
        ok: boolean
        pluginConnected: boolean
        message: string
        tools: string[]
      }
      if (body.pluginConnected) return body
      lastMessage = body.message ?? lastMessage
    } catch (err) {
      lastMessage = err instanceof Error ? err.message : String(err)
    }

    await new Promise(resolve => setTimeout(resolve, 2_500))
  }

  throw new Error(
    `Penpot MCP plugin did not connect within ${timeoutMs / 1000}s.\n`
    + `Last status: ${lastMessage}\n`
    + 'In the Tandem Penpot iframe: File → MCP Server → Connect (close other Penpot tabs).'
  )
}
