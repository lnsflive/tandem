/**
 * When Penpot is proxied at /penpot, bootstrap the iframe session cookie from
 * PENPOT_EMAIL + PENPOT_PASSWORD in .env (server-side login). PAT alone does
 * not authenticate the embedded editor.
 */
export default defineNuxtPlugin(async () => {
  const config = useRuntimeConfig()
  const proxyPath = config.public.penpotProxyPath?.replace(/\/$/, '')
  if (!proxyPath) return

  try {
    const result = await $fetch<{
      ok: boolean
      authToken?: string
      email?: string
      reason?: string
      message?: string
    }>('/auth/penpot-iframe-session', { method: 'POST' })

    if (!result.ok || !result.authToken) {
      if (import.meta.dev && result.reason === 'password_credentials_required') {
        console.info('[tandem] Penpot iframe: sign in manually in the right panel (or set PENPOT_EMAIL/PENPOT_PASSWORD in .env)')
      }
      return
    }

    const cookiePath = proxyPath.startsWith('/') ? proxyPath : `/${proxyPath}`
    document.cookie = `auth-token=${encodeURIComponent(result.authToken)}; path=${cookiePath}; SameSite=Lax`

    if (import.meta.dev) {
      console.info(`[tandem] Penpot iframe session cookie set for ${result.email ?? 'user'}`)
    }
  } catch (err) {
    if (import.meta.dev) {
      console.warn('[tandem] Penpot iframe session bootstrap failed:', err)
    }
  }
})
