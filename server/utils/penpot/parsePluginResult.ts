const PLUGIN_DISCONNECTED = /no plugin instance connected|tool execution failed/i

/** Unwrap Penpot MCP execute_code payload (`{ result, log }` or plain JSON). */
export function unwrapPenpotPluginResult(raw: unknown): {
  result: unknown
  log?: string
  pluginError?: string
} {
  if (raw == null) {
    return { result: null, pluginError: 'Empty plugin response' }
  }

  if (typeof raw === 'string') {
    if (PLUGIN_DISCONNECTED.test(raw)) {
      return { result: null, pluginError: raw }
    }
    try {
      return unwrapPenpotPluginResult(JSON.parse(raw))
    } catch {
      return { result: raw }
    }
  }

  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>
    if (typeof record.error === 'string' && record.error) {
      return { result: record.result ?? null, pluginError: record.error }
    }
    if ('result' in record || 'log' in record) {
      const inner = record.result
      const log = typeof record.log === 'string' ? record.log : undefined
      if (typeof inner === 'string' && PLUGIN_DISCONNECTED.test(inner)) {
        return { result: null, log, pluginError: inner }
      }
      return { result: inner ?? null, log }
    }
  }

  return { result: raw }
}

export function isPluginDisconnectedMessage(text: string): boolean {
  return PLUGIN_DISCONNECTED.test(text)
}
