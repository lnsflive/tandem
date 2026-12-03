import type { H3Event } from 'h3'
import { resolveCredentials } from '../../designTool/credentials'
import { nodeFetch } from '../../designTool/transport'

const FIGMA_API = 'https://api.figma.com'

export async function figmaCall<T = unknown>(
  event: H3Event,
  path: string
): Promise<T> {
  const c = resolveCredentials(event)
  const url = `${FIGMA_API}${path}`

  const res = await nodeFetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
      'X-Figma-Token': c.accessToken!
    }
  })

  const text = await res.text()
  if (res.status < 200 || res.status >= 300) {
    let detail: unknown = text
    try {
      detail = JSON.parse(text)
    } catch {
      // leave as text
    }
    throw createError({
      statusCode: res.status,
      message: `Figma ${path} failed (${res.status})`,
      data: detail
    })
  }

  return text ? JSON.parse(text) as T : undefined as unknown as T
}
