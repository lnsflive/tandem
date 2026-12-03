/**
 * When server auto-login is enabled, call POST /auth/login to exchange
 * .env credentials for Penpot tokens and save them to Settings.
 *
 * This mirrors submitting Penpot's #/auth/login form server-side. Iframe
 * canvas session cookies are still separate (cross-origin).
 */
export default defineNuxtPlugin(async () => {
  const { save, isConfigured } = useDesignToolCredentials()
  if (isConfigured.value) return

  try {
    const status = await $fetch<{
      autoLoginEnabled: boolean
      hasPat: boolean
      hasPasswordCredentials: boolean
    }>('/auth/login')

    if (!status.autoLoginEnabled) return
    if (!status.hasPat && !status.hasPasswordCredentials) return

    const result = await $fetch<{
      ok: boolean
      source: 'pat' | 'password'
      email: string | null
      credentials: {
        baseUrl: string
        accessToken: string
        mcpToken?: string
      }
      penpotLoginUrl: string
    }>('/auth/login', { method: 'POST' })

    if (!result.ok || !result.credentials?.accessToken) return

    save({
      baseUrl: result.credentials.baseUrl,
      accessToken: result.credentials.accessToken,
      mcpToken: result.credentials.mcpToken
    })

    localStorage.setItem('tandem:penpot-verified-at', String(Date.now()))

    if (import.meta.dev) {
      const via = result.source === 'password' && result.email
        ? `as ${result.email}`
        : 'from PAT'
      console.info(`[tandem] /auth/login: Penpot credentials loaded ${via}`)
    }
  } catch (err) {
    if (import.meta.dev) {
      console.warn('[tandem] /auth/login failed:', err)
    }
  }
})
