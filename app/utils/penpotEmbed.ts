/**
 * Resolve the base URL used to embed Penpot in Tandem's iframe.
 *
 * When TANDEM_PENPOT_PROXY=1, Penpot is served under /penpot on the Tandem
 * origin so the canvas shares cookies/session with Tandem and hash polling works.
 * MCP plugin connection still happens inside Penpot (File → MCP Server → Connect)
 * but you no longer need a separate browser tab on another origin.
 */
export function resolvePenpotEmbedBase(opts: {
  designToolBaseUrl: string
  proxyPath?: string | null
  origin?: string | null
}): string {
  const proxyPath = opts.proxyPath?.replace(/\/$/, '')
  if (proxyPath) {
    const origin = opts.origin?.replace(/\/$/, '') ?? ''
    return `${origin}${proxyPath.startsWith('/') ? proxyPath : `/${proxyPath}`}`
  }
  return opts.designToolBaseUrl.replace(/\/$/, '')
}

/** Hosted Penpot MCP plugin manifest (Plugins → Load from URL). */
export function penpotMcpPluginManifestUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, '')}/plugins/mcp/manifest.json`
}
