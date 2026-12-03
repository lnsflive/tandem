import type { ToolCallPart } from 'ai'
import { parseInlineToolCalls } from './parseInlineToolCalls'
import { parseXmlToolCalls } from '../mcp/xmlToolCalls'
import { resolveAdapterToolToTandemAction } from './tandemActions'

export type NormalizedToolCallSource
  = | 'native'
    | 'inline-json'
    | 'inline-xml'
    | 'inline-delimited'
    | 'xml-rescue'

/**
 * Unified tool-call shape used by Tandem before validating against the action
 * registry and routing to the active design adapter.
 */
export interface NormalizedToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
  source: NormalizedToolCallSource
  raw?: string
}

export interface NormalizeToolCallsInput {
  adapterId: string
  nativeToolCalls?: Array<{
    toolCallId: string
    toolName: string
    input: unknown
  }>
  assistantText?: string
}

/**
 * Collect tool calls from every supported provider path:
 * native OpenAI-style tool_calls, inline JSON/XML blocks, delimited TOOL_CALL
 * markers, and Qwen-style XML rescue markup.
 *
 * Non-Tandem adapter tool names are mapped back to Tandem actions when possible.
 * Unknown names are dropped — the parser never executes arbitrary model output.
 */
export function normalizeToolCalls(input: NormalizeToolCallsInput): NormalizedToolCall[] {
  const calls: NormalizedToolCall[] = []
  const seen = new Set<string>()

  function addCall(
    id: string,
    name: string,
    args: Record<string, unknown>,
    source: NormalizedToolCallSource,
    raw?: string
  ) {
    const tandemName = toTandemActionName(name, input.adapterId)
    if (!tandemName) return

    const key = `${tandemName}:${JSON.stringify(args)}`
    if (seen.has(key)) return
    seen.add(key)

    calls.push({
      id,
      name: tandemName,
      arguments: args,
      source,
      raw
    })
  }

  for (const call of input.nativeToolCalls ?? []) {
    const args = asRecord(call.input)
    addCall(call.toolCallId, call.toolName, args, 'native')
  }

  const text = input.assistantText ?? ''
  if (text) {
    const inline = parseInlineToolCalls(text)
    for (const call of inline.calls) {
      addCall(call.id, call.name, call.arguments, call.source)
    }

    for (const call of parseDelimitedToolCalls(text)) {
      addCall(call.id, call.name, call.arguments, 'inline-delimited', call.raw)
    }

    for (const call of parseXmlToolCalls(text)) {
      addCall(crypto.randomUUID(), call.name, call.arguments, 'xml-rescue', call.raw)
    }
  }

  return calls
}

export function normalizeFromGenerateTextResult(
  adapterId: string,
  result: {
    toolCalls?: Array<{ toolCallId: string, toolName: string, input: unknown }>
    text?: string
  }
): NormalizedToolCall[] {
  const fromNative = normalizeToolCalls({
    adapterId,
    nativeToolCalls: result.toolCalls
  })

  if (fromNative.length) return fromNative

  return normalizeToolCalls({
    adapterId,
    assistantText: result.text ?? ''
  })
}

export function normalizeFromToolCallParts(
  adapterId: string,
  parts: ToolCallPart[]
): NormalizedToolCall[] {
  return normalizeToolCalls({
    adapterId,
    nativeToolCalls: parts.map(part => ({
      toolCallId: part.toolCallId,
      toolName: part.toolName,
      input: part.input
    }))
  })
}

const DELIMITED_TOOL_CALL_RE
  = /TOOL_CALL\s+(\{[\s\S]*?\})\s+END_TOOL_CALL/gi

function parseDelimitedToolCalls(text: string): Array<{
  id: string
  name: string
  arguments: Record<string, unknown>
  raw: string
}> {
  const calls: Array<{
    id: string
    name: string
    arguments: Record<string, unknown>
    raw: string
  }> = []

  for (const match of text.matchAll(DELIMITED_TOOL_CALL_RE)) {
    const raw = match[0] ?? ''
    const body = match[1]?.trim()
    if (!body) continue

    try {
      const parsed = JSON.parse(body) as { name?: string, arguments?: Record<string, unknown> }
      if (!parsed.name) continue
      calls.push({
        id: crypto.randomUUID(),
        name: parsed.name,
        arguments: parsed.arguments ?? {},
        raw
      })
    } catch {
      // skip malformed delimited blocks
    }
  }

  return calls
}

function toTandemActionName(name: string, adapterId: string): string | null {
  if (name.startsWith('design_')) return name

  return resolveAdapterToolToTandemAction(adapterId, name)
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return {}
}
