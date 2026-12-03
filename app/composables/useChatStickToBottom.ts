const SCROLL_UP_THRESHOLD_PX = 2
const BOTTOM_THRESHOLD_PX = 100

/**
 * Keeps the chat scrolled to the latest message by default. Manual scroll-up
 * disables stick-to-bottom until the user jumps back to the bottom.
 */
export function useChatStickToBottom() {
  const enabled = ref(true)
  const showJumpButton = ref(false)
  const scrollRef = ref<HTMLElement | null>(null)

  let lastScrollTop = 0
  let programmaticScroll = false

  function isNearBottom(el: HTMLElement, threshold = BOTTOM_THRESHOLD_PX): boolean {
    return el.scrollHeight - el.scrollTop - el.clientHeight < threshold
  }

  function updateScrollState() {
    const el = scrollRef.value
    showJumpButton.value = el ? !isNearBottom(el) : false
  }

  function scrollToBottom(smooth = false) {
    const el = scrollRef.value
    if (!el) return

    programmaticScroll = true
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    } else {
      el.scrollTop = el.scrollHeight
    }
    lastScrollTop = el.scrollTop

    requestAnimationFrame(() => {
      programmaticScroll = false
      updateScrollState()
    })

    if (smooth) {
      setTimeout(updateScrollState, 300)
    }
  }

  function enable() {
    enabled.value = true
    nextTick(() => scrollToBottom(true))
  }

  function disable() {
    enabled.value = false
  }

  function onScroll() {
    const el = scrollRef.value
    if (!el || programmaticScroll) return

    const scrolledUp = el.scrollTop < lastScrollTop - SCROLL_UP_THRESHOLD_PX
    if (scrolledUp && !isNearBottom(el)) {
      enabled.value = false
    }

    lastScrollTop = el.scrollTop
    updateScrollState()
  }

  function bindScrollElement(el: HTMLElement | null) {
    scrollRef.value = el
    if (!el) return

    lastScrollTop = el.scrollTop
    el.addEventListener('scroll', onScroll, { passive: true })
    updateScrollState()

    onScopeDispose(() => {
      el.removeEventListener('scroll', onScroll)
    })
  }

  return {
    enabled,
    showJumpButton,
    scrollRef,
    scrollToBottom,
    enable,
    disable,
    updateScrollState,
    bindScrollElement
  }
}
