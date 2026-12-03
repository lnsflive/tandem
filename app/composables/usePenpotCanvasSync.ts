import type { Ref } from 'vue'
import type { CanvasContextResponse } from '~/types/tandem'

const POLL_MS = 3_000

/**
 * Poll Penpot MCP plugin for live canvas file/page/selection and keep
 * workspace store aligned when the user navigates inside the iframe
 * (cross-origin hash is not readable from Tandem).
 */
export function usePenpotCanvasSync(options: {
  enabled: Ref<boolean>
  onSync: (response: CanvasContextResponse) => void
}) {
  const { toHeader, isConfigured } = useDesignToolCredentials()
  let timer: ReturnType<typeof setInterval> | null = null
  let inFlight = false

  async function poll() {
    if (!isConfigured.value || inFlight) return
    const header = toHeader()
    if (!header) return

    inFlight = true
    try {
      const response = await $fetch<CanvasContextResponse>('/api/designTool/canvas-context', {
        headers: { 'x-tandem-session': header }
      })
      options.onSync(response)
    } catch {
      options.onSync({
        connected: false,
        message: 'Canvas sync unavailable.',
        workspace: null
      })
    } finally {
      inFlight = false
    }
  }

  watch(
    options.enabled,
    (on) => {
      if (timer) clearInterval(timer)
      timer = null
      if (!on) return
      void poll()
      timer = setInterval(poll, POLL_MS)
    },
    { immediate: true }
  )

  onScopeDispose(() => {
    if (timer) clearInterval(timer)
  })

  return { pollNow: poll }
}
