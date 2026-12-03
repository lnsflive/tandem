import { describe, expect, it } from 'vitest'
import { penpotMcpPluginManifestUrl, resolvePenpotEmbedBase } from '../../app/utils/penpotEmbed'

describe('penpotEmbed', () => {
  it('uses same-origin proxy path when configured', () => {
    expect(resolvePenpotEmbedBase({
      designToolBaseUrl: 'https://penpot.example.com',
      proxyPath: '/penpot',
      origin: 'http://localhost:3000'
    })).toBe('http://localhost:3000/penpot')
  })

  it('falls back to remote base when proxy disabled', () => {
    expect(resolvePenpotEmbedBase({
      designToolBaseUrl: 'https://penpot.example.com',
      proxyPath: '',
      origin: 'http://localhost:3000'
    })).toBe('https://penpot.example.com')
  })

  it('builds hosted MCP plugin manifest URL', () => {
    expect(penpotMcpPluginManifestUrl('https://penpot.example.com/'))
      .toBe('https://penpot.example.com/plugins/mcp/manifest.json')
  })
})
