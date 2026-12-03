/**
 * Chat turn driver — direct OpenAI-compatible client with one tool exposed
 * to the model: `figma_exec(code)`. The tool relays back to the plugin
 * sandbox so the model can read and edit the live file.
 */

import type { ChatMessage } from './render'
import type { ContextSnapshot } from './ui'

export interface LlmConfig {
  baseUrl: string
  model: string
  apiKey?: string
  approvalMode?: 'allow' | 'ask'
  requestTimeoutMs?: number
  maxTokens?: number
  temperature?: number
}

export interface ModelInfo {
  id: string
  ownedBy?: string
  maxModelLen?: number
}

export interface TokenUsage {
  promptTokens: number
  completionTokens: number
  totalTokens: number
}

export interface ChatTurnResult {
  content: string
  usage?: TokenUsage
}

interface OpenAIToolCall {
  id: string
  type: 'function'
  function: { name: string; arguments: string }
}

interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content?: string | null
  tool_calls?: OpenAIToolCall[]
  tool_call_id?: string
  name?: string
}

const TOOL_DEFS = [{
  type: 'function' as const,
  function: {
    name: 'figma_exec',
    description: 'Run JavaScript against the live Figma Plugin API. The code body executes inside an async function with `figma` in scope. Always `return` the result so it is visible. Common patterns: `const rect = figma.createRectangle(); rect.resize(120, 80); rect.x = 100; rect.y = 100; rect.fills = [{ type: "SOLID", color: { r: 0.15, g: 0.39, b: 0.92 } }]; figma.currentPage.appendChild(rect); return { id: rect.id }`. Use `figma.currentPage.selection`, `figma.currentPage`, `figma.root` for context.',
    parameters: {
      type: 'object',
      properties: {
        code: {
          type: 'string',
          description: 'JavaScript body to execute. Returns the result; throws to surface an error.'
        }
      },
      required: ['code']
    }
  }
}]

interface ToolCall {
  id: string
  code: string
  ok: boolean
  result?: unknown
  error?: string
}

export interface RunChatTurnOptions {
  config: LlmConfig
  conversation: ChatMessage[]
  context: ContextSnapshot | null
  execInFigma: (code: string) => Promise<unknown>
  onToolCall: (call: { id: string; code: string }) => void
  onToolResult: (call: ToolCall, result: unknown) => void
  signal?: AbortSignal
  requestTimeoutMs?: number
  onPhase?: (phase: 'waiting' | 'tool' | 'final') => void
  onUsage?: (usage: TokenUsage) => void
}

const DEFAULT_TIMEOUT_MS = 600_000

function headers(config: Pick<LlmConfig, 'apiKey'>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {})
  }
}

export async function discoverModels(
  config: Pick<LlmConfig, 'baseUrl' | 'apiKey' | 'requestTimeoutMs'>,
  signal?: AbortSignal
): Promise<ModelInfo[]> {
  const timeoutMs = config.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const abort = () => controller.abort(signal?.reason)
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const res = await fetch(`${config.baseUrl}/models`, { headers: headers(config), signal: controller.signal })
    if (!res.ok) throw new Error(`Model discovery failed (${res.status}): ${(await res.text()).slice(0, 300)}`)
    const json = await res.json() as { data?: Array<{ id?: string, owned_by?: string, max_model_len?: number }> }
    return (json.data ?? []).filter(model => model.id).map(model => ({
      id: model.id!,
      ownedBy: model.owned_by,
      maxModelLen: model.max_model_len
    }))
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(signal?.aborted ? 'Model discovery cancelled.' : `Model discovery timed out after ${Math.round(timeoutMs / 1000)} seconds.`)
    }
    throw err
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

function buildSystemPrompt(ctx: ContextSnapshot | null): string {
  const lines = [
    'You are Tandem, an AI design pair embedded in Figma as a plugin.',
    'You can call the `figma_exec` tool to read or edit the open file via the Figma Plugin API.',
    'Always call the tool when the user asks for a canvas change — do not just describe what you would do.',
    'When you call `figma_exec`, return a small JSON value (e.g. `{ id, name }`) so the user sees the effect.',
    '',
    'Figma Plugin API quick reference:',
    '- `figma.createRectangle()`, `figma.createFrame()`, `figma.createText()` (return the new node).',
    '- `node.resize(w, h)` — never assign `node.width` directly on most nodes.',
    '- `node.fills = [{ type: "SOLID", color: { r, g, b } }]`.',
    '- `figma.currentPage.selection` is the array of currently-selected nodes.',
    '- `node.remove()` deletes a node; walk children via `node.children` on containers.',
    '- The body executes as an async function with `figma` in scope. `return` your result.'
  ]

  if (ctx?.fileId) {
    lines.push('', '## Current workspace')
    lines.push(`- File: ${ctx.fileName ?? '(unnamed)'} \`${ctx.fileId}\``)
    lines.push(`- Page: ${ctx.pageName ?? '(unnamed)'} \`${ctx.pageId ?? '?'}\``)
    if (ctx.selection.length) {
      const summary = ctx.selection.map(s =>
        `${s.name ?? s.type ?? 'node'} (id=${s.id}${s.width ? `, ${s.width}x${s.height}` : ''})`
      ).join('; ')
      lines.push(`- Selection: ${summary}`)
    }
  }

  return lines.join('\n')
}

function toOpenAIMessages(conversation: ChatMessage[]): OpenAIMessage[] {
  return conversation
    .filter(m => m.role === 'user' || m.role === 'assistant' || m.role === 'system')
    .map(m => ({ role: m.role as 'user' | 'assistant' | 'system', content: m.content }))
}

async function chatComplete(
  config: LlmConfig,
  messages: OpenAIMessage[],
  signal?: AbortSignal,
  requestTimeoutMs = config.requestTimeoutMs ?? DEFAULT_TIMEOUT_MS,
  includeTools = true
): Promise<{ message: OpenAIMessage, usage?: TokenUsage }> {
  const timeout = new AbortController()
  const timer = setTimeout(() => timeout.abort(new Error('LLM request timed out')), requestTimeoutMs)
  const abort = () => timeout.abort(signal?.reason)
  signal?.addEventListener('abort', abort, { once: true })
  try {
    const res = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: headers(config),
      body: JSON.stringify({
        model: config.model,
        messages,
        ...(includeTools ? { tools: TOOL_DEFS, tool_choice: 'auto' } : {}),
        max_tokens: config.maxTokens ?? 8192,
        temperature: config.temperature ?? 0.2
      }),
      signal: timeout.signal
    })

    if (!res.ok) {
      const body = await res.text()
      throw new Error(`LLM error ${res.status}: ${body.slice(0, 300)}`)
    }

    const json = await res.json() as {
      choices: Array<{ message: OpenAIMessage }>
      usage?: { prompt_tokens?: number, completion_tokens?: number, total_tokens?: number }
    }
    const message = json.choices?.[0]?.message
    if (!message) throw new Error('LLM returned no message')
    const usage = json.usage ? {
      promptTokens: json.usage.prompt_tokens ?? 0,
      completionTokens: json.usage.completion_tokens ?? 0,
      totalTokens: json.usage.total_tokens ?? 0
    } : undefined
    return { message, usage }
  } catch (err) {
    if (timeout.signal.aborted) {
      throw new Error(signal?.aborted ? 'Request cancelled.' : `LLM request timed out after ${Math.round(requestTimeoutMs / 1000)} seconds.`)
    }
    if (err instanceof Error && /^LLM (error|returned)/.test(err.message)) throw err
    const detail = err instanceof Error ? err.message : String(err)
    throw new Error(
      `Network request failed (${detail}). Check the Settings URL, endpoint availability, CORS, and certificate trust. Allow local network access for Figma if using localhost.`
    )
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}

export async function runChatTurn(opts: RunChatTurnOptions): Promise<ChatTurnResult> {
  const messages: OpenAIMessage[] = [
    { role: 'system', content: buildSystemPrompt(opts.context) },
    ...toOpenAIMessages(opts.conversation)
  ]

  const MAX_TOOL_ROUNDS = 5

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    if (opts.signal?.aborted) throw new Error('Request cancelled.')
    opts.onPhase?.(round === 0 ? 'waiting' : 'final')
    const { message: response, usage } = await chatComplete(opts.config, messages, opts.signal, opts.requestTimeoutMs)
    if (usage) opts.onUsage?.(usage)
    messages.push(response)

    if (!response.tool_calls?.length) {
      return { content: response.content ?? '(empty response)', usage }
    }

    for (const call of response.tool_calls) {
      if (call.function.name !== 'figma_exec') {
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify({ error: `Unknown tool: ${call.function.name}` })
        })
        continue
      }

      let args: { code?: string }
      try {
        args = JSON.parse(call.function.arguments) as { code?: string }
      } catch {
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify({ error: 'Invalid tool arguments JSON' })
        })
        continue
      }

      const code = args.code ?? ''
      opts.onPhase?.('tool')
      opts.onToolCall({ id: call.id, code })

      const toolCall: ToolCall = { id: call.id, code, ok: false }
      try {
        const result = await opts.execInFigma(code)
        toolCall.ok = true
        toolCall.result = result
        opts.onToolResult(toolCall, result)
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify({ ok: true, result })
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        toolCall.error = message
        opts.onToolResult(toolCall, message)
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify({ ok: false, error: message })
        })
      }
    }
  }

  throw new Error('The agent reached the maximum of 5 tool rounds without a final answer.')
}

export interface ConnectionCheckResult {
  models: ModelInfo[]
  completionMs: number
  toolCallMs: number
  finalResponseMs: number
}

export async function checkConnection(
  config: LlmConfig,
  onStep?: (message: string) => void,
  signal?: AbortSignal
): Promise<ConnectionCheckResult> {
  onStep?.('Discovering models…')
  const models = await discoverModels(config, signal)

  onStep?.('Testing completion…')
  let started = Date.now()
  await chatComplete(config, [{ role: 'user', content: 'Reply with exactly: tandem-ok' }], signal, undefined, false)
  const completionMs = Date.now() - started

  onStep?.('Testing tool calling…')
  started = Date.now()
  const first = await chatComplete(config, [
    { role: 'system', content: 'Use figma_exec when asked for Figma information.' },
    { role: 'user', content: 'Use figma_exec to return the current page name.' }
  ], signal)
  const toolCallMs = Date.now() - started
  const call = first.message.tool_calls?.find(item => item.function.name === 'figma_exec')
  if (!call) throw new Error('The model completed without producing a figma_exec tool call.')

  onStep?.('Testing final response…')
  started = Date.now()
  const final = await chatComplete(config, [
    { role: 'system', content: 'Use figma_exec when asked for Figma information.' },
    { role: 'user', content: 'Use figma_exec to return the current page name.' },
    first.message,
    { role: 'tool', tool_call_id: call.id, content: JSON.stringify({ ok: true, result: 'Test Page' }) }
  ], signal)
  const finalResponseMs = Date.now() - started
  if (final.message.tool_calls?.length || !final.message.content?.trim()) {
    throw new Error('The model did not produce a final assistant response after the test tool result.')
  }
  return { models, completionMs, toolCallMs, finalResponseMs }
}
