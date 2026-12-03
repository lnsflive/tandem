import { z } from 'zod'

/**
 * Normalized tool call shape used by Tandem before routing to MCP/API tools.
 *
 * This exists as a portability fallback for OpenAI-compatible/local providers
 * that stream model-authored tool calls as plain assistant text instead of
 * returning native OpenAI `tool_calls` objects.
 */
export interface InlineToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
  raw: string
  source: 'inline-xml' | 'inline-json'
}

export interface InlineToolParseResult {
  calls: InlineToolCall[]
  textWithoutCalls: string
  errors: InlineToolParseError[]
}

export interface InlineToolParseError {
  raw: string
  reason: string
}

const ToolCallPayloadSchema = z.object({
  name: z.string().min(1),
  arguments: z.record(z.string(), z.unknown()).default({})
})

const XML_TOOL_CALL_RE = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>/gi
const JSON_TOOL_CALL_RE = /```tool_call\s*([\s\S]*?)\s*```/gi

/**
 * Extract inline tool calls from assistant text.
 *
 * Supported formats:
 *
 * <tool_call>
 * {"name":"inspectSelection","arguments":{"fileId":"abc"}}
 * </tool_call>
 *
 * ```tool_call
 * {"name":"inspectSelection","arguments":{"fileId":"abc"}}
 * ```
 */
export function parseInlineToolCalls(text: string): InlineToolParseResult {
  const calls: InlineToolCall[] = []
  const errors: InlineToolParseError[] = []
  const ranges: Array<[number, number]> = []

  collectMatches(text, XML_TOOL_CALL_RE, 'inline-xml', calls, errors, ranges)
  collectMatches(text, JSON_TOOL_CALL_RE, 'inline-json', calls, errors, ranges)

  const textWithoutCalls = removeRanges(text, ranges).trim()

  return {
    calls,
    textWithoutCalls,
    errors
  }
}

function collectMatches(
  text: string,
  regex: RegExp,
  source: InlineToolCall['source'],
  calls: InlineToolCall[],
  errors: InlineToolParseError[],
  ranges: Array<[number, number]>
) {
  regex.lastIndex = 0

  for (const match of text.matchAll(regex)) {
    const raw = match[0]
    const body = match[1]?.trim()
    const start = match.index ?? 0
    const end = start + raw.length

    ranges.push([start, end])

    if (!body) {
      errors.push({ raw, reason: 'Tool call body was empty.' })
      continue
    }

    try {
      const parsed = ToolCallPayloadSchema.parse(JSON.parse(body))
      calls.push({
        id: crypto.randomUUID(),
        name: parsed.name,
        arguments: parsed.arguments,
        raw,
        source
      })
    } catch (err) {
      errors.push({
        raw,
        reason: err instanceof Error ? err.message : 'Invalid inline tool call.'
      })
    }
  }
}

function removeRanges(text: string, ranges: Array<[number, number]>) {
  if (!ranges.length) return text

  const sorted = [...ranges].sort((a, b) => a[0] - b[0])
  let result = ''
  let cursor = 0

  for (const [start, end] of sorted) {
    result += text.slice(cursor, start)
    cursor = Math.max(cursor, end)
  }

  result += text.slice(cursor)
  return result
}
