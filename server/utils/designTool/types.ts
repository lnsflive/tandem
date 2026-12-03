/**
 * Adapter-neutral types exposed to the rest of the app. Adapters
 * (Penpot today, others later) translate their tool-specific shapes
 * into these so the chat / UI / proxy layer never branches on which
 * design tool is in use.
 */

export interface DesignToolProfile {
  id: string
  email: string
  fullname: string
  /** May be empty for tools that don't model teams; use null. */
  defaultTeamId: string | null
  defaultProjectId: string | null
}

export interface DesignToolPage {
  id: string
  name: string
  index: number
}

export interface DesignToolFileSummary {
  id: string
  /** Team that owns the project (some tools collapse this; null if N/A). */
  teamId: string | null
  projectId: string
  name: string
  isShared: boolean
  createdAt: number
  modifiedAt: number
  pages: DesignToolPage[]
}

/**
 * Per-user credentials forwarded by the browser via the
 * `x-tandem-session` header (base64-encoded JSON). The shape is
 * intentionally generic — adapters pull whatever fields they need.
 */
export interface DesignToolCredentials {
  baseUrl: string
  /** REST access token (Penpot personal access token, Figma personal access token). */
  accessToken?: string
  /** Penpot MCP key (Integrations → MCP Server). */
  mcpToken?: string
  /** Figma MCP OAuth access token (paste from your MCP client after authenticating). */
  figmaMcpToken?: string
}
