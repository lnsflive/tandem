<script setup lang="ts">
import { isPenpotWorkspaceHref, penpotNavigationEqual } from '~/utils/penpotNavigationPolicy'

const props = defineProps<{
  /** Initial workspace URL. Subsequent navigation should use exposed methods. */
  initialUrl: string
  /** Penpot base URL. When this changes, the iframe is fully torn down + rebuilt. */
  baseUrl: string
}>()

const emit = defineEmits<{
  (e: 'reload'): void
  (e: 'staleChange', stale: boolean): void
  /** Fired when we can read the iframe location (same-origin) or after navigateTo. */
  (e: 'locationChange', href: string): void
}>()

const iframeRef = ref<HTMLIFrameElement | null>(null)

/**
 * Stable key frozen on the FIRST non-empty baseUrl. Async credential/health
 * resolution can flip `baseUrl` shortly after mount (e.g. proxy path arriving
 * late); without freezing, that would remount the iframe and reset a canvas
 * the user is already working in. Pointing at a genuinely new host is handled
 * via the reload button.
 */
const frozenBaseKey = ref('')
watch(
  () => props.baseUrl,
  (b) => {
    if (b && !frozenBaseKey.value) frozenBaseKey.value = b
  },
  { immediate: true }
)
const iframeKey = computed(() => frozenBaseKey.value || 'no-base')

/**
 * The iframe's `src` is set on mount (initialUrl) and then we navigate via
 * `location.replace` so back-button history doesn't pile up entries for
 * every page switch. We never reactively rebind `src` to a Vue ref that
 * would force a remount — that's the whole point of keep-alive.
 */
/**
 * Frozen iframe `src` — set once, then all navigation uses `navigateTo`.
 * Binding a reactive prop to `:src` reloads Penpot on every parent URL tweak.
 */
const iframeSrc = ref('')
const lastAppliedUrl = ref('')

watch(
  () => props.initialUrl,
  (url) => {
    if (!url || iframeSrc.value) return
    iframeSrc.value = url
    lastAppliedUrl.value = url
  },
  { immediate: true }
)

function readIframeHref(): string | null {
  const frame = iframeRef.value
  if (!frame?.contentWindow) return null
  try {
    return frame.contentWindow.location.href
  } catch {
    return null
  }
}

function navigateTo(nextUrl: string) {
  if (!nextUrl || penpotNavigationEqual(nextUrl, lastAppliedUrl.value)) return
  lastAppliedUrl.value = nextUrl
  const frame = iframeRef.value
  if (!frame) return
  try {
    // Same-protocol navigation; cross-origin replace is allowed.
    frame.contentWindow?.location.replace(nextUrl)
  } catch {
    // Fallback: rebind src (will trigger a full reload).
    frame.src = nextUrl
  }
  emit('locationChange', nextUrl)
}

function reload() {
  const frame = iframeRef.value
  if (!frame) return
  try {
    frame.contentWindow?.location.reload()
  } catch {
    frame.src = lastAppliedUrl.value
  }
  emit('reload')
}

// --- Stale detection: HEAD-poll the Penpot host every 30s. -----------------
// We can't read the iframe's loaded state across origins, so we treat
// reachability of `/` as a coarse signal. When it goes down, we surface a
// banner; we DO NOT auto-reload (avoid clobbering the user's editing state).
const isStale = ref(false)
let staleTimer: ReturnType<typeof setInterval> | null = null
let inFlight = false

async function pingPenpot(): Promise<boolean> {
  if (!props.baseUrl) return true
  if (inFlight) return !isStale.value
  inFlight = true
  try {
    // `no-cors` lets us at least know if the network/host is alive without
    // a CORS preflight. A throw means unreachable; a returned (opaque)
    // response means we got bytes back even if we can't read them.
    await fetch(`${props.baseUrl.replace(/\/$/, '')}/`, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store'
    })
    return true
  } catch {
    return false
  } finally {
    inFlight = false
  }
}

async function checkStale() {
  const ok = await pingPenpot()
  const next = !ok
  if (next !== isStale.value) {
    isStale.value = next
    emit('staleChange', next)
  }
}

let hashPollTimer: ReturnType<typeof setInterval> | null = null
let lastPolledHash = ''

function pollIframeHash() {
  const href = readIframeHref()
  if (!href || !isPenpotWorkspaceHref(href)) return
  try {
    const hash = new URL(href).hash
    if (!hash || hash === lastPolledHash) return
    if (penpotNavigationEqual(href, lastAppliedUrl.value)) {
      lastPolledHash = hash
      return
    }
    lastPolledHash = hash
    emit('locationChange', href)
  } catch {
    // ignore malformed href
  }
}

onMounted(() => {
  staleTimer = setInterval(checkStale, 30_000)
  void checkStale()
  // Poll the iframe hash once same-origin navigation settles. Do not emit on
  // mount — the initial dashboard URL would clobber route-hydrated workspace state.
  hashPollTimer = setInterval(pollIframeHash, 500)
})

onBeforeUnmount(() => {
  if (staleTimer) clearInterval(staleTimer)
  if (hashPollTimer) clearInterval(hashPollTimer)
})

defineExpose({ navigateTo, reload, isStale })
</script>

<template>
  <div class="relative flex size-full min-h-0 flex-col">
    <iframe
      v-if="iframeSrc"
      :key="iframeKey"
      ref="iframeRef"
      :src="iframeSrc"
      title="Penpot workspace"
      class="size-full min-h-0 flex-1 rounded-lg border border-default bg-default"
      allow="clipboard-read; clipboard-write"
    />
    <div
      v-else
      class="flex size-full flex-col items-center justify-center rounded-lg border border-dashed border-default bg-elevated/25 p-8 text-center"
    >
      <UIcon
        name="i-lucide-pen-tool"
        class="mb-3 size-8 text-dimmed"
      />
      <p class="text-sm font-medium text-highlighted">
        Penpot not configured
      </p>
      <p class="mt-1 max-w-sm text-sm text-muted">
        Open
        <ULink
          to="/settings"
          class="underline"
        >
          Settings
        </ULink>
        to add your Penpot host.
      </p>
    </div>

    <Transition
      enter-active-class="transition duration-200"
      enter-from-class="opacity-0 -translate-y-2"
      leave-active-class="transition duration-150"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="isStale"
        class="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center"
      >
        <div class="pointer-events-auto flex items-center gap-2 rounded-full border border-warning/40 bg-warning-50 px-3 py-1.5 text-xs text-warning shadow-sm dark:bg-warning-950">
          <UIcon
            name="i-lucide-cloud-off"
            class="size-3.5"
          />
          <span>Penpot looks offline.</span>
          <UButton
            label="Reload"
            size="xs"
            variant="link"
            color="warning"
            @click="reload"
          />
        </div>
      </div>
    </Transition>
  </div>
</template>
