import { loadTandemEnv } from '../e2e/helpers/load-env'
import type { StoredDesignToolCredentials } from './localStorage'

loadTandemEnv()

export interface TandemTestCredentials extends StoredDesignToolCredentials {
  accessToken: string
  mcpToken: string
}

export interface TandemLoginCredentials {
  email: string
  password: string
}

/** Stable mock values for unit tests and mocked Playwright routes. */
export const MOCK_CREDENTIALS: TandemTestCredentials = {
  baseUrl: 'https://penpot.example.com',
  accessToken: 'pat-test',
  mcpToken: 'mcp-test'
}

function trimEnv(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value || undefined
}

export function resolvePenpotBaseUrl(): string {
  return (
    trimEnv('TANDEM_E2E_PENPOT_BASE_URL')
    ?? trimEnv('DESIGN_TOOL_BASE_URL')
    ?? trimEnv('PENPOT_BASE_URL')
    ?? MOCK_CREDENTIALS.baseUrl
  ).replace(/\/$/, '')
}

export function resolveAccessTokenFromEnv(): string | undefined {
  return trimEnv('TANDEM_E2E_ACCESS_TOKEN') ?? trimEnv('PENPOT_ACCESS_TOKEN')
}

export function resolveMcpTokenFromEnv(accessToken?: string): string | undefined {
  return trimEnv('TANDEM_E2E_MCP_TOKEN') ?? trimEnv('PENPOT_MCP_TOKEN') ?? accessToken
}

export function resolveLoginFromEnv(): TandemLoginCredentials | null {
  const email = trimEnv('TANDEM_E2E_PENPOT_EMAIL') ?? trimEnv('PENPOT_EMAIL')
  const password = trimEnv('TANDEM_E2E_PENPOT_PASSWORD') ?? trimEnv('PENPOT_PASSWORD')
  if (!email || !password) return null
  return { email, password }
}

/** Live PAT/MCP credentials from .env (empty access token when unset). */
export function resolveLiveCredentials(): TandemTestCredentials {
  const baseUrl = resolvePenpotBaseUrl()
  const accessToken = resolveAccessTokenFromEnv() ?? ''
  const mcpToken = resolveMcpTokenFromEnv(accessToken) ?? accessToken
  return { baseUrl, accessToken, mcpToken }
}

export function hasLiveCredentials(): boolean {
  const creds = resolveLiveCredentials()
  return Boolean(creds.baseUrl && creds.accessToken)
}

export function hasLoginCredentials(): boolean {
  return resolveLoginFromEnv() !== null
}

export function liveEnabled(): boolean {
  return process.env.TANDEM_E2E_LIVE === '1' && hasLiveCredentials()
}

export function loginTestsEnabled(): boolean {
  return process.env.TANDEM_E2E_LOGIN === '1' && hasLoginCredentials()
}

export function liveSkipReason(): string {
  if (process.env.TANDEM_E2E_LIVE !== '1') {
    return 'Set TANDEM_E2E_LIVE=1 to run live LLM + Penpot tests'
  }
  if (!resolveAccessTokenFromEnv()) {
    return 'Set PENPOT_ACCESS_TOKEN in .env (or TANDEM_E2E_ACCESS_TOKEN)'
  }
  if (!resolvePenpotBaseUrl()) {
    return 'Set DESIGN_TOOL_BASE_URL in .env'
  }
  return ''
}

export function loginSkipReason(): string {
  if (process.env.TANDEM_E2E_LOGIN !== '1') {
    return 'Set TANDEM_E2E_LOGIN=1 to run Penpot login UI tests'
  }
  const login = resolveLoginFromEnv()
  if (!login) {
    return 'Set PENPOT_EMAIL and PENPOT_PASSWORD in .env (full email required)'
  }
  return ''
}

export function sessionHeader(creds: TandemTestCredentials = resolveLiveCredentials()): string {
  return Buffer.from(JSON.stringify({
    baseUrl: creds.baseUrl,
    accessToken: creds.accessToken,
    mcpToken: creds.mcpToken
  })).toString('base64')
}

export function toMockCredentials(
  overrides: Partial<TandemTestCredentials> = {}
): TandemTestCredentials {
  return { ...MOCK_CREDENTIALS, ...overrides }
}
