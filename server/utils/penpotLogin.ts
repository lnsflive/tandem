import { fromTransit, toTransit } from './adapters/penpot/transit'
import { nodeFetch } from './designTool/transport'

export interface PenpotPasswordLoginResult {
  email: string
  fullname: string | null
  authToken: string | null
}

/**
 * Exchange Penpot email/password for a session auth-token cookie value.
 * Used only for local dev bootstrap when no PAT is configured in .env.
 */
export async function penpotLoginWithPassword(
  baseUrl: string,
  email: string,
  password: string
): Promise<PenpotPasswordLoginResult> {
  const url = `${baseUrl.replace(/\/$/, '')}/api/rpc/command/login-with-password`
  const res = await nodeFetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/transit+json',
      'Accept': 'application/transit+json',
      'x-client': 'tandem/0.1.0'
    },
    body: JSON.stringify(toTransit({ email, password }))
  })

  const text = await res.text()
  if (res.status < 200 || res.status >= 300) {
    let detail = text
    try {
      detail = JSON.stringify(fromTransit(text))
    } catch {
      // keep raw
    }
    throw createError({
      statusCode: res.status === 400 ? 401 : res.status,
      message: `Penpot login failed (${res.status})`,
      data: detail
    })
  }

  const parsed = fromTransit<Record<string, unknown>>(text)
  const authToken = parseAuthTokenFromHeaders(res.headers)

  return {
    email: String(parsed.email ?? email),
    fullname: parsed.fullname ? String(parsed.fullname) : null,
    authToken
  }
}

function parseAuthTokenFromHeaders(headers: Record<string, string>): string | null {
  const raw = headers['set-cookie'] ?? headers['Set-Cookie'] ?? ''
  const chunks = raw.includes(', auth-token=')
    ? raw.split(/,(?=\s*auth-token=)/i)
    : [raw]
  for (const chunk of chunks) {
    const match = /auth-token=([^;]+)/i.exec(chunk)
    if (match?.[1]) return match[1]
  }
  return null
}
