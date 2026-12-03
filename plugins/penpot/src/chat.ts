/**
 * Chat turn driver — direct OpenAI-compatible client with one tool exposed
 * to the model: `penpot_exec(code)`. The tool relays back to the plugin
 * sandbox so the model can read and edit the live file.
 */

import type { ChatMessage } from './render'
import type { ContextSnapshot } from './ui'

export interface LlmConfig {
  baseUrl: string
  model: string
  apiKey?: string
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
    name: 'penpot_exec',
    description: 'Run JavaScript against the live Penpot Plugin API. The code body executes inside an async function with `penpot` in scope. Always `return` the result so it is visible. Common patterns: `const r = penpot.createRectangle(); r.resize(120, 80); r.x = 100; r.y = 100; r.fills = [{ fillColor: "#2563eb", fillOpacity: 1 }]; return { id: r.id }`. Use `penpot.selection`, `penpot.currentPage`, `penpot.currentFile` for context.',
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
  execInPenpot: (code: string) => Promise<unknown>
  onToolCall: (call: { id: string; code: string }) => void
  onToolResult: (call: ToolCall, result: unknown) => void
}

function buildSystemPrompt(ctx: ContextSnapshot | null): string {
  const lines = [
    'You are Tandem, an AI design pair embedded in Penpot as a plugin.',
    'You can call the `penpot_exec` tool to read or edit the open file via the Penpot Plugin API.',
    'Always call the tool when the user asks for a canvas change — do not just describe what you would do.',
    'When you call `penpot_exec`, return a small JSON value (e.g. `{ id, name }`) so the user sees the effect.',
    '',
    'Penpot Plugin API quick reference:',
    '- `penpot.createRectangle()`, `penpot.createText("hi")`, `penpot.createPath()` (return the new shape).',
    '- `shape.resize(w, h)` — never assign `shape.width` directly.',
    '- `shape.fills = [{ fillColor: "#hex", fillOpacity: 1 }]`.',
    '- `penpot.selection` is the array of currently-selected shapes.',
    '- `shape.remove()` deletes a shape; walk children via `shape.children`.',
    '- The body executes as an async function with `penpot` in scope. `return` your result.'
  ]

  if (ctx?.fileId) {
    lines.push('', '## Current workspace')
    lines.push(`- File: ${ctx.fileName ?? '(unnamed)'} \`${ctx.fileId}\``)
    lines.push(`- Page: ${ctx.pageName ?? '(unnamed)'} \`${ctx.pageId ?? '?'}\``)
    if (ctx.selection.length) {
      const summary = ctx.selection.map(s =>
        `${s.name ?? s.type ?? 'shape'} (id=${s.id}${s.width ? `, ${s.width}x${s.height}` : ''})`
      ).join('; ')
      lines.push(`- Selection: ${summary}`)
    }
  }

  return lines.join('\n')
}

function toOpenAIMessages(conversation: ChatMessage[]): OpenAIMessage[] {
  return conversation
    .filter(m => m.role === 'user' || m.role === 'assistant')
    .map(m => ({ role: m.role as 'user' | 'assistant', content: m.content }))
}

async function chatComplete(
  config: LlmConfig,
  messages: OpenAIMessage[]
): Promise<OpenAIMessage> {
  const res = await fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {})
    },
    body: JSON.stringify({
      model: config.model,
      messages,
      tools: TOOL_DEFS,
      tool_choice: 'auto'
    })
  })

  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`LLM error ${res.status}: ${body.slice(0, 300)}`)
  }

  const json = await res.json() as {
    choices: Array<{ message: OpenAIMessage }>
  }
  const message = json.choices?.[0]?.message
  if (!message) throw new Error('LLM returned no message')
  return message
}

export async function runChatTurn(opts: RunChatTurnOptions): Promise<string> {
  const messages: OpenAIMessage[] = [
    { role: 'system', content: buildSystemPrompt(opts.context) },
    ...toOpenAIMessages(opts.conversation)
  ]

  const MAX_TOOL_ROUNDS = 5

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const response = await chatComplete(opts.config, messages)
    messages.push(response)

    if (!response.tool_calls?.length) {
      return response.content ?? '(empty response)'
    }

    for (const call of response.tool_calls) {
      if (call.function.name !== 'penpot_exec') {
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
      opts.onToolCall({ id: call.id, code })

      const toolCall: ToolCall = { id: call.id, code, ok: false }
      try {
        const result = await opts.execInPenpot(code)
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

  return '(reached max tool rounds without final answer)'
}
