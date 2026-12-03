<script setup lang="ts">
import type { TandemHealthResponse, DesignToolCredentials, DesignToolProfile } from '~/types/tandem'

const emit = defineEmits<{
  /** Fired after Save when baseUrl/token changed and the canvas should reload. */
  (e: 'reloadCanvas'): void
}>()

const { data: health } = await useFetch<TandemHealthResponse>('/api/health')
const { credentials, save, clear, isConfigured } = useDesignToolCredentials()
const toast = useToast()

const adapterId = computed(() => health.value?.designTool.id ?? 'penpot')
const adapterLabel = computed(() => health.value?.designTool.label ?? 'Design tool')
const isPenpot = computed(() => adapterId.value === 'penpot')
const isFigma = computed(() => adapterId.value === 'figma')

const form = reactive<DesignToolCredentials>({
  baseUrl: credentials.value?.baseUrl
    ?? health.value?.designTool.baseUrl
    ?? '',
  accessToken: credentials.value?.accessToken ?? '',
  mcpToken: credentials.value?.mcpToken ?? '',
  figmaMcpToken: credentials.value?.figmaMcpToken ?? ''
})

const profile = ref<DesignToolProfile | null>(null)
const mcpStatus = ref<{ ok: boolean, message: string, tools: string[], pluginConnected: boolean } | null>(null)
const testing = ref(false)
const testingMcp = ref(false)
const saved = ref(false)

// `isVerified` is the real "configured" state: token saved AND a recent
// connection check returned the user's profile. We persist a small flag
// in localStorage so a refresh remembers the last successful test.
const VERIFIED_KEY = 'tandem:penpot-verified-at'
const lastVerifiedAt = ref<number | null>(null)

function loadVerified() {
  if (!import.meta.client) return
  const raw = localStorage.getItem(VERIFIED_KEY)
  lastVerifiedAt.value = raw ? Number(raw) : null
}

function markVerified() {
  lastVerifiedAt.value = Date.now()
  if (import.meta.client) {
    localStorage.setItem(VERIFIED_KEY, String(lastVerifiedAt.value))
  }
}

function clearVerified() {
  lastVerifiedAt.value = null
  if (import.meta.client) {
    localStorage.removeItem(VERIFIED_KEY)
  }
}

onMounted(loadVerified)

// Verification sticks until a Test connection actually fails with an auth
// error. The on-the-wire token is the source of truth, so we don't expire
// the marker on a timer.
const isVerified = computed(() => isConfigured.value && lastVerifiedAt.value !== null)

const canTest = computed(() => Boolean(form.baseUrl?.trim() && form.accessToken?.trim()))

const canTestMcp = computed(() => {
  if (isPenpot.value) {
    return Boolean(form.baseUrl?.trim() && (form.mcpToken?.trim() || form.accessToken?.trim()))
  }
  return Boolean(form.figmaMcpToken?.trim() || form.mcpToken?.trim())
})

function credentialsHeader(payload: DesignToolCredentials): string {
  const json = JSON.stringify(payload)
  const bytes = new TextEncoder().encode(json)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

async function onSave() {
  const next: DesignToolCredentials = {
    baseUrl: form.baseUrl.trim().replace(/\/$/, ''),
    accessToken: form.accessToken?.trim() || undefined,
    mcpToken: form.mcpToken?.trim() || undefined,
    figmaMcpToken: form.figmaMcpToken?.trim() || undefined
  }
  // Detect whether the canvas-relevant fields changed so we can refresh the
  // embedded Penpot iframe (new host/session) without a full app reload.
  const prev = credentials.value
  const canvasFieldsChanged
    = prev?.baseUrl !== next.baseUrl
      || prev?.accessToken !== next.accessToken
      || prev?.mcpToken !== next.mcpToken
  // Saving doesn't invalidate the verified marker — only a failed Test
  // connection does. This keeps the green badge sticky for users who just
  // tweak the MCP token, fix a typo, or re-save the same access token.
  save(next)
  saved.value = true
  toast.add({
    title: 'Settings saved',
    description: `${adapterLabel.value} credentials stored in this browser only.`,
    color: 'success',
    icon: 'i-lucide-check'
  })
  if (canvasFieldsChanged) emit('reloadCanvas')
  setTimeout(() => (saved.value = false), 2000)
}

function isAuthError(err: unknown): boolean {
  // h3 / ofetch surface response status as `statusCode` on the error.
  const status = err as { statusCode?: number, status?: number, response?: { status?: number } } | null
  const code = status?.statusCode ?? status?.status ?? status?.response?.status
  return code === 401 || code === 403
}

async function onTest() {
  // Always run a probe against whatever's currently in the form, even if
  // the user hasn't saved yet. We send the form values via a one-shot
  // header so the proxy uses them instead of the persisted creds.
  if (!canTest.value) {
    toast.add({
      title: 'Missing fields',
      description: 'Need both base URL and access token before testing.',
      color: 'warning',
      icon: 'i-lucide-circle-alert'
    })
    return
  }
  testing.value = true
  profile.value = null
  try {
    const probe: DesignToolCredentials = {
      baseUrl: form.baseUrl.trim().replace(/\/$/, ''),
      accessToken: form.accessToken!.trim()
    }
    profile.value = await $fetch<DesignToolProfile>('/api/designTool/profile', {
      headers: { 'x-tandem-session': credentialsHeader(probe) }
    })
    markVerified()
    toast.add({
      title: 'Connected',
      description: `Logged in as ${profile.value.fullname}`,
      color: 'success',
      icon: 'i-lucide-check'
    })
  } catch (err) {
    // Only invalidate the saved verified marker on a real auth failure.
    // Network errors / 5xx shouldn't reset a previously-good token.
    if (isAuthError(err)) {
      clearVerified()
    }
    toast.add({
      title: isAuthError(err) ? 'Authentication failed' : 'Connection failed',
      description: (err as Error).message,
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  } finally {
    testing.value = false
  }
}

async function onTestMcp() {
  if (!canTestMcp.value) {
    toast.add({
      title: 'Missing MCP token',
      description: isPenpot.value
        ? 'Add your Penpot MCP token (or use the same access token if your instance allows it).'
        : 'Add your Figma MCP OAuth token.',
      color: 'warning',
      icon: 'i-lucide-circle-alert'
    })
    return
  }

  testingMcp.value = true
  mcpStatus.value = null
  try {
    const probe: DesignToolCredentials = {
      baseUrl: form.baseUrl.trim().replace(/\/$/, ''),
      accessToken: form.accessToken?.trim() || undefined,
      mcpToken: form.mcpToken?.trim() || form.accessToken?.trim() || undefined,
      figmaMcpToken: form.figmaMcpToken?.trim() || undefined
    }
    const result = await $fetch<{
      ok: boolean
      message: string
      tools: string[]
      pluginConnected: boolean
      probe?: { page?: string | null, file?: string | null }
    }>('/api/designTool/mcp-test', {
      method: 'POST',
      headers: { 'x-tandem-session': credentialsHeader(probe) }
    })
    mcpStatus.value = result
    toast.add({
      title: result.pluginConnected ? 'MCP ready' : 'MCP needs plugin',
      description: result.message,
      color: result.pluginConnected ? 'success' : 'warning',
      icon: result.pluginConnected ? 'i-lucide-check' : 'i-lucide-plug'
    })
  } catch (err) {
    toast.add({
      title: 'MCP test failed',
      description: (err as Error).message,
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  } finally {
    testingMcp.value = false
  }
}

function onClear() {
  clear()
  clearVerified()
  mcpStatus.value = null
  form.accessToken = ''
  form.mcpToken = ''
  form.figmaMcpToken = ''
  profile.value = null
  toast.add({ title: 'Cleared', color: 'neutral', icon: 'i-lucide-trash' })
}
</script>

<template>
  <div class="space-y-6">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <h2 class="font-medium">
            {{ adapterLabel }}
          </h2>
          <UBadge
            :color="isVerified ? 'success' : (isConfigured ? 'warning' : 'neutral')"
            variant="subtle"
            :label="isVerified ? 'Connected' : (isConfigured ? 'Saved (untested)' : 'Not configured')"
          />
        </div>
      </template>

      <form
        class="space-y-4"
        @submit.prevent="onSave"
      >
        <UAlert
          v-if="isPenpot"
          color="info"
          variant="subtle"
          icon="i-lucide-info"
          title="Two different logins"
          description="These tokens power Tandem chat and file metadata. The Penpot login inside the embedded canvas is separate — use your full work email (e.g. you@gmail.com), not a short username. With TANDEM_DEV_BOOTSTRAP=1, the server logs in via POST /auth/login (same as Penpot's #/auth/login form) and fills tokens here."
        />

        <UFormField :label="`${adapterLabel} base URL`">
          <UInput
            v-model="form.baseUrl"
            disabled
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="Access token"
          :help="isPenpot
            ? 'Create in Penpot → Profile → Access tokens.'
            : 'Create in Figma → Settings → Personal access tokens.'"
        >
          <UInput
            v-model="form.accessToken"
            type="password"
            class="w-full"
            placeholder="Required"
          />
        </UFormField>

        <UFormField
          v-if="isPenpot"
          label="Penpot MCP token"
          help="Penpot → Integrations → MCP Server. On some hosts the access token also works as the MCP userToken. Required for chat to edit the canvas."
        >
          <UInput
            v-model="form.mcpToken"
            type="password"
            class="w-full"
            placeholder="Required for canvas edits"
          />
        </UFormField>

        <UFormField
          v-if="isFigma"
          label="Figma MCP token"
          help="OAuth access token from your MCP client after authenticating with https://mcp.figma.com/mcp. Required for chat to edit Figma files."
        >
          <UInput
            v-model="form.figmaMcpToken"
            type="password"
            class="w-full"
            placeholder="Required for canvas edits"
          />
        </UFormField>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            type="submit"
            label="Save"
            icon="i-lucide-save"
            :color="saved ? 'success' : 'primary'"
          />
          <UButton
            label="Test connection"
            icon="i-lucide-plug"
            color="neutral"
            variant="outline"
            :loading="testing"
            :disabled="!canTest"
            @click="onTest"
          />
          <UButton
            v-if="isPenpot || isFigma"
            label="Test MCP"
            icon="i-lucide-wand-sparkles"
            color="neutral"
            variant="outline"
            :loading="testingMcp"
            :disabled="!canTestMcp"
            @click="onTestMcp"
          />
          <UButton
            label="Clear"
            icon="i-lucide-trash"
            color="neutral"
            variant="ghost"
            @click="onClear"
          />
        </div>

        <div
          v-if="mcpStatus"
          class="rounded-md bg-elevated/50 p-3 text-sm"
        >
          <p class="font-medium text-highlighted">
            {{ mcpStatus.pluginConnected ? 'Plugin connected' : 'Plugin not connected' }}
          </p>
          <p class="text-muted">
            {{ mcpStatus.message }}
          </p>
          <p
            v-if="mcpStatus.tools.length"
            class="mt-1 font-mono text-xs text-dimmed"
          >
            tools: {{ mcpStatus.tools.join(', ') }}
          </p>
        </div>

        <div
          v-if="profile"
          class="rounded-md bg-elevated/50 p-3 text-sm"
        >
          <p class="font-medium text-highlighted">
            {{ profile.fullname }}
          </p>
          <p class="text-muted">
            {{ profile.email }}
          </p>
          <p class="font-mono text-xs text-dimmed">
            default-team-id: {{ profile.defaultTeamId }}
          </p>
        </div>
      </form>
    </UCard>

    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <h2 class="font-medium">
            LLM provider
          </h2>
          <UBadge
            :color="health?.llm.configured ? 'success' : 'warning'"
            variant="subtle"
            :label="health?.llm.configured ? 'Configured' : 'Not configured'"
          />
        </div>
      </template>

      <dl class="space-y-3 text-sm">
        <div class="flex justify-between gap-4">
          <dt class="text-muted">
            Base URL
          </dt>
          <dd class="truncate font-mono text-xs">
            {{ health?.llm.baseUrl ?? '—' }}
          </dd>
        </div>
        <div class="flex justify-between gap-4">
          <dt class="text-muted">
            Model
          </dt>
          <dd class="font-mono text-xs">
            {{ health?.llm.model ?? '—' }}
          </dd>
        </div>
      </dl>
    </UCard>
  </div>
</template>
