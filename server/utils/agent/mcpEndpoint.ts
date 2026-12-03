export type DesignMcpAdapterId = 'penpot' | 'figma'

export interface DesignMcpEndpoint {
  adapterId: DesignMcpAdapterId
  url: string
  transport: 'streamable-http' | 'sse'
}

/**
 * Resolve the MCP endpoint Tandem should call for a design adapter.
 *
 * Penpot's official MCP server defaults to:
 * - Streamable HTTP: http://localhost:4401/mcp
 * - Legacy SSE:      http://localhost:4401/sse
 *
 * Tandem intentionally keeps this resolver small because the important part is
 * not the endpoint itself, but the policy layer that sits before tool execution.
 */
export function resolveDesignMcpEndpoint(adapterId: DesignMcpAdapterId): DesignMcpEndpoint {
  if (adapterId === 'penpot') {
    return {
      adapterId,
      url: process.env.PENPOT_MCP_URL
        ?? buildPenpotMcpUrl(process.env.PENPOT_MCP_TRANSPORT === 'sse' ? '/sse' : '/mcp'),
      transport: process.env.PENPOT_MCP_TRANSPORT === 'sse' ? 'sse' : 'streamable-http'
    }
  }

  return {
    adapterId,
    url: process.env.FIGMA_MCP_URL ?? 'https://mcp.figma.com/mcp',
    transport: 'streamable-http'
  }
}

function buildPenpotMcpUrl(path: '/mcp' | '/sse') {
  const host = process.env.PENPOT_MCP_HOST ?? 'localhost'
  const port = process.env.PENPOT_MCP_PORT ?? '4401'
  const protocol = process.env.PENPOT_MCP_PROTOCOL ?? 'http'

  return `${protocol}://${host}:${port}${path}`
}
