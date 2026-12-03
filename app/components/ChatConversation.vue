<script setup lang="ts">
import { isReasoningUIPart, isTextUIPart, isToolUIPart, type UIMessage } from 'ai'
import type { DropdownMenuItem } from '@nuxt/ui'
import type { DesignToolFileSummary, TandemHealthResponse } from '~/types/tandem'
import {
  buildRoutePenpotUrl,
  planPenpotNavigation,
  recordPenpotNavigation,
  type PenpotNavReason
} from '~/utils/penpotNavigationPolicy'
import { buildWorkspacePath, isWorkspaceReady, type WorkspaceState } from '~/utils/workspace'
import { exportConversationOpenAI, exportConversationPlain } from '~/utils/chatExport'
import { copyFromMenu } from '~/utils/clipboard'
import { stripResidualToolMarkup } from '~/utils/stripToolMarkup'

function isPartStreaming(part: { state?: string }): boolean {
  return part.state === 'streaming'
}

function getToolName(part: { type: string }): string {
  return part.type.replace(/^tool-/, '')
}

function isToolStreaming(part: { state?: string }): boolean {
  return part.state === 'input-streaming' || part.state === 'input-available'
}

/** Concatenate every text/reasoning part in a message into copy-ready text. */
function messageToPlainText(message: UIMessage): string {
  return (message.parts ?? [])
    .map((part) => {
      if (isTextUIPart(part) || isReasoningUIPart(part)) {
        return stripResidualToolMarkup(part.text)
      }
      if (isToolUIPart(part)) {
        const output = 'output' in part && part.output !== undefined
          ? `\n${JSON.stringify(part.output)}`
          : ''
        return `[tool: ${getToolName(part)}]${output}`
      }
      return ''
    })
    .filter(Boolean)
    .join('\n\n')
    .trim()
}

const props = defineProps<{
  /** From /workspace?file-id= or legacy /files/:fileId */
  routeFileId?: string | null
  routePageId?: string | null
  routeTeamId?: string | null
  routeProjectId?: string | null
}>()

const { data: health } = await useFetch<TandemHealthResponse>('/api/health')
const { credentials, isConfigured, toHeader } = useDesignToolCredentials()
const designTool = useDesignTool()
const toast = useToast()
const colorMode = useColorMode()
const router = useRouter()
const { isOpen: settingsOpen, open: openSettings } = useSettingsOverlay()
const {
  workspace: storeWorkspace,
  canvasContext,
  canvasConnected,
  applyCanvasContext,
  applyIframeLocation,
  syncRouteFromWorkspace
} = useWorkspaceStore()

// ---------------------------------------------------------------------------
// Design-tool iframe URL + tracked file/page
// ---------------------------------------------------------------------------

/**
 * Resolved design-tool host: prefer the user's saved baseUrl
 * (Settings), fall back to the server-provided default. The iframe
 * lands on the dashboard at "/" — useCurrentPenpotFile tracks team/
 * file/page from the URL hash as the user navigates inside it.
 */
const penpotRemoteBase = computed(() => {
  const fromUser = credentials.value?.baseUrl?.replace(/\/$/, '')
  if (fromUser) return fromUser
  return (health.value?.designTool.baseUrl ?? '').replace(/\/$/, '')
})

const config = useRuntimeConfig()

const penpotProxyPath = computed(
  () => health.value?.penpot?.proxyPath ?? String(config.public.penpotProxyPath ?? '')
)

const { embedBaseUrl: penpotBaseUrl, isProxied: penpotProxied } = usePenpotEmbedBase(
  penpotRemoteBase,
  penpotProxyPath
)

const designToolId = computed(() => health.value?.designTool.id ?? 'penpot')

/**
 * Route props hydrate the store; MCP canvas sync keeps the store (and URL)
 * aligned when the user navigates inside the cross-origin Penpot iframe.
 */
const routeWorkspace = computed<WorkspaceState>(() => ({
  teamId: props.routeTeamId ?? null,
  projectId: props.routeProjectId ?? null,
  fileId: props.routeFileId ?? null,
  pageId: props.routePageId ?? null
}))

watch(
  routeWorkspace,
  (ws) => {
    if (ws.fileId) storeWorkspace.value = { ...ws }
  },
  { immediate: true, deep: true }
)

const activeWorkspace = computed(() => (storeWorkspace.value.fileId ? storeWorkspace.value : routeWorkspace.value))

watch(storeWorkspace, () => syncRouteFromWorkspace(), { deep: true })

/**
 * Frozen boot URL for iframe src — set once; never rebind reactively.
 */
const bootPenpotUrl = ref('')

const { setIframeUrl } = useCurrentPenpotFile(bootPenpotUrl)

// Reference to the panel's exposed methods so we can drive the iframe
// without ever rebinding its src reactively (keep-alive).
const previewRef = ref<{
  navigateTo: (url: string) => void
  reload: () => void
} | null>(null)

// The last URL the iframe is known to be on — updated both when WE push a
// navigation AND when the iframe reports its own location (hash poll / MCP
// canvas sync). Keeping it in sync with reality is what stops the
// canvas → route → iframe feedback loop from reloading Penpot.
const lastPenpotNavUrl = ref('')
const suppressIframeLocationSync = ref(false)

function navigatePenpot(url: string, reason: PenpotNavReason) {
  const plan = planPenpotNavigation({ lastUrl: lastPenpotNavUrl.value }, { kind: reason, url })
  lastPenpotNavUrl.value = plan.lastUrl
  if (!plan.push) return
  recordPenpotNavigation(reason, url)
  suppressIframeLocationSync.value = true
  setIframeUrl(url)
  previewRef.value?.navigateTo(url)
  nextTick(() => {
    suppressIframeLocationSync.value = false
  })
}

/** Record where the iframe actually is — never navigates it. */
function recordIframeLocation(url: string) {
  if (!url) return
  const plan = planPenpotNavigation({ lastUrl: lastPenpotNavUrl.value }, { kind: 'iframe-report', url })
  lastPenpotNavUrl.value = plan.lastUrl
}

function onPenpotLocationChange(href: string) {
  if (suppressIframeLocationSync.value) return
  recordIframeLocation(href)
  applyIframeLocation(href)
}

function reloadPenpot() {
  previewRef.value?.reload()
}

const { pollNow: pollCanvasNow } = usePenpotCanvasSync({
  enabled: computed(() => isConfigured.value && designToolId.value === 'penpot'),
  onSync(response) {
    canvasConnected.value = response.connected
    if (!response.workspace) return
    applyCanvasContext(response.workspace)
    // The MCP plugin reports the iframe's REAL page; record it so the
    // route→iframe watcher treats the iframe as "already there" and never
    // re-pushes (which would reload Penpot and reset the canvas).
    if (penpotBaseUrl.value) {
      recordIframeLocation(buildRoutePenpotUrl(penpotBaseUrl.value, storeWorkspace.value) ?? '')
    }
  }
})

const { approveAll: approveAllMode } = useTandemApprovalMode()
const {
  enabled: stickToBottom,
  showJumpButton,
  scrollRef: chatScrollRef,
  scrollToBottom,
  enable: enableStickToBottom,
  updateScrollState,
  bindScrollElement
} = useChatStickToBottom()

function onJumpToBottom() {
  enableStickToBottom()
}

// Cached file metadata so the chat context has names, not just IDs.
const fileSummary = ref<DesignToolFileSummary | null>(null)

const fileId = computed(() => activeWorkspace.value.fileId)

const mcpTools = ref<string[]>([])
const checkingMcp = ref(false)

const showMcpBanner = computed(() =>
  isConfigured.value
  && designToolId.value === 'penpot'
  && Boolean(fileId.value)
  && !canvasConnected.value
)

async function recheckMcpConnection() {
  checkingMcp.value = true
  try {
    await pollCanvasNow()
    const header = toHeader()
    if (!header) return
    const result = await $fetch<{
      pluginConnected: boolean
      tools: string[]
      message: string
    }>('/api/designTool/mcp-test', {
      method: 'POST',
      headers: { 'x-tandem-session': header }
    })
    mcpTools.value = result.tools ?? []
    if (result.pluginConnected) {
      toast.add({
        title: 'MCP plugin connected',
        description: 'Canvas sync is active.',
        color: 'success',
        icon: 'i-lucide-check'
      })
    }
  } catch (err) {
    toast.add({
      title: 'MCP check failed',
      description: err instanceof Error ? err.message : undefined,
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  } finally {
    checkingMcp.value = false
  }
}

watch(showMcpBanner, (show) => {
  if (show) void recheckMcpConnection()
}, { immediate: true })

watch(
  [fileId, isConfigured],
  async ([id, configured]) => {
    if (!id || !configured) {
      if (!id) fileSummary.value = null
      return
    }
    try {
      fileSummary.value = await designTool.getFile(id)
    } catch (err) {
      // Silent: settings page surfaces auth errors
      console.warn('[tandem] get-file failed', err)
      fileSummary.value = null
    }
  },
  { immediate: true }
)

// ---------------------------------------------------------------------------
// Route ↔ iframe sync
// ---------------------------------------------------------------------------

/**
 * Drive the iframe from the Tandem route only — never from canvas MCP sync.
 * Canvas/hash updates the store + URL bar; they must not push the iframe back.
 */
watch(
  [routeWorkspace, penpotBaseUrl, () => previewRef.value],
  () => {
    const ws = routeWorkspace.value
    if (!previewRef.value || !penpotBaseUrl.value || !isWorkspaceReady(ws)) return

    const url = buildRoutePenpotUrl(penpotBaseUrl.value, ws)
    if (!url) return

    const reason: PenpotNavReason = bootPenpotUrl.value ? 'route' : 'boot'
    if (!bootPenpotUrl.value) bootPenpotUrl.value = url

    navigatePenpot(url, reason)
  },
  { immediate: true, deep: true }
)

/**
 * Legacy path: /workspace?file-id only (no team-id) — fetch metadata once.
 */
watch(
  [() => props.routeFileId, () => props.routeTeamId, isConfigured, penpotBaseUrl],
  async () => {
    if (!props.routeFileId || props.routeTeamId || !isConfigured.value || !penpotBaseUrl.value) return
    try {
      const summary = await designTool.getFile(props.routeFileId)
      fileSummary.value = summary
      const teamId = summary.teamId
      if (!teamId) return
      const targetPageId = props.routePageId ?? summary.pages[0]?.id ?? null
      const path = buildWorkspacePath({
        teamId,
        projectId: summary.projectId,
        fileId: summary.id,
        pageId: targetPageId
      })
      if (path) await router.replace(path)
    } catch (err) {
      console.warn('[tandem] hydrate from file-id only failed', err)
    }
  },
  { immediate: true }
)

const currentPage = computed(() => {
  const liveName = canvasContext.value?.pageName
  const pid = activeWorkspace.value.pageId
  if (liveName) return { id: pid, name: liveName }
  if (!pid) return null
  return fileSummary.value?.pages.find(p => p.id === pid) ?? null
})

const chatContext = computed(() => ({
  fileId: fileId.value,
  fileName: canvasContext.value?.fileName ?? fileSummary.value?.name ?? null,
  pageId: activeWorkspace.value.pageId,
  pageName: currentPage.value?.name ?? null,
  projectId: activeWorkspace.value.projectId,
  teamId: activeWorkspace.value.teamId,
  adapterId: designToolId.value,
  mcpAvailable: isConfigured.value,
  canvasPluginConnected: canvasConnected.value,
  selection: canvasContext.value?.selection ?? []
}))

// ---------------------------------------------------------------------------
// Chat (re-keyed when fileId changes)
// ---------------------------------------------------------------------------

const {
  input,
  messages,
  status,
  pendingApprovals,
  submit,
  approvePending,
  dismissPendingApprovals,
  stop,
  regenerate,
  deleteMessage,
  clearMessages
} = useTandemChat(fileId, chatContext, canvasContext, {
  pollCanvas: pollCanvasNow,
  approveAll: approveAllMode
})

watch(
  [messages, status],
  () => {
    if (stickToBottom.value) {
      nextTick(() => scrollToBottom())
    }
    nextTick(() => updateScrollState())
  },
  { deep: true }
)

function onClearConversation() {
  if (!messages.value.length) return
  clearMessages()
  toast.add({
    title: 'Conversation cleared',
    color: 'neutral',
    icon: 'i-lucide-trash'
  })
}

async function copyWithFeedback(text: string, successTitle: string, event?: Event) {
  if (!text) {
    toast.add({ title: 'Nothing to copy', color: 'neutral', icon: 'i-lucide-circle-alert' })
    return
  }
  const result = await copyFromMenu(text, event)
  if (result === 'failed') {
    toast.add({
      title: 'Copy failed',
      description: 'Clipboard blocked. Try again or use the browser copy shortcut.',
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
    return
  }
  toast.add({ title: successTitle, color: 'success', icon: 'i-lucide-check' })
}

async function copyMessage(message: UIMessage, event?: Event) {
  await copyWithFeedback(messageToPlainText(message), 'Copied to clipboard', event)
}

async function copyConversationPlain(event?: Event) {
  await copyWithFeedback(exportConversationPlain(messages.value), 'Conversation copied', event)
}

async function copyConversationJson(event?: Event) {
  try {
    const json = exportConversationOpenAI(messages.value, {
      model: llmModel.value || null,
      context: chatContext.value
    })
    await copyWithFeedback(json, 'OpenAI JSON copied', event)
  } catch (err) {
    toast.add({
      title: 'Copy failed',
      description: err instanceof Error ? err.message : 'Could not serialize conversation.',
      color: 'error',
      icon: 'i-lucide-circle-alert'
    })
  }
}

function messageMenu(message: UIMessage): DropdownMenuItem[][] {
  return [
    [
      {
        label: 'Copy',
        icon: 'i-lucide-copy',
        onSelect: (e: Event) => copyMessage(message, e)
      },
      {
        label: 'Delete',
        icon: 'i-lucide-trash',
        color: 'error',
        onSelect: () => deleteMessage(message.id)
      }
    ]
  ]
}

async function onSubmit() {
  if (!fileId.value) {
    toast.add({
      title: 'No design file in URL',
      description: 'Open a /workspace?team-id&file-id&page-id URL (or set defaults in .env).',
      color: 'warning',
      icon: 'i-lucide-circle-alert'
    })
    return
  }
  await submit()
}

function onStop() {
  stop()
}

function onReload() {
  regenerate()
}

// ---------------------------------------------------------------------------
// Page switcher (jumps the iframe to a different page in the current file)
// ---------------------------------------------------------------------------

const pageItems = computed<DropdownMenuItem[]>(() => {
  const ws = activeWorkspace.value
  if (!fileSummary.value || !ws.teamId || !ws.fileId) return []
  return fileSummary.value.pages.map(page => ({
    label: page.name,
    icon: page.id === ws.pageId ? 'i-lucide-check' : 'i-lucide-file',
    onSelect() {
      storeWorkspace.value = {
        ...ws,
        pageId: page.id
      }
    }
  }))
})

const userItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      label: 'Copy conversation',
      icon: 'i-lucide-copy',
      disabled: messages.value.length === 0,
      onSelect: (e: Event) => copyConversationPlain(e)
    },
    {
      label: 'Copy as OpenAI JSON',
      icon: 'i-lucide-braces',
      disabled: messages.value.length === 0,
      onSelect: (e: Event) => copyConversationJson(e)
    },
    {
      label: 'Clear conversation',
      icon: 'i-lucide-trash',
      disabled: messages.value.length === 0,
      onSelect: onClearConversation
    },
    {
      label: 'Settings',
      icon: 'i-lucide-settings',
      onSelect: () => openSettings()
    }
  ],
  [
    {
      label: 'Appearance',
      icon: 'i-lucide-sun-moon',
      children: [
        {
          label: 'Light',
          icon: 'i-lucide-sun',
          type: 'checkbox',
          checked: colorMode.value === 'light',
          onUpdateChecked(checked: boolean) {
            if (checked) colorMode.preference = 'light'
          },
          onSelect(e: Event) {
            e.preventDefault()
          }
        },
        {
          label: 'Dark',
          icon: 'i-lucide-moon',
          type: 'checkbox',
          checked: colorMode.value === 'dark',
          onUpdateChecked(checked: boolean) {
            if (checked) colorMode.preference = 'dark'
          },
          onSelect(e: Event) {
            e.preventDefault()
          }
        }
      ]
    }
  ]
])

const llmModel = computed(() => health.value?.llm.model ?? '')

// Surface lack of credentials with a one-time toast on mount
onMounted(() => {
  bindScrollElement(chatScrollRef.value)

  if (!isConfigured.value) {
    toast.add({
      title: 'Penpot not configured',
      description: 'Add your Penpot login in Settings to enable file/page tracking.',
      color: 'warning',
      icon: 'i-lucide-circle-alert'
    })
  }
})
</script>

<template>
  <div class="flex flex-1 min-h-0">
    <!-- Left rail: chat -->
    <aside class="flex w-104 min-h-0 shrink-0 flex-col overflow-hidden border-r border-default bg-elevated/25">
      <header
        class="flex h-(--ui-header-height) shrink-0 items-center justify-between gap-2 border-b border-default px-3"
      >
        <div class="flex min-w-0 items-center gap-2">
          <UIcon
            name="i-lucide-sparkles"
            class="size-4 shrink-0 text-primary"
          />
          <UDropdownMenu
            v-if="pageItems.length"
            :items="pageItems"
            :content="{ align: 'start', collisionPadding: 8 }"
          >
            <button
              type="button"
              class="min-w-0 rounded-md px-1 py-0.5 text-left transition outline-none hover:bg-elevated/80 focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="Switch page"
            >
              <p class="truncate text-sm font-medium text-highlighted">
                {{ canvasContext?.fileName ?? fileSummary?.name ?? 'Tandem' }}
              </p>
              <p class="truncate text-xs text-muted">
                <template v-if="currentPage">
                  Page · {{ currentPage.name }}
                  <UIcon
                    name="i-lucide-chevron-down"
                    class="ml-0.5 inline size-3 opacity-60"
                  />
                  <span v-if="canvasContext?.selection?.length"> · {{ canvasContext.selection.length }} selected </span>
                </template>
                <template v-else-if="fileId">
                  {{ canvasConnected ? 'Syncing canvas…' : 'File → MCP Server → Connect' }}
                </template>
                <template v-else>
                  {{ llmModel || 'Open a Penpot file to start' }}
                </template>
              </p>
            </button>
          </UDropdownMenu>
          <div
            v-else
            class="min-w-0"
          >
            <p class="truncate text-sm font-medium text-highlighted">
              {{ canvasContext?.fileName ?? fileSummary?.name ?? 'Tandem' }}
            </p>
            <p class="truncate text-xs text-muted">
              <template v-if="currentPage">
                Page · {{ currentPage.name }}
                <span v-if="canvasContext?.selection?.length"> · {{ canvasContext.selection.length }} selected </span>
              </template>
              <template v-else-if="fileId">
                {{ canvasConnected ? 'Syncing canvas…' : 'File → MCP Server → Connect' }}
              </template>
              <template v-else>
                {{ llmModel || 'Open a Penpot file to start' }}
              </template>
            </p>
          </div>
        </div>
        <div class="flex items-center gap-1">
          <UButton
            icon="i-lucide-refresh-ccw"
            color="neutral"
            variant="ghost"
            size="sm"
            aria-label="Reload Penpot"
            @click="reloadPenpot"
          />
          <UDropdownMenu
            :items="userItems"
            :content="{ align: 'end', collisionPadding: 8 }"
          >
            <UButton
              icon="i-lucide-more-horizontal"
              color="neutral"
              variant="ghost"
              size="sm"
              aria-label="Menu"
            />
          </UDropdownMenu>
        </div>
      </header>

      <ChatMcpConnectBanner
        v-if="showMcpBanner"
        :tools="mcpTools"
        :checking="checkingMcp"
        :proxied="penpotProxied"
        @recheck="recheckMcpConnection"
        @open-settings="openSettings"
      />

      <div class="relative min-h-0 flex-1">
        <div
          ref="chatScrollRef"
          class="h-full overflow-y-auto px-2"
        >
          <UChatMessages
            :messages="messages"
            :status="status"
            compact
            :should-auto-scroll="stickToBottom"
            :should-scroll-to-bottom="stickToBottom"
            :auto-scroll="false"
            :assistant="{ avatar: { icon: 'i-lucide-sparkles' } }"
            :user="{ side: 'right', variant: 'soft' }"
          >
            <template #actions="{ message }">
              <UDropdownMenu
                :items="messageMenu(message)"
                :content="{ align: 'end', collisionPadding: 8 }"
              >
                <UButton
                  icon="i-lucide-more-horizontal"
                  size="xs"
                  color="neutral"
                  variant="ghost"
                  aria-label="Message actions"
                />
              </UDropdownMenu>
            </template>

            <template #content="{ message }">
              <template
                v-for="(part, index) in message.parts"
                :key="`${message.id}-${part.type}-${index}`"
              >
                <UChatReasoning
                  v-if="isReasoningUIPart(part)"
                  :text="part.text"
                  :streaming="isPartStreaming(part)"
                >
                  <ChatMarkdown
                    :markdown="part.text"
                    :streaming="isPartStreaming(part)"
                    class="*:first:mt-0 *:last:mb-0 text-sm/6"
                  />
                </UChatReasoning>

                <UChatTool
                  v-else-if="isToolUIPart(part)"
                  :text="getToolName(part)"
                  :streaming="isToolStreaming(part)"
                />

                <template v-else-if="isTextUIPart(part)">
                  <ChatMarkdown
                    v-if="message.role === 'assistant'"
                    :markdown="part.text"
                    :streaming="isPartStreaming(part)"
                    class="*:first:mt-0 *:last:mb-0 text-sm/6"
                  />
                  <p
                    v-else
                    class="whitespace-pre-wrap text-sm/6"
                  >
                    {{ part.text }}
                  </p>
                </template>
              </template>
            </template>
          </UChatMessages>
        </div>

        <Transition
          enter-active-class="transition duration-200 ease-out"
          enter-from-class="translate-y-2 opacity-0"
          enter-to-class="translate-y-0 opacity-100"
          leave-active-class="transition duration-150 ease-in"
          leave-from-class="translate-y-0 opacity-100"
          leave-to-class="translate-y-2 opacity-0"
        >
          <div
            v-if="showJumpButton"
            class="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center"
          >
            <UButton
              icon="i-lucide-arrow-down"
              color="neutral"
              variant="outline"
              size="sm"
              square
              class="pointer-events-auto rounded-full bg-default shadow-md ring-1 ring-default"
              aria-label="Scroll to latest messages"
              @click="onJumpToBottom"
            />
          </div>
        </Transition>
      </div>

      <div class="shrink-0 space-y-2 border-t border-default p-2">
        <ChatApprovalBanner
          v-if="pendingApprovals.length && !approveAllMode"
          :actions="pendingApprovals"
          :busy="status === 'submitted' || status === 'streaming'"
          @approve="approvePending"
          @dismiss="dismissPendingApprovals"
        />

        <ChatInputComposer
          v-model="input"
          v-model:approve-all="approveAllMode"
          :status="status"
          :placeholder="fileId ? 'Describe a change… (@selected, /selected)' : 'Open a Penpot file to start chatting…'"
          :disabled="!fileId"
          @submit="onSubmit"
          @stop="onStop"
          @reload="onReload"
        />
      </div>
    </aside>

    <!-- Right: full Penpot iframe -->
    <main class="flex flex-1 min-h-0 flex-col p-2">
      <PenpotPreviewPanel
        ref="previewRef"
        :initial-url="bootPenpotUrl"
        :base-url="penpotBaseUrl"
        @location-change="onPenpotLocationChange"
      />
    </main>

    <!--
      Settings is a slideover OVER the workspace, not a route. This keeps the
      Penpot canvas (and its live MCP plugin connection) mounted while the user
      edits credentials — tearing the iframe down would drop MCP.
    -->
    <USlideover
      v-model:open="settingsOpen"
      title="Settings"
      description="User-specific configuration. The LLM is fixed by the server admin."
      :ui="{ content: 'max-w-2xl' }"
    >
      <template #body>
        <SettingsPanel @reload-canvas="reloadPenpot" />
      </template>
    </USlideover>
  </div>
</template>
