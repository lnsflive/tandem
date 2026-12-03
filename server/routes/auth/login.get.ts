import {
  buildPenpotAuthLoginUrl,
  resolvePenpotBaseUrl,
  resolvePenpotLoginFromEnv,
  resolvePenpotPatFromEnv,
  serverAutoLoginEnabled
} from '../../utils/penpotAuth'

/**
 * GET /auth/login — whether server-side Penpot login is available.
 * Penpot's own login UI lives at {DESIGN_TOOL_BASE_URL}/#/auth/login.
 */
export default defineEventHandler(() => {
  const baseUrl = resolvePenpotBaseUrl()
  return {
    autoLoginEnabled: serverAutoLoginEnabled(),
    baseUrl: baseUrl || null,
    penpotLoginUrl: baseUrl ? buildPenpotAuthLoginUrl(baseUrl) : null,
    hasPat: Boolean(resolvePenpotPatFromEnv()),
    hasPasswordCredentials: resolvePenpotLoginFromEnv() !== null
  }
})
