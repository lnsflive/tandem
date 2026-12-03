import {
  resolvePenpotBaseUrl,
  resolvePenpotLoginFromEnv,
  serverAutoLoginEnabled
} from '../../utils/penpotAuth'
import { penpotLoginWithPassword } from '../../utils/penpotLogin'

/**
 * POST /auth/penpot-iframe-session — exchange .env email/password for a Penpot
 * session cookie value the browser can set on the /penpot proxy path.
 *
 * PAT in .env powers Tandem REST/MCP API calls but does not log the embedded
 * Penpot iframe in. Use PENPOT_EMAIL + PENPOT_PASSWORD for iframe bootstrap.
 */
export default defineEventHandler(async () => {
  if (!serverAutoLoginEnabled()) {
    throw createError({
      statusCode: 403,
      message: 'Iframe session bootstrap requires TANDEM_DEV_BOOTSTRAP=1 or TANDEM_AUTO_LOGIN=1'
    })
  }

  const baseUrl = resolvePenpotBaseUrl()
  if (!baseUrl) {
    throw createError({
      statusCode: 400,
      message: 'Set PENPOT_BASE_URL in .env'
    })
  }

  const login = resolvePenpotLoginFromEnv()
  if (!login) {
    return {
      ok: false as const,
      reason: 'password_credentials_required' as const,
      message: 'Add PENPOT_EMAIL and PENPOT_PASSWORD to .env to auto-login the Penpot iframe, or sign in manually in the right-hand panel.'
    }
  }

  const session = await penpotLoginWithPassword(baseUrl, login.email, login.password)
  if (!session.authToken) {
    throw createError({
      statusCode: 502,
      message: 'Penpot login succeeded but no auth-token cookie was returned'
    })
  }

  return {
    ok: true as const,
    authToken: session.authToken,
    email: session.email
  }
})
