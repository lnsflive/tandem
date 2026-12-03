/**
 * Tandem plugin UI — runs inside the Penpot plugin iframe.
 *
 * Has no `penpot` global. Talks to the sandbox via window messages and to the
 * user's LLM via fetch. The LLM is told it can call one tool, `penpot_exec`,
 * which we relay to the sandbox; the sandbox runs it against the live API.
 */

import { renderMessage, renderContext, type ChatMessage } from './render'
import { runChatTurn, type LlmConfig } from './chat'

type IncomingMessage =
  | { type: 'tandem:context'; payload: ContextSnapshot }
  | { type: 'tandem:exec-result'; id: string; ok: boolean; result?: unknown; error?: string }

export interface ContextSnapshot {
  fileId: string | null
  fileName: string | null
  pageId: string | null
  pageName: string | null
  selection: Array<{
    id: string
    name: string | null
    type: string | null
    x: number | null
    y: number | null
    width: number | null
    height: number | null
  }>
}

const SETTINGS_KEY = 'tandem.plugin.settings'

const messagesEl = document.getElementById('messages') as HTMLElement
const contextEl = document.getElementById('context') as HTMLElement
const inputEl = document.getElementById('input') as HTMLTextAreaElement
const sendBtn = document.getElementById('send') as HTMLButtonElement
const composerEl = document.getElementById('composer') as HTMLFormElement
const settingsToggle = document.getElementById('settings-toggle') as HTMLButtonElement
const settingsPanel = document.getElementById('settings-panel') as HTMLElement
const settingsSave = document.getElementById('settings-save') as HTMLButtonElement
const llmUrlEl = document.getElementById('llm-url') as HTMLInputElement
const llmModelEl = document.getElementById('llm-model') as HTMLInputElement
const llmKeyEl = document.getElementById('llm-key') as HTMLInputElement

let context: ContextSnapshot | null = null
const conversation: ChatMessage[] = []
const pendingExecs = new Map<string, (msg: IncomingMessage & { type: 'tandem:exec-result' }) => void>()

// --- settings ---------------------------------------------------------------

function loadSettings(): LlmConfig {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { baseUrl: '', model: '', apiKey: '' }
    return JSON.parse(raw) as LlmConfig
  } catch {
    return { baseUrl: '', model: '', apiKey: '' }
  }
}

function saveSettings(cfg: LlmConfig) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(cfg))
}

function applySettingsToForm(cfg: LlmConfig) {
  llmUrlEl.value = cfg.baseUrl
  llmModelEl.value = cfg.model
  llmKeyEl.value = cfg.apiKey ?? ''
}

let llmConfig = loadSettings()
applySettingsToForm(llmConfig)

settingsToggle.addEventListener('click', () => {
  settingsPanel.hidden = !settingsPanel.hidden
})

settingsSave.addEventListener('click', () => {
  llmConfig = {
    baseUrl: llmUrlEl.value.trim().replace(/\/$/, ''),
    model: llmModelEl.value.trim(),
    apiKey: llmKeyEl.value.trim() || undefined
  }
  saveSettings(llmConfig)
  settingsPanel.hidden = true
  pushSystemMessage('Settings saved.')
})

if (!llmConfig.baseUrl || !llmConfig.model) {
  settingsPanel.hidden = false
}

// --- bridge -----------------------------------------------------------------

function sendToPlugin(msg: unknown) {
  parent.postMessage(msg, '*')
}

function execInPenpot(code: string): Promise<unknown> {
  const id = crypto.randomUUID()
  return new Promise((resolve, reject) => {
    pendingExecs.set(id, (msg) => {
      if (msg.ok) resolve(msg.result)
      else reject(new Error(msg.error ?? 'penpot_exec failed'))
    })
    sendToPlugin({ type: 'tandem:exec', id, code })
  })
}

window.addEventListener('message', (event) => {
  const msg = event.data as IncomingMessage | null
  if (!msg || typeof msg !== 'object' || typeof (msg as { type?: unknown }).type !== 'string') return

  if (msg.type === 'tandem:context') {
    context = msg.payload
    contextEl.innerHTML = renderContext(context)
    return
  }

  if (msg.type === 'tandem:exec-result') {
    const cb = pendingExecs.get(msg.id)
    if (!cb) return
    pendingExecs.delete(msg.id)
    cb(msg)
  }
})

sendToPlugin({ type: 'tandem:context-request' })

// --- chat -------------------------------------------------------------------

function appendMessage(message: ChatMessage) {
  conversation.push(message)
  const el = document.createElement('div')
  el.className = `msg ${message.role}`
  el.innerHTML = renderMessage(message)
  messagesEl.appendChild(el)
  messagesEl.scrollTop = messagesEl.scrollHeight
}

function pushSystemMessage(text: string) {
  const el = document.createElement('div')
  el.className = 'msg tool'
  el.textContent = text
  messagesEl.appendChild(el)
  messagesEl.scrollTop = messagesEl.scrollHeight
}

async function submit() {
  const text = inputEl.value.trim()
  if (!text) return
  if (!llmConfig.baseUrl || !llmConfig.model) {
    pushSystemMessage('Set LLM base URL + model in settings first.')
    settingsPanel.hidden = false
    return
  }

  inputEl.value = ''
  inputEl.disabled = true
  sendBtn.disabled = true
  appendMessage({ role: 'user', content: text })

  try {
    const reply = await runChatTurn({
      config: llmConfig,
      conversation,
      context,
      execInPenpot,
      onToolCall: (call) => {
        const el = document.createElement('div')
        el.className = 'msg tool'
        el.textContent = `→ penpot_exec\n${call.code}`
        messagesEl.appendChild(el)
        messagesEl.scrollTop = messagesEl.scrollHeight
      },
      onToolResult: (call, result) => {
        const el = document.createElement('div')
        el.className = 'msg tool'
        el.textContent = call.ok
          ? `✓ result\n${JSON.stringify(result, null, 2)}`
          : `✗ ${call.error}`
        messagesEl.appendChild(el)
        messagesEl.scrollTop = messagesEl.scrollHeight
      }
    })
    appendMessage({ role: 'assistant', content: reply })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    appendMessage({ role: 'error', content: message })
  } finally {
    inputEl.disabled = false
    sendBtn.disabled = false
    inputEl.focus()
  }
}

composerEl.addEventListener('submit', (e) => {
  e.preventDefault()
  void submit()
})

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    void submit()
  }
})
