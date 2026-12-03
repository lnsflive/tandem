import type { DesignToolCredentials } from './designTool/types'
import { resolvePenpotAuthCredentials, serverAutoLoginEnabled } from './penpotAuth'

export interface DevBootstrapPayload {
  enabled: boolean
  credentials: DesignToolCredentials | null
  message?: string
}

/**
 * Local-dev helper: seed browser Settings from server .env so you do not
 * have to paste PAT/MCP tokens manually on every fresh browser profile.
 *
 * Prefer PENPOT_ACCESS_TOKEN. When only email/password are set, login is
 * attempted server-side via POST /auth/login (password never sent to browser).
 */
export async function resolveDevBootstrapCredentials(): Promise<DevBootstrapPayload> {
  if (!serverAutoLoginEnabled()) {
    return { enabled: false, credentials: null }
  }

  try {
    const auth = await resolvePenpotAuthCredentials()
    if (!auth) {
      return {
        enabled: true,
        credentials: null,
        message: 'Set DESIGN_TOOL_BASE_URL and PENPOT_ACCESS_TOKEN or PENPOT_EMAIL + PENPOT_PASSWORD in .env.'
      }
    }

    return {
      enabled: true,
      credentials: auth.credentials,
      message: auth.source === 'password'
        ? `Logged into Penpot as ${auth.email} via /auth/login.`
        : undefined
    }
  } catch (err) {
    return {
      enabled: true,
      credentials: null,
      message: err instanceof Error ? err.message : 'Penpot login failed.'
    }
  }
}
