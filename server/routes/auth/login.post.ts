import {
  resolvePenpotAuthCredentials,
  resolvePenpotBaseUrl,
  resolvePenpotLoginFromEnv,
  serverAutoLoginEnabled
} from '../../utils/penpotAuth'

interface LoginBody {
  email?: string
  password?: string
}

/**
 * POST /auth/login — log into Penpot on the user's behalf (server-side RPC).
 *
 * Equivalent to submitting the form at {baseUrl}/#/auth/login without
 * sending the password to the browser. Returns tokens for Tandem Settings
 * (REST + MCP). The Penpot iframe still needs its own session cookie unless
 * Penpot is same-origin proxied.
 */
export default defineEventHandler(async (event) => {
  if (!serverAutoLoginEnabled()) {
    throw createError({
      statusCode: 403,
      message: 'Server auto-login is disabled. Set TANDEM_AUTO_LOGIN=1 or TANDEM_DEV_BOOTSTRAP=1 for local dev.'
    })
  }

  const baseUrl = resolvePenpotBaseUrl()
  if (!baseUrl) {
    throw createError({
      statusCode: 400,
      message: 'Set DESIGN_TOOL_BASE_URL in .env'
    })
  }

  const body = (await readBody<LoginBody>(event).catch(() => undefined)) ?? {}
  const email = body.email?.trim()
  const password = body.password?.trim()
  const explicitLogin = email && password ? { email, password } : null

  if (explicitLogin && !resolvePenpotLoginFromEnv() && process.env.TANDEM_ALLOW_CLIENT_LOGIN !== '1') {
    // Body credentials only when env login is also configured, unless explicitly allowed.
    if (process.env.NODE_ENV !== 'development') {
      throw createError({
        statusCode: 403,
        message: 'Posting email/password is disabled. Set TANDEM_ALLOW_CLIENT_LOGIN=1 or use .env credentials.'
      })
    }
  }

  const login = explicitLogin ?? resolvePenpotLoginFromEnv()
  const result = await resolvePenpotAuthCredentials(login)

  if (!result) {
    throw createError({
      statusCode: 400,
      message: 'Set PENPOT_ACCESS_TOKEN or PENPOT_EMAIL + PENPOT_PASSWORD in .env'
    })
  }

  return result
})
