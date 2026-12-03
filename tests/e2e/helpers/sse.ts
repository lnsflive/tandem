export interface SseEvent {
  type?: string
  toolName?: string
  toolCallId?: string
  delta?: string
  [key: string]: unknown
}

/** Parse AI SDK UI message stream (`data: {json}` lines) from a chat response body. */
export function parseSseEvents(body: string): SseEvent[] {
  const events: SseEvent[] = []
  for (const line of body.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('data:')) continue
    const payload = trimmed.slice(5).trim()
    if (!payload || payload === '[DONE]') continue
    try {
      events.push(JSON.parse(payload) as SseEvent)
    } catch {
      // ignore malformed chunks
    }
  }
  return events
}

export function collectToolNames(events: SseEvent[]): string[] {
  const names: string[] = []
  for (const event of events) {
    if (event.type === 'tool-input-start' && typeof event.toolName === 'string') {
      names.push(event.toolName)
    }
  }
  return names
}

export function collectAssistantText(events: SseEvent[]): string {
  return events
    .filter(event => event.type === 'text-delta' && typeof event.delta === 'string')
    .map(event => event.delta!)
    .join('')
}

export function hasXmlToolCallMarkup(text: string): boolean {
  return text.includes('<tool_call>') || text.includes('<function=')
}

/**
 * Asserts the model produced *some* tool invocation — either native
 * `tool-input-start` events (preferred) **or** Qwen-style XML markup that
 * the server-side rescue path will execute. Both end up running MCP tools;
 * the difference is just whether vLLM translated them for us.
 */
export function assertToolCallsAttempted(body: string): {
  toolNames: string[]
  assistantText: string
  usedXmlRescue: boolean
} {
  const events = parseSseEvents(body)
  const toolNames = collectToolNames(events)
  const assistantText = collectAssistantText(events)
  const usedXmlRescue = hasXmlToolCallMarkup(assistantText)

  if (!toolNames.length && !usedXmlRescue) {
    throw new Error(
      'Chat stream finished without any tool invocation (native or XML). '
      + 'LLM may not support tool calling on this endpoint, or MCP tools were not attached.'
    )
  }

  return { toolNames, assistantText, usedXmlRescue }
}

/** @deprecated Prefer {@link assertToolCallsAttempted}; kept for older specs. */
export const assertNativeToolCalls = assertToolCallsAttempted
