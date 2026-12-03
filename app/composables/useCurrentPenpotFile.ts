import type { Ref } from 'vue'
import {
  buildPenpotWorkspaceUrl,
  parsePenpotUrl,
  type CurrentPenpot
} from '~/utils/penpotUrl'

/**
 * Track the Penpot iframe's current team / file / page.
 * When same-origin, polls the iframe hash. Otherwise relies on URLs Tandem
 * sets via `setIframeUrl` and on route fallbacks in ChatConversation.
 */
export function useCurrentPenpotFile(initialUrl: Ref<string>) {
  const current = ref<CurrentPenpot>({ teamId: null, projectId: null, fileId: null, pageId: null })
  const currentUrl = ref(initialUrl.value)

  function applyUrl(nextUrl: string) {
    currentUrl.value = nextUrl
    current.value = parsePenpotUrl(nextUrl)
  }

  watch(
    initialUrl,
    (url) => {
      applyUrl(url)
    },
    { immediate: true }
  )

  function setIframeUrl(nextUrl: string) {
    applyUrl(nextUrl)
  }

  function ingestIframeLocation(href: string) {
    if (!href) return
    applyUrl(href)
  }

  function buildWorkspaceUrl(opts: Parameters<typeof buildPenpotWorkspaceUrl>[0]) {
    return buildPenpotWorkspaceUrl(opts)
  }

  return {
    current: readonly(current),
    currentUrl: readonly(currentUrl),
    setIframeUrl,
    ingestIframeLocation,
    buildWorkspaceUrl
  }
}
