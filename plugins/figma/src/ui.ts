/**
 * Tandem plugin UI — runs inside the Figma plugin iframe.
 *
 * Has no `figma` global. Talks to the sandbox via pluginMessage envelopes and
 * to the user's LLM via fetch.
 */

import './ui.css'
import { renderMessage, renderContext, type ChatMessage } from './render'
import { checkConnection, discoverModels, runChatTurn, type LlmConfig, type ModelInfo, type TokenUsage } from './chat'
import { COMMAND_HELP, commandName, normalizeBaseUrl, summarizeSelection } from './commands'
import {
  activitySummary,
  clampNumber,
  collapseRepeatedParagraphs,
  contextUsagePercent,
  DEFAULT_MAX_TOKENS,
  DEFAULT_REQUEST_TIMEOUT_MS,
  DEFAULT_TEMPERATURE,
  estimateTokens,
  resolveApprovalMode,
  type SavedApprovalSettings,
  type RunOutcome
} from './ui-state'

/** Injected at build time from the repo-root .env (see vite.config.ts). */
declare const __TANDEM_LLM_DEFAULTS__: { baseUrl: string; model: string; apiKey: string }

type IncomingMessage =
  | { type: 'tandem:context'; payload: ContextSnapshot }
  | { type: 'tandem:exec-result'; id: string; ok: boolean; result?: unknown; error?: string }
  | { type: 'tandem:settings'; payload: (Partial<LlmConfig> & SavedApprovalSettings) | null }
  | { type: 'tandem:settings-saved'; ok: boolean; error?: string }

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
const modelOptionsEl = document.getElementById('model-options') as HTMLDataListElement
const discoverModelsBtn = document.getElementById('discover-models') as HTMLButtonElement
const testConnectionBtn = document.getElementById('test-connection') as HTMLButtonElement
const connectionStatusEl = document.getElementById('connection-status') as HTMLElement
const requestTimeoutEl = document.getElementById('request-timeout') as HTMLInputElement
const maxTokensEl = document.getElementById('max-tokens') as HTMLInputElement
const temperatureEl = document.getElementById('temperature') as HTMLInputElement
const resizeHandle = document.getElementById('resize-handle') as HTMLElement | null
const statusEl = document.getElementById('run-status') as HTMLElement
const contextUsageEl = document.getElementById('context-usage') as HTMLElement
const stopBtn = document.getElementById('stop') as HTMLButtonElement
const clearBtn = document.getElementById('clear') as HTMLButtonElement
const approvalCheckbox = document.getElementById('require-approval') as HTMLInputElement
const approvalBanner = document.getElementById('approval-banner') as HTMLElement
const approvalCode = document.getElementById('approval-code') as HTMLElement
const approvalAllow = document.getElementById('approval-allow') as HTMLButtonElement
const approvalDeny = document.getElementById('approval-deny') as HTMLButtonElement

let context: ContextSnapshot | null = null
const conversation: ChatMessage[] = []
const pendingExecs = new Map<string, (msg: IncomingMessage & { type: 'tandem:exec-result' }) => void>()
interface QueuedPrompt {
  text: string
  element: HTMLElement
}
const queuedPrompts: QueuedPrompt[] = []
let running = false
let activeController: AbortController | null = null
let settingsLoaded = false
let settingsSaveResolve: ((message?: string) => void) | null = null
let approvalResolve: ((allowed: boolean) => void) | null = null
let legacySettingsMigrating = false
let conversationGeneration = 0
let discoveredModels: ModelInfo[] = []
let maxModelLen: number | undefined
let lastUsage: TokenUsage | undefined
let runStartedAt = 0
let runPhase = 'Working'
let elapsedTimer: ReturnType<typeof setInterval> | null = null

/** Explicit non-secret deployment defaults; fall back to empty if not injected. */
const DEFAULTS: LlmConfig = (() => {
  try {
    return {
      baseUrl: (__TANDEM_LLM_DEFAULTS__.baseUrl || '').replace(/\/$/, ''),
      model: __TANDEM_LLM_DEFAULTS__.model || '',
      apiKey: __TANDEM_LLM_DEFAULTS__.apiKey || '',
      requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS,
      maxTokens: DEFAULT_MAX_TOKENS,
      temperature: DEFAULT_TEMPERATURE
    }
  } catch {
    return { baseUrl: '', model: '', apiKey: '', requestTimeoutMs: DEFAULT_REQUEST_TIMEOUT_MS, maxTokens: DEFAULT_MAX_TOKENS, temperature: DEFAULT_TEMPERATURE }
  }
})()

function mergeSettings(saved?: (Partial<LlmConfig> & SavedApprovalSettings) | null): LlmConfig {
  return {
    baseUrl: normalizeBaseUrl(saved?.baseUrl || DEFAULTS.baseUrl),
    model: saved?.model || DEFAULTS.model,
    apiKey: saved?.apiKey || undefined,
    approvalMode: resolveApprovalMode(saved),
    requestTimeoutMs: clampNumber(saved?.requestTimeoutMs, DEFAULT_REQUEST_TIMEOUT_MS, 60_000, 3_600_000),
    maxTokens: clampNumber(saved?.maxTokens, DEFAULT_MAX_TOKENS, 64, 131_072),
    temperature: clampNumber(saved?.temperature, DEFAULT_TEMPERATURE, 0, 2)
  }
}

function applySettingsToForm(cfg: LlmConfig) {
  llmUrlEl.value = cfg.baseUrl
  llmModelEl.value = cfg.model
  llmKeyEl.value = cfg.apiKey ?? ''
  approvalCheckbox.checked = cfg.approvalMode === 'ask'
  requestTimeoutEl.value = String((cfg.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS) / 60_000)
  maxTokensEl.value = String(cfg.maxTokens ?? DEFAULT_MAX_TOKENS)
  temperatureEl.value = String(cfg.temperature ?? DEFAULT_TEMPERATURE)
}

let llmConfig = mergeSettings()
applySettingsToForm(llmConfig)

settingsToggle.addEventListener('click', () => {
  settingsPanel.hidden = !settingsPanel.hidden
  if (!settingsPanel.hidden && llmUrlEl.value.trim()) void refreshModels(false)
})

function configFromForm(): LlmConfig {
  return {
    baseUrl: normalizeBaseUrl(llmUrlEl.value),
    model: llmModelEl.value.trim(),
    apiKey: llmKeyEl.value.trim() || undefined,
    approvalMode: approvalCheckbox.checked ? 'ask' : 'allow',
    requestTimeoutMs: clampNumber(Number(requestTimeoutEl.value) * 60_000, DEFAULT_REQUEST_TIMEOUT_MS, 60_000, 3_600_000),
    maxTokens: clampNumber(maxTokensEl.value, DEFAULT_MAX_TOKENS, 64, 131_072),
    temperature: clampNumber(temperatureEl.value, DEFAULT_TEMPERATURE, 0, 2)
  }
}

settingsSave.addEventListener('click', async () => {
  llmConfig = configFromForm()
  settingsSave.disabled = true
  const error = await saveSettings(llmConfig)
  settingsSave.disabled = false
  if (error) pushSystemMessage(`Could not save settings: ${error}`)
  else {
    settingsPanel.hidden = true
    pushSystemMessage('Settings saved on this device.')
  }
})

function selectModelContext() {
  maxModelLen = discoveredModels.find(model => model.id === llmModelEl.value.trim())?.maxModelLen
  updateContextUsage(lastUsage?.promptTokens)
}

async function refreshModels(announce = true): Promise<ModelInfo[]> {
  const config = configFromForm()
  if (!config.baseUrl) throw new Error('Enter an OpenAI-compatible base URL first.')
  discoverModelsBtn.disabled = true
  if (announce) connectionStatusEl.textContent = 'Discovering models…'
  try {
    discoveredModels = await discoverModels(config)
    modelOptionsEl.replaceChildren(...discoveredModels.map((model) => {
      const option = document.createElement('option')
      option.value = model.id
      option.label = model.maxModelLen ? `${model.id} · ${model.maxModelLen.toLocaleString()} tokens` : model.id
      return option
    }))
    const savedModelAvailable = discoveredModels.some(model => model.id === llmModelEl.value.trim())
    if (discoveredModels.length === 1 && !savedModelAvailable) {
      llmModelEl.value = discoveredModels[0].id
      if (settingsLoaded) {
        llmConfig = { ...config, model: discoveredModels[0].id }
        sendToPlugin({ type: 'tandem:settings-set', payload: llmConfig })
      }
      connectionStatusEl.textContent = `Saved model unavailable; selected ${discoveredModels[0].id}.`
    } else if (discoveredModels.length > 1 && llmModelEl.value.trim() && !savedModelAvailable) {
      connectionStatusEl.textContent = `Saved model “${llmModelEl.value.trim()}” is not available. Choose another model.`
    }
    selectModelContext()
    if (announce && (savedModelAvailable || !llmModelEl.value.trim())) connectionStatusEl.textContent = discoveredModels.length
      ? `Found ${discoveredModels.length} model${discoveredModels.length === 1 ? '' : 's'}.`
      : 'Connected, but the endpoint returned no models.'
    return discoveredModels
  } catch (err) {
    if (announce) connectionStatusEl.textContent = err instanceof Error ? err.message : String(err)
    throw err
  } finally {
    discoverModelsBtn.disabled = false
  }
}

discoverModelsBtn.addEventListener('click', () => { void refreshModels().catch(() => {}) })
llmModelEl.addEventListener('change', selectModelContext)
llmUrlEl.addEventListener('change', () => { void refreshModels(false).catch(() => {}) })

testConnectionBtn.addEventListener('click', async () => {
  const config = configFromForm()
  if (!config.baseUrl || !config.model) {
    connectionStatusEl.textContent = 'Enter an endpoint and model first.'
    return
  }
  testConnectionBtn.disabled = true
  discoverModelsBtn.disabled = true
  const started = Date.now()
  const ticker = setInterval(() => {
    const elapsed = formatElapsed(Date.now() - started)
    const step = connectionStatusEl.dataset.step ?? 'Testing connection'
    connectionStatusEl.textContent = `${step} · ${elapsed}`
  }, 1000)
  try {
    const result = await checkConnection(config, (step) => {
      connectionStatusEl.dataset.step = step.replace(/…$/, '')
      connectionStatusEl.textContent = step
    })
    discoveredModels = result.models
    selectModelContext()
    connectionStatusEl.textContent = `Passed · completion ${formatElapsed(result.completionMs)} · tool ${formatElapsed(result.toolCallMs)} · final ${formatElapsed(result.finalResponseMs)}`
  } catch (err) {
    connectionStatusEl.textContent = err instanceof Error ? err.message : String(err)
  } finally {
    clearInterval(ticker)
    delete connectionStatusEl.dataset.step
    testConnectionBtn.disabled = false
    discoverModelsBtn.disabled = false
  }
})

// Only force the panel open when we have no usable config at all.
function sendToPlugin(msg: unknown) {
  parent.postMessage({ pluginMessage: msg }, '*')
}

function saveSettings(config: LlmConfig): Promise<string | undefined> {
  return new Promise((resolve) => {
    settingsSaveResolve = resolve
    sendToPlugin({ type: 'tandem:settings-set', payload: config })
  })
}

let idCounter = 0
function genId(): string {
  // Figma's plugin iframe is a sandboxed (non-secure) context where
  // crypto.randomUUID is unavailable, so use a local fallback.
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  idCounter += 1
  return `exec-${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 8)}`
}

function execInFigma(code: string): Promise<unknown> {
  const id = genId()
  return new Promise((resolve, reject) => {
    pendingExecs.set(id, (msg) => {
      if (msg.ok) resolve(msg.result)
      else reject(new Error(msg.error ?? 'figma_exec failed'))
    })
    sendToPlugin({ type: 'tandem:exec', id, code })
  })
}

window.onmessage = (event) => {
  const msg = event.data.pluginMessage as IncomingMessage | undefined
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return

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
    return
  }

  if (msg.type === 'tandem:settings') {
    let saved = msg.payload
    if (!saved) {
      try {
        const raw = localStorage.getItem('tandem.plugin.settings')
        if (raw) {
          saved = JSON.parse(raw) as Partial<LlmConfig> & SavedApprovalSettings
          legacySettingsMigrating = true
          sendToPlugin({ type: 'tandem:settings-set', payload: mergeSettings(saved) })
        }
      } catch {
        // Ignore unavailable or malformed legacy iframe storage.
      }
    }
    llmConfig = mergeSettings(saved)
    applySettingsToForm(llmConfig)
    settingsLoaded = true
    if (!llmConfig.baseUrl || !llmConfig.model) settingsPanel.hidden = false
    if (llmConfig.baseUrl) void refreshModels(false).catch(() => {})
    return
  }

  if (msg.type === 'tandem:settings-saved') {
    if (legacySettingsMigrating) {
      if (msg.ok) {
        try { localStorage.removeItem('tandem.plugin.settings') } catch { /* keep going */ }
      }
      legacySettingsMigrating = false
    }
    settingsSaveResolve?.(msg.ok ? undefined : (msg.error ?? 'Unknown storage error'))
    settingsSaveResolve = null
  }
}

sendToPlugin({ type: 'tandem:context-request' })
sendToPlugin({ type: 'tandem:settings-get' })

function renderChatMessage(message: ChatMessage): HTMLElement {
  const el = document.createElement('div')
  el.className = `msg ${message.role}`
  el.innerHTML = renderMessage(message)
  messagesEl.appendChild(el)
  messagesEl.scrollTop = messagesEl.scrollHeight
  return el
}

function appendMessage(message: ChatMessage) {
  conversation.push(message)
  renderChatMessage(message)
}

function pushSystemMessage(text: string) {
  const el = document.createElement('div')
  el.className = 'msg tool'
  el.textContent = text
  messagesEl.appendChild(el)
  messagesEl.scrollTop = messagesEl.scrollHeight
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return minutes ? `${minutes}m ${String(seconds).padStart(2, '0')}s` : `${seconds}s`
}

function updateContextUsage(promptTokens?: number, estimated = false) {
  const tokens = promptTokens ?? estimateTokens(conversation.map(message => message.content).join('\n'))
  const percent = contextUsagePercent(tokens, maxModelLen, llmConfig.maxTokens)
  contextUsageEl.className = percent != null && percent >= 85 ? 'danger' : percent != null && percent >= 75 ? 'warn' : ''
  contextUsageEl.textContent = percent == null ? '' : `· Context ${estimated || promptTokens == null ? '~' : ''}${percent}%`
  contextUsageEl.title = maxModelLen
    ? `${tokens.toLocaleString()} prompt tokens of ${maxModelLen.toLocaleString()}, with ${(llmConfig.maxTokens ?? DEFAULT_MAX_TOKENS).toLocaleString()} reserved for output`
    : ''
}

function updateRunState(message?: string) {
  const queued = queuedPrompts.length
  const elapsed = running && runStartedAt ? ` · ${formatElapsed(Date.now() - runStartedAt)}` : ''
  statusEl.textContent = message ?? (running ? `${runPhase}${elapsed}${queued ? ` · ${queued} queued` : ''}` : (queued ? `${queued} queued` : 'Ready'))
  statusEl.dataset.running = running ? 'true' : 'false'
  stopBtn.hidden = !running
  sendBtn.textContent = running ? 'Queue' : 'Send'
}

function setRunPhase(phase: string) {
  runPhase = phase
  updateRunState()
}

function startElapsedTimer() {
  runStartedAt = Date.now()
  if (elapsedTimer) clearInterval(elapsedTimer)
  elapsedTimer = setInterval(() => updateRunState(), 1000)
}

function stopElapsedTimer() {
  if (elapsedTimer) clearInterval(elapsedTimer)
  elapsedTimer = null
  runStartedAt = 0
}

function compactConversationIfNeeded(promptTokens?: number): boolean {
  const percent = contextUsagePercent(promptTokens ?? estimateTokens(conversation.map(message => message.content).join('\n')), maxModelLen, llmConfig.maxTokens)
  if (percent == null || percent < 85 || conversation.length <= 6) return false
  const keepCount = 6
  const older = conversation.splice(0, conversation.length - keepCount)
  const summary = older.map(message => `${message.role}: ${message.content.slice(0, 1200)}`).join('\n').slice(0, 12_000)
  conversation.unshift({
    role: 'system',
    content: `[Earlier conversation compacted to stay within the context limit]\n${summary}`
  })
  pushSystemMessage('Older context summarized to stay within the model limit.')
  updateContextUsage(undefined, true)
  return true
}

function clearConversation() {
  queuedPrompts.length = 0
  resolveApproval(false)
  activeController?.abort()
  conversationGeneration += 1
  conversation.length = 0
  lastUsage = undefined
  updateContextUsage()
  messagesEl.replaceChildren()
  pushSystemMessage('Started a new conversation.')
}

function handleLocalCommand(text: string): boolean {
  const name = commandName(text)
  if (!name) return false
  if (name === 'help') pushSystemMessage(COMMAND_HELP)
  else if (name === 'selection' || name === 'selected' || name === 'inspect') {
    pushSystemMessage(context ? summarizeSelection(context.selection) : 'Canvas context is not available yet.')
  } else if (name === 'clear' || name === 'new') clearConversation()
  else if (name === 'stop') stopActiveRun()
  else if (name === 'model') pushSystemMessage(`${llmConfig.model || '(no model)'}\n${llmConfig.baseUrl || '(no endpoint)'}`)
  else return false
  return true
}

function stopActiveRun() {
  if (!running || !activeController) {
    updateRunState()
    pushSystemMessage('Nothing is running.')
    return
  }
  for (const prompt of queuedPrompts) {
    prompt.element.classList.remove('queued')
    prompt.element.classList.add('cancelled')
  }
  queuedPrompts.length = 0
  resolveApproval(false)
  activeController.abort()
  updateRunState('Stopping…')
}

function resolveApproval(allowed: boolean) {
  approvalBanner.hidden = true
  approvalResolve?.(allowed)
  approvalResolve = null
}

function requestApproval(code: string): Promise<boolean> {
  approvalCode.textContent = code.slice(0, 500)
  approvalBanner.hidden = false
  return new Promise(resolve => { approvalResolve = resolve })
}

function createActivity() {
  const details = document.createElement('details')
  details.className = 'activity'
  const summary = document.createElement('summary')
  summary.textContent = 'Working…'
  const body = document.createElement('pre')
  details.append(summary, body)
  messagesEl.appendChild(details)
  let actionCount = 0
  let failedActionCount = 0
  return {
    call(code: string) {
      actionCount += 1
      summary.textContent = `Working… · ${actionCount} Figma action${actionCount === 1 ? '' : 's'}`
      body.textContent += `${body.textContent ? '\n\n' : ''}figma_exec\n${code}`
    },
    result(ok: boolean, result: unknown) {
      if (!ok) failedActionCount += 1
      body.textContent += `\n${ok ? 'Result' : 'Error'}: ${JSON.stringify(result, null, 2)}`
    },
    finish(outcome: RunOutcome) {
      if (!actionCount) {
        details.remove()
        return
      }
      summary.textContent = activitySummary(outcome, actionCount, failedActionCount)
    }
  }
}

async function runPrompt(prompt: QueuedPrompt) {
  const generation = conversationGeneration
  prompt.element.classList.remove('queued')
  conversation.push({ role: 'user', content: prompt.text })
  const activity = createActivity()
  activeController = new AbortController()
  let outcome: RunOutcome = 'failed'

  const guardedExec = async (code: string) => {
    if (llmConfig.approvalMode === 'ask') {
      const approved = await requestApproval(code)
      if (!approved) throw new Error('Figma action was not approved.')
    }
    return execInFigma(code)
  }

  try {
    const result = await runChatTurn({
      config: llmConfig,
      conversation,
      context,
      execInFigma: guardedExec,
      signal: activeController.signal,
      onToolCall: call => activity.call(call.code),
      onToolResult: (call, result) => activity.result(call.ok, call.ok ? result : call.error),
      onPhase: phase => setRunPhase(phase === 'tool' ? 'Running Figma action' : phase === 'final' ? `Waiting for final response from ${llmConfig.model}` : `Waiting for ${llmConfig.model}`),
      onUsage: usage => {
        lastUsage = usage
        updateContextUsage(usage.promptTokens)
      }
    })
    if (generation === conversationGeneration) {
      appendMessage({ role: 'assistant', content: collapseRepeatedParagraphs(result.content) })
      compactConversationIfNeeded(result.usage?.promptTokens)
    }
    outcome = 'completed'
  } catch (err) {
    outcome = activeController.signal.aborted ? 'stopped' : 'failed'
    const message = err instanceof Error ? err.message : String(err)
    if (generation === conversationGeneration) {
      if (outcome === 'stopped') pushSystemMessage('Run stopped.')
      else appendMessage({ role: 'error', content: message })
    }
  } finally {
    activity.finish(outcome)
    activeController = null
  }
}

async function drainQueue() {
  if (running) return
  running = true
  runPhase = `Waiting for ${llmConfig.model}`
  startElapsedTimer()
  updateRunState()
  while (queuedPrompts.length) {
    const next = queuedPrompts.shift()!
    updateRunState()
    await runPrompt(next)
  }
  running = false
  stopElapsedTimer()
  updateRunState()
  inputEl.focus()
}

function submit() {
  const text = inputEl.value.trim()
  if (!text) return
  if (handleLocalCommand(text)) {
    inputEl.value = ''
    return
  }
  if (!settingsLoaded) {
    pushSystemMessage('Loading settings…')
    return
  }
  if (!llmConfig.baseUrl || !llmConfig.model) {
    pushSystemMessage('Set LLM base URL + model in settings first.')
    settingsPanel.hidden = false
    return
  }

  const estimatedTokens = estimateTokens([...conversation.map(message => message.content), text].join('\n'))
  const estimatedPercent = contextUsagePercent(estimatedTokens, maxModelLen, llmConfig.maxTokens)
  if (estimatedPercent != null && estimatedPercent >= 95) {
    compactConversationIfNeeded(estimatedTokens)
    const compactedTokens = estimateTokens([...conversation.map(message => message.content), text].join('\n'))
    const compactedPercent = contextUsagePercent(compactedTokens, maxModelLen, llmConfig.maxTokens)
    if (compactedPercent != null && compactedPercent >= 95) {
      pushSystemMessage('This prompt would exceed the model context limit. Start a new chat or shorten the message.')
      return
    }
  }

  inputEl.value = ''
  const element = renderChatMessage({ role: 'user', content: text })
  element.classList.add('queued')
  queuedPrompts.push({ text, element })
  updateContextUsage(undefined, true)
  updateRunState()
  void drainQueue()
}

composerEl.addEventListener('submit', (e) => {
  e.preventDefault()
  submit()
})

inputEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    submit()
  }
})

stopBtn.addEventListener('click', stopActiveRun)
clearBtn.addEventListener('click', clearConversation)
approvalAllow.addEventListener('click', () => resolveApproval(true))
approvalDeny.addEventListener('click', () => resolveApproval(false))
updateRunState()

// --- window resize ----------------------------------------------------------

const MIN_W = 320
const MIN_H = 400

if (resizeHandle) {
  let dragging = false

  resizeHandle.addEventListener('pointerdown', (e) => {
    dragging = true
    resizeHandle.setPointerCapture(e.pointerId)
    e.preventDefault()
  })

  resizeHandle.addEventListener('pointermove', (e) => {
    if (!dragging) return
    const width = Math.max(MIN_W, Math.ceil(e.clientX + 4))
    const height = Math.max(MIN_H, Math.ceil(e.clientY + 4))
    sendToPlugin({ type: 'tandem:resize', width, height })
  })

  const stop = (e: PointerEvent) => {
    if (!dragging) return
    dragging = false
    try {
      resizeHandle.releasePointerCapture(e.pointerId)
    } catch {
      // pointer may already be released
    }
    const width = Math.max(MIN_W, Math.ceil(e.clientX + 4))
    const height = Math.max(MIN_H, Math.ceil(e.clientY + 4))
    sendToPlugin({ type: 'tandem:size-set', width, height })
  }

  resizeHandle.addEventListener('pointerup', stop)
  resizeHandle.addEventListener('pointercancel', stop)
}

sendToPlugin({ type: 'tandem:size-get' })
