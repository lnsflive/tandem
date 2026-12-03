import type { UIMessage } from 'ai'
import type { TandemChatContext } from '~/composables/useTandemChat'
import { stripResidualToolMarkup } from './stripToolMarkup'

function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString()
  if (value instanceof Error) {
    return { name: value.name, message: value.message }
  }
  return value
}

/** Strip reactivity and non-JSON values for safe export. */
function toPlainUiMessages(messages: UIMessage[]): UIMessage[] {
  return JSON.parse(JSON.stringify(messages, jsonReplacer)) as UIMessage[]
}

function toPlainContext(context: TandemChatContext): TandemChatContext {
  return JSON.parse(JSON.stringify(context, jsonReplacer)) as TandemChatContext
}

function formatToolPart(part: UIMessage['parts'][number]): string {
  if (!part.type.startsWith('tool-')) return ''
  const name = part.type.replace(/^tool-/, '')
  const tool = part as {
    input?: unknown
    output?: unknown
    state?: string
  }
  const lines = [`[tool: ${name}]`]
  if (tool.input !== undefined) {
    lines.push(`input: ${JSON.stringify(tool.input)}`)
  }
  if (tool.output !== undefined) {
    lines.push(`output: ${JSON.stringify(tool.output)}`)
  } else if (tool.state) {
    lines.push(`state: ${tool.state}`)
  }
  return lines.join('\n')
}

function partText(message: UIMessage): string {
  return (message.parts ?? [])
    .map((part) => {
      if (part.type === 'text' || part.type === 'reasoning') {
        return stripResidualToolMarkup(part.text)
      }
      if (part.type.startsWith('tool-')) return formatToolPart(part)
      return ''
    })
    .filter(Boolean)
    .join('\n\n')
    .trim()
}

/** Plain-text transcript for clipboard. */
export function exportConversationPlain(messages: UIMessage[]): string {
  if (!messages.length) return ''
  return messages
    .map((m) => {
      const label = m.role === 'user' ? 'You' : m.role === 'assistant' ? 'Tandem' : m.role
      const body = partText(m)
      return body ? `## ${label}\n\n${body}` : ''
    })
    .filter(Boolean)
    .join('\n\n---\n\n')
}

export interface OpenAIExportPayload {
  model: string | null
  context: TandemChatContext | null
  /** OpenAI Chat Completions `messages` array (roles + string content). */
  messages: Array<{ role: 'user' | 'assistant' | 'system', content: string }>
  /** Raw UI messages from the AI SDK (full parts, tool calls, etc.). */
  uiMessages: UIMessage[]
}

export function exportConversationOpenAI(
  messages: UIMessage[],
  opts: { model?: string | null, context?: TandemChatContext | null } = {}
): string {
  const plain = toPlainUiMessages(messages)

  const payload: OpenAIExportPayload = {
    model: opts.model ?? null,
    context: opts.context ? toPlainContext(opts.context) : null,
    messages: plain
      .filter(m => m.role === 'user' || m.role === 'assistant')
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: partText(m)
      }))
      .filter(m => m.content),
    uiMessages: plain
  }
  return JSON.stringify(payload, null, 2)
}
