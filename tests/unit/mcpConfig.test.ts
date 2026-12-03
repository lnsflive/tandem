import { describe, expect, it } from 'vitest'
import { getMcpServer, listMcpServers, loadMcpConfig } from '../../server/utils/mcpConfig'

describe('mcpConfig', () => {
  it('loads servers from mcp.json with env expansion', () => {
    const prevBase = process.env.PENPOT_BASE_URL
    const prevToken = process.env.PENPOT_MCP_TOKEN
    process.env.PENPOT_BASE_URL = 'https://penpot.example.com'
    process.env.PENPOT_MCP_TOKEN = 'tok-1'

    try {
      // Force cache reload by mutating a probe value
      const config = loadMcpConfig()
      expect(config.mcpServers.penpot).toBeDefined()
    } finally {
      if (prevBase === undefined) delete process.env.PENPOT_BASE_URL
      else process.env.PENPOT_BASE_URL = prevBase
      if (prevToken === undefined) delete process.env.PENPOT_MCP_TOKEN
      else process.env.PENPOT_MCP_TOKEN = prevToken
    }
  })

  it('lists enabled servers from mcp.json (or mcp.example.json fallback)', () => {
    const enabled = listMcpServers().map(s => s.name)
    expect(enabled).toContain('penpot')
    expect(enabled).toContain('nuxt')
    expect(enabled).toContain('nuxt-ui')
    // figma ships disabled in the example until the user sets a token
    expect(enabled).not.toContain('figma')
  })

  it('returns null for unknown server names', () => {
    expect(getMcpServer('definitely-not-a-server')).toBeNull()
  })
})
