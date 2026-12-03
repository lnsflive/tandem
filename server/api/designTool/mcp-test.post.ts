import { getActiveAdapter } from '../../utils/designTool/adapter'
import { readCredentialsOptional } from '../../utils/designTool/credentials'
import { buildDesignToolMcpTools, resolveMcpEndpoint } from '../../utils/mcp/harness'
import { callMcpTool, listMcpTools, openMcpSession } from '../../utils/mcp/transport'

export interface McpTestResponse {
  ok: boolean
  endpoint: string | null
  tools: string[]
  pluginConnected: boolean
  message: string
  probe?: unknown
}

export default defineEventHandler(async (event): Promise<McpTestResponse> => {
  const adapter = await getActiveAdapter()
  const credentials = readCredentialsOptional(event)
  const endpoint = resolveMcpEndpoint(adapter.id, credentials)

  if (!endpoint) {
    throw createError({
      statusCode: 400,
      message: adapter.id === 'penpot'
        ? 'Penpot MCP token required (paste your MCP key or access token in Settings)'
        : 'Figma MCP token required'
    })
  }

  const extraHeaders = adapter.id === 'figma'
    ? { Authorization: `Bearer ${credentials.figmaMcpToken ?? credentials.mcpToken}` }
    : undefined

  const session = await openMcpSession(endpoint, extraHeaders)
  const tools = await listMcpTools(session, extraHeaders)
  const names = tools.map((t: { name: string }) => t.name)

  let pluginConnected = false
  let probe: unknown
  let message = `MCP reachable — ${names.length} tool(s): ${names.join(', ')}`

  if (adapter.id === 'penpot' && names.includes('execute_code')) {
    probe = await callMcpTool(session, 'execute_code', {
      code: 'return { page: penpot.currentPage?.name ?? null, file: penpot.currentFile?.name ?? null };'
    }, extraHeaders)

    const probeText = typeof probe === 'string' ? probe : ''
    const pluginError = probeText.includes('No plugin instance connected')
      || probeText.includes('Tool execution failed')

    if (pluginError) {
      message = 'MCP server reachable, but the Penpot MCP plugin is not connected in the active canvas tab. Sign in to Penpot in Tandem\'s right panel if you see a login screen, confirm the MCP token in Settings matches Penpot → Integrations → MCP Server, then use File → MCP Server → Connect. Close other Penpot tabs — only one browser tab can own MCP.'
    } else {
      pluginConnected = true
      message = 'MCP connected and Penpot plugin is active in your browser.'
    }
  } else if (adapter.id === 'figma') {
    pluginConnected = names.length > 0
    message = pluginConnected
      ? 'Figma MCP reachable.'
      : 'Figma MCP responded but returned no tools.'
  }

  // Sanity-check tool wiring used by chat.
  await buildDesignToolMcpTools({
    adapterId: adapter.id,
    credentials,
    context: { fileId: null, pageId: null, adapterId: adapter.id }
  }).catch(() => {
    // Non-fatal for the probe endpoint.
  })

  return {
    ok: pluginConnected,
    endpoint,
    tools: names,
    pluginConnected,
    message,
    probe
  }
})
