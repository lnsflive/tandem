import type { H3Event } from 'h3'
import { resolveCredentials } from '../../designTool/credentials'
import { nodeFetch } from '../../designTool/transport'
import { fromTransit, toTransit } from './transit'

/**
 * Authenticated RPC call against Penpot's transit+json API. Always
 * uses the user's bearer access token from the per-request session
 * header — the server never holds shared credentials.
 */
export async function penpotCall<T = unknown>(
  event: H3Event,
  method: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  const c = resolveCredentials(event)
  const url = `${c.baseUrl.replace(/\/$/, '')}/api/main/methods/${method}`

  const headers: Record<string, string> = {
    'Content-Type': 'application/transit+json',
    'Accept': 'application/transit+json',
    'x-client': 'tandem/0.1.0',
    'Authorization': `Token ${c.accessToken}`
  }

  const body = JSON.stringify(toTransit(params))
  const res = await nodeFetch(url, { method: 'POST', headers, body })

  const text = await res.text()
  if (res.status < 200 || res.status >= 300) {
    let detail: unknown = text
    try {
      detail = fromTransit(text)
    } catch {
      // leave as text
    }
    throw createError({
      statusCode: res.status,
      message: `Penpot ${method} failed (${res.status})`,
      data: detail
    })
  }
  if (!text) return undefined as unknown as T
  return fromTransit<T>(text)
}
