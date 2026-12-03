/**
 * Adapter-neutral types shared with the server. Mirror
 * server/utils/designTool/types.ts so the client and Nitro side
 * agree on shape without depending on each other's modules.
 */

export interface DesignToolWorkspaceDefaults {
  teamId: string | null
  projectId: string | null
  fileId: string | null
  pageId: string | null
}

export interface TandemHealthResponse {
  ok: boolean
  llm: {
    baseUrl: string | null
    model: string | null
    configured: boolean
  }
  designTool: {
    /** Adapter id, e.g. 'penpot'. Picked by the server config. */
    id: string | null
    /** User-facing label for headers / settings copy. */
    label: string | null
    /** Host the adapter targets. */
    baseUrl: string | null
    configured: boolean
    /** Admin default workspace from .env — used when user lands on `/`. */
    defaultWorkspace: DesignToolWorkspaceDefaults | null
  }
  agent: {
    autoApproveAll: boolean
    requireApproval: boolean
  }
  penpot: {
    proxyPath: string
  }
}

export interface DesignToolProfile {
  id: string
  email: string
  fullname: string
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
 * Per-user credentials kept in browser localStorage. Tandem never has
 * a service account — the user authenticates to the design tool in the
 * iframe; the access token below lets server-side helpers act on the
 * user's behalf for the few things the iframe can't expose to chat.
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

export interface PenpotCanvasSelection {
  id: string
  name: string | null
  type: string | null
  width: number | null
  height: number | null
}

export interface PenpotCanvasContext {
  teamId: string | null
  projectId: string | null
  fileId: string | null
  fileName: string | null
  pageId: string | null
  pageName: string | null
  selection: PenpotCanvasSelection[]
}

export interface CanvasContextResponse {
  connected: boolean
  message: string
  workspace: PenpotCanvasContext | null
}
