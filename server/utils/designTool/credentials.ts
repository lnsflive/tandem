import type { H3Event } from 'h3'
import type { DesignToolCredentials } from './types'

/**
 * Per-request credential header name. The browser packs the user's
 * Settings (base URL + access token + optional MCP token) into a
 * base64-encoded JSON blob and sends it on every adapter call.
 */
export const SESSION_HEADER = 'x-tandem-session'

function readFromHeader(event: H3Event): DesignToolCredentials | null {
  const raw = getHeader(event, SESSION_HEADER)
  if (!raw) return null
  try {
    const decoded = Buffer.from(raw, 'base64').toString('utf8')
    const parsed = JSON.parse(decoded) as DesignToolCredentials
    if (parsed.baseUrl) return parsed
  } catch {
    // malformed / missing
  }
  return null
}

/**
 * The server only knows the design-tool host from the environment.
 * Auth always comes from the request — the user's own access token,
 * or none at all (anonymous probes will hit a 401).
 */
function readBaseUrlFromEnv(): string | null {
  return (
    process.env.DESIGN_TOOL_BASE_URL
    ?? process.env.PENPOT_BASE_URL
    ?? null
  )
}

export function resolveCredentials(event: H3Event): DesignToolCredentials {
  const creds = readCredentialsOptional(event)
  if (!creds.baseUrl) {
    throw createError({
      statusCode: 400,
      message: 'Design-tool baseUrl not configured (set in Tandem Settings)'
    })
  }
  if (!creds.accessToken) {
    throw createError({
      statusCode: 401,
      message: 'Design-tool access token required (paste it in Tandem Settings)'
    })
  }
  return creds as DesignToolCredentials & { accessToken: string }
}

/**
 * Read per-user credentials without requiring an access token. Used by the
 * chat route so MCP tools can run when only an MCP token is configured.
 */
export function readCredentialsOptional(event: H3Event): DesignToolCredentials {
  const fromHeader = readFromHeader(event)
  const baseUrl = fromHeader?.baseUrl ?? readBaseUrlFromEnv()
  if (!baseUrl) {
    return { baseUrl: '' }
  }
  return {
    baseUrl,
    accessToken: fromHeader?.accessToken,
    mcpToken: fromHeader?.mcpToken,
    figmaMcpToken: fromHeader?.figmaMcpToken
  }
}
