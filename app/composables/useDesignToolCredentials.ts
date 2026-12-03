import type { DesignToolCredentials } from '~/types/tandem'

const STATE_KEY = 'tandem:designTool-credentials'
const STORAGE_KEY = 'tandem:designTool-credentials'

export function useDesignToolCredentials() {
  const credentials = useState<DesignToolCredentials | null>(STATE_KEY, () => null)

  function load() {
    if (!import.meta.client) return
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    try {
      credentials.value = JSON.parse(raw) as DesignToolCredentials
    } catch {
      credentials.value = null
    }
  }

  function save(next: DesignToolCredentials) {
    credentials.value = next
    if (import.meta.client) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    }
  }

  function clear() {
    credentials.value = null
    if (import.meta.client) {
      localStorage.removeItem(STORAGE_KEY)
    }
  }

  function toHeader(): string | null {
    if (!credentials.value) return null
    const json = JSON.stringify(credentials.value)
    if (import.meta.client) {
      // btoa is latin-1 only; encode UTF-8 → bytes → base64 safely.
      const bytes = new TextEncoder().encode(json)
      let bin = ''
      for (const b of bytes) bin += String.fromCharCode(b)
      return btoa(bin)
    }
    return Buffer.from(json, 'utf8').toString('base64')
  }

  if (import.meta.client && credentials.value === null) {
    load()
  }

  const isConfigured = computed(() => {
    const c = credentials.value
    return Boolean(c?.baseUrl && c.accessToken)
  })

  return {
    credentials,
    isConfigured,
    load,
    save,
    clear,
    toHeader
  }
}
