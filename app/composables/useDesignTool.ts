import type { DesignToolFileSummary, DesignToolProfile } from '~/types/tandem'

/**
 * Thin client around the adapter-neutral Nitro proxy. The proxy ONLY
 * acts on the authenticated user's behalf — there is no service
 * account. We forward the user's stored credentials with every call
 * via the `x-tandem-session` header.
 *
 * Endpoint surface is intentionally small:
 *   - GET  /api/designTool/profile      — connection test
 *   - GET  /api/designTool/files/:id    — file + page metadata
 * Everything else (project/file CRUD, page CRUD) happens inside the
 * design tool's iframe where the user already is.
 */
export function useDesignTool() {
  const { toHeader, isConfigured } = useDesignToolCredentials()

  function authHeaders(): HeadersInit {
    const h = toHeader()
    return h ? { 'x-tandem-session': h } : {}
  }

  async function call<T>(
    path: string,
    init: { method?: 'GET' | 'POST', query?: Record<string, string> } = {}
  ): Promise<T> {
    const { method = 'GET', query } = init
    const result = await $fetch(`/api/designTool${path}`, {
      method,
      headers: authHeaders(),
      query
    })
    return result as T
  }

  return {
    isConfigured,
    getProfile: () => call<DesignToolProfile>('/profile'),
    getFile: (id: string) => call<DesignToolFileSummary>(`/files/${id}`)
  }
}
