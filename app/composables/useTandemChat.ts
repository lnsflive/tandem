import { Chat } from '@ai-sdk/vue'
import { DefaultChatTransport, type ChatStatus, type UIMessage } from 'ai'
import type { Ref, WatchStopHandle } from 'vue'
import type { PenpotCanvasContext } from '~/types/tandem'

export interface TandemChatContext {
  fileId: string | null
  fileName?: string | null
  pageId: string | null
  pageName?: string | null
  projectId?: string | null
  teamId?: string | null
  adapterId?: string | null
  mcpAvailable?: boolean
  canvasPluginConnected?: boolean
  selection?: PenpotCanvasContext['selection']
}

const DEFAULT_SESSION = 'no-file'
const PERSIST_DEBOUNCE_MS = 250
const PENDING_HEADER = 'x-tandem-pending-approvals'

function expandChatAliases(text: string, canvas: PenpotCanvasContext | null): string {
  if (!/@selected|\/selected\b/.test(text)) return text
  const sel = canvas?.selection ?? []
  const replacement = sel.length
    ? sel.map(s =>
        `${s.name ?? 'shape'} [id=${s.id}${s.type ? `, type=${s.type}` : ''}${s.width != null ? `, ${s.width}×${s.height}` : ''}]`
      ).join(', ')
    : '(nothing selected on canvas)'
  return text.replace(/@selected/g, replacement).replace(/\/selected\b/g, replacement)
}

function readPendingApprovals(response: Response): string[] {
  const raw = response.headers.get(PENDING_HEADER)
  if (!raw) return []
  return raw.split(',').map(s => s.trim()).filter(Boolean)
}

/**
 * Chat composable keyed by design-tool file id. Switching files swaps
 * the underlying chat instance so each file gets its own thread, while
 * a shared `context` ref is sent with every request so the agent
 * always knows what page is currently open.
 */
export function useTandemChat(
  fileId: Ref<string | null>,
  context: Ref<TandemChatContext>,
  canvasContext: Ref<PenpotCanvasContext | null> = ref(null),
  options: {
    pollCanvas?: () => Promise<void>
    approveAll?: Ref<boolean>
  } = {}
) {
  const toast = useToast()
  const store = useChatStore()
  const { toHeader } = useDesignToolCredentials()

  const input = ref('')
  const chatInstance = shallowRef<Chat<UIMessage> | null>(null)
  const messages = ref<UIMessage[]>([])
  const status = ref<ChatStatus>('ready')
  const error = ref<Error | null>(null)
  const pendingApprovals = ref<string[]>([])
  const oneShotApprovedActions = ref<string[]>([])

  let stopMessagesWatch: WatchStopHandle | null = null
  let persistTimer: ReturnType<typeof setTimeout> | null = null
  let activeThreadId = DEFAULT_SESSION

  function setChatStatus(next: ChatStatus) {
    status.value = next
  }

  function schedulePersist(threadId: string, snapshot: UIMessage[]) {
    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      store.save(threadId, snapshot)
      persistTimer = null
    }, PERSIST_DEBOUNCE_MS)
  }

  function chatBody(extra: Record<string, unknown> = {}) {
    const autoApproveAll = options.approveAll?.value ?? true
    return {
      context: context.value,
      autoApproveAll,
      approvedActions: oneShotApprovedActions.value.length
        ? oneShotApprovedActions.value
        : undefined,
      ...extra
    }
  }

  function createChat(sessionId: string) {
    stopMessagesWatch?.()
    if (persistTimer) {
      clearTimeout(persistTimer)
      persistTimer = null
    }

    activeThreadId = sessionId
    const initialMessages = store.load(sessionId)

    const chat = new Chat({
      id: sessionId,
      messages: initialMessages,
      transport: new DefaultChatTransport<UIMessage>({
        api: `/api/sessions/${sessionId}/chat`,
        headers: (): Record<string, string> => {
          const session = toHeader()
          return session ? { 'x-tandem-session': session } : {}
        },
        body: () => chatBody(),
        fetch: async (input, init) => {
          const response = await fetch(input, init)
          const pending = readPendingApprovals(response)
          if (options.approveAll?.value === true || !pending.length) {
            pendingApprovals.value = []
          } else {
            pendingApprovals.value = pending
          }
          return response
        }
      }),
      onError(err) {
        error.value = err
        setChatStatus('error')
        toast.add({
          title: 'Chat error',
          description: err.message,
          color: 'error',
          icon: 'i-lucide-circle-alert'
        })
      },
      onData() {
        setChatStatus('streaming')
      },
      onFinish() {
        setChatStatus('ready')
        oneShotApprovedActions.value = []
        if (persistTimer) clearTimeout(persistTimer)
        persistTimer = null
        store.save(activeThreadId, chat.messages)
      }
    })

    chatInstance.value = chat
    messages.value = chat.messages

    stopMessagesWatch = watch(
      () => chat.messages,
      (msgs) => {
        messages.value = msgs
        schedulePersist(activeThreadId, [...msgs])
      },
      { deep: true, immediate: true }
    )

    setChatStatus(chat.status)
    return chat
  }

  watch(
    fileId,
    (id) => {
      const sessionId = id ?? DEFAULT_SESSION
      pendingApprovals.value = []
      createChat(sessionId)
    },
    { immediate: true }
  )

  onScopeDispose(() => {
    stopMessagesWatch?.()
    if (persistTimer) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
  })

  async function submit(text?: string) {
    await options.pollCanvas?.()

    const raw = text ?? input.value.trim()
    const msg = expandChatAliases(raw, canvasContext.value)
    const chat = chatInstance.value
    if (!msg || !chat) return

    input.value = ''
    pendingApprovals.value = []
    setChatStatus('submitted')

    chat.messages = [
      ...chat.messages,
      {
        id: crypto.randomUUID(),
        role: 'user',
        parts: [{ type: 'text', text: msg }]
      } as UIMessage
    ]

    await chat.sendMessage()
  }

  async function approvePending(actions?: string[]) {
    const chat = chatInstance.value
    const toApprove = actions ?? pendingApprovals.value
    if (!chat || !toApprove.length) return

    oneShotApprovedActions.value = toApprove
    pendingApprovals.value = []
    setChatStatus('submitted')

    await chat.sendMessage(undefined, {
      body: chatBody({ approvedActions: toApprove })
    })
  }

  function dismissPendingApprovals() {
    pendingApprovals.value = []
  }

  function stop() {
    chatInstance.value?.stop()
    setChatStatus('ready')
  }

  function regenerate() {
    pendingApprovals.value = []
    setChatStatus('submitted')
    chatInstance.value?.regenerate()
  }

  function deleteMessage(messageId: string) {
    const chat = chatInstance.value
    if (!chat) return
    chat.messages = chat.messages.filter(m => m.id !== messageId)
  }

  function clearMessages() {
    const chat = chatInstance.value
    if (!chat) return
    chat.messages = []
    pendingApprovals.value = []
    if (persistTimer) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    store.clear(activeThreadId)
  }

  return {
    input,
    messages,
    status,
    error,
    pendingApprovals,
    submit,
    approvePending,
    dismissPendingApprovals,
    stop,
    regenerate,
    deleteMessage,
    clearMessages
  }
}
