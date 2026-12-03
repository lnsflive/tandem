import { listTokenPresets, loadDesignTokens } from '../utils/designTokens'
import { listMcpServers } from '../utils/mcpConfig'

/**
 * Expose Tandem design tokens, available presets, and configured MCP servers.
 * Read by the chat composer and Settings to surface the live theme.
 */
export default defineEventHandler(() => {
  return {
    tokens: loadDesignTokens(),
    presets: listTokenPresets(),
    mcpServers: listMcpServers().map(s => ({
      name: s.name,
      type: s.type ?? 'http',
      hasUrl: Boolean(s.url),
      tools: s.tools ?? [],
      description: s.description
    }))
  }
})
