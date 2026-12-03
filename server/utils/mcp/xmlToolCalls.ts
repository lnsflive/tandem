/**
 * Rescue parser for models (notably Qwen via vLLM without
 * --enable-auto-tool-choice + --tool-call-parser=hermes/qwen) that emit
 * tool calls as **plain text XML** instead of native `tool_calls`.
 *
 * The model writes:
 *
 *     <tool_call>
 *     <function=execute_code>
 *     <parameter=code>
 *     ...js...
 *     </parameter>
 *     </function>
 *     </tool_call>
 *
 * We detect that markup, run the tool ourselves, and feed the result back.
 */
export interface ParsedToolCall {
  name: string
  arguments: Record<string, unknown>
  /** Original raw XML, useful for stripping it from assistant text. */
  raw: string
}

const TOOL_CALL_BLOCK = /<tool_call>([\s\S]*?)<\/tool_call>/g
const FUNCTION_OPEN = /<function=([^>\s]+)>/
const PARAMETER_BLOCK = /<parameter=([^>\s]+)>([\s\S]*?)<\/parameter>/g

/**
 * Find every `<tool_call>…</tool_call>` block and parse out the function
 * name + parameter values. Parameters are returned as raw strings; the
 * caller is responsible for shape-validating against the tool's schema.
 */
export function parseXmlToolCalls(text: string): ParsedToolCall[] {
  if (!text) return []
  if (!text.includes('<tool_call>')) return []

  const calls: ParsedToolCall[] = []
  let blockMatch: RegExpExecArray | null

  TOOL_CALL_BLOCK.lastIndex = 0
  while ((blockMatch = TOOL_CALL_BLOCK.exec(text)) !== null) {
    const inner = blockMatch[1] ?? ''

    const fnMatch = FUNCTION_OPEN.exec(inner)
    if (!fnMatch) continue

    const name = fnMatch[1]!.trim()
    const args: Record<string, unknown> = {}

    let paramMatch: RegExpExecArray | null
    PARAMETER_BLOCK.lastIndex = 0
    while ((paramMatch = PARAMETER_BLOCK.exec(inner)) !== null) {
      const key = paramMatch[1]!.trim()
      const value = (paramMatch[2] ?? '').trim()
      args[key] = value
    }

    calls.push({ name, arguments: args, raw: blockMatch[0]! })
  }

  return calls
}

export function hasXmlToolCall(text: string): boolean {
  return /<tool_call>[\s\S]*?<\/tool_call>/.test(text)
}

export function stripXmlToolCalls(text: string): string {
  return text.replace(TOOL_CALL_BLOCK, '').trim()
}
