import type { DesignToolCredentials } from './designTool/types'
import { penpotLoginWithPassword } from './penpotLogin'

export interface PenpotLoginCredentials {
  email: string
  password: string
}

export interface PenpotAuthResult {
  ok: true
  source: 'pat' | 'password'
  email: string | null
  fullname: string | null
  credentials: DesignToolCredentials & { accessToken: string }
  /** Penpot SPA login route, e.g. https://host/#/auth/login */
  penpotLoginUrl: string
}

export function resolvePenpotBaseUrl(): string {
  return (
    process.env.DESIGN_TOOL_BASE_URL
    ?? process.env.PENPOT_BASE_URL
    ?? ''
  ).replace(/\/$/, '')
}

export function buildPenpotAuthLoginUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, '')}/#/auth/login`
}

export function serverAutoLoginEnabled(): boolean {
  return process.env.TANDEM_AUTO_LOGIN === '1'
    || process.env.TANDEM_DEV_BOOTSTRAP === '1'
}

export function resolvePenpotPatFromEnv(): string | undefined {
  return process.env.PENPOT_ACCESS_TOKEN?.trim()
    || process.env.TANDEM_E2E_ACCESS_TOKEN?.trim()
    || undefined
}

export function resolvePenpotLoginFromEnv(): PenpotLoginCredentials | null {
  const email = process.env.PENPOT_EMAIL?.trim()
    || process.env.TANDEM_E2E_PENPOT_EMAIL?.trim()
  const password = process.env.PENPOT_PASSWORD?.trim()
    || process.env.TANDEM_E2E_PENPOT_PASSWORD?.trim()
  if (!email || !password) return null
  return { email, password }
}

/**
 * Resolve Penpot credentials for Tandem REST/MCP: PAT from env first, else
 * email/password RPC login (password never sent to the browser).
 */
export async function resolvePenpotAuthCredentials(
  login?: PenpotLoginCredentials | null
): Promise<PenpotAuthResult | null> {
  const baseUrl = resolvePenpotBaseUrl()
  if (!baseUrl) return null

  const penpotLoginUrl = buildPenpotAuthLoginUrl(baseUrl)
  const pat = resolvePenpotPatFromEnv()
  const mcpToken = process.env.PENPOT_MCP_TOKEN?.trim()
    || process.env.TANDEM_E2E_MCP_TOKEN?.trim()
    || pat

  if (pat) {
    return {
      ok: true,
      source: 'pat',
      email: null,
      fullname: null,
      credentials: {
        baseUrl,
        accessToken: pat,
        mcpToken
      },
      penpotLoginUrl
    }
  }

  const creds = login ?? resolvePenpotLoginFromEnv()
  if (!creds) return null

  const session = await penpotLoginWithPassword(baseUrl, creds.email, creds.password)
  const accessToken = session.authToken
  if (!accessToken) {
    throw createError({
      statusCode: 502,
      message: 'Penpot login succeeded but no auth-token was returned'
    })
  }

  return {
    ok: true,
    source: 'password',
    email: session.email,
    fullname: session.fullname,
    credentials: {
      baseUrl,
      accessToken,
      mcpToken: mcpToken || accessToken
    },
    penpotLoginUrl
  }
}
