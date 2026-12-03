import { describe, expect, it } from 'vitest'
import { parseMcpBody } from '../../server/utils/mcp/transport'
import { resolveMcpEndpoint } from '../../server/utils/mcp/harness'

describe('parseMcpBody', () => {
  it('parses a plain JSON-RPC response', () => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: true } })
    expect(parseMcpBody(body)?.result).toEqual({ ok: true })
  })

  it('parses the last SSE data event', () => {
    const body = [
      'event: message',
      'data: {"jsonrpc":"2.0","id":1,"result":{"tools":[]}}',
      '',
      'event: message',
      'data: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"done"}]}}'
    ].join('\n')

    const parsed = parseMcpBody(body)
    expect(parsed?.result).toEqual({
      content: [{ type: 'text', text: 'done' }]
    })
  })
})

describe('resolveMcpEndpoint', () => {
  it('builds a Penpot MCP stream URL with user token', () => {
    const url = resolveMcpEndpoint('penpot', {
      baseUrl: 'https://penpot.example.com',
      mcpToken: 'secret-key'
    })
    expect(url).toBe(
      'https://penpot.example.com/mcp/stream?userToken=secret-key'
    )
  })

  it('returns null when Penpot MCP token is missing', () => {
    expect(resolveMcpEndpoint('penpot', { baseUrl: 'https://penpot.example.com' })).toBeNull()
  })

  it('defaults Figma MCP to the hosted endpoint', () => {
    expect(resolveMcpEndpoint('figma', {
      baseUrl: 'https://www.figma.com',
      figmaMcpToken: 'oauth-token'
    })).toBe('https://mcp.figma.com/mcp')
  })
})
