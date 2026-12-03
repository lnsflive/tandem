import { describe, expect, it } from 'vitest'
import {
  assertToolCallsAttempted,
  collectToolNames,
  parseSseEvents
} from '../e2e/helpers/sse'

describe('parseSseEvents', () => {
  it('extracts tool names from AI SDK UI stream chunks', () => {
    const body = [
      'data: {"type":"start"}',
      'data: {"type":"tool-input-start","toolCallId":"c1","toolName":"execute_code"}',
      'data: {"type":"text-delta","id":"t1","delta":"Done."}'
    ].join('\n')

    const events = parseSseEvents(body)
    expect(collectToolNames(events)).toEqual(['execute_code'])

    const result = assertToolCallsAttempted(body)
    expect(result.toolNames).toContain('execute_code')
    expect(result.usedXmlRescue).toBe(false)
  })

  it('accepts XML tool-call text via the rescue path', () => {
    const body = [
      'data: {"type":"text-delta","id":"t1","delta":"<tool_call><function=high_level_overview></function></tool_call>"}'
    ].join('\n')

    const result = assertToolCallsAttempted(body)
    expect(result.usedXmlRescue).toBe(true)
    expect(result.toolNames).toEqual([])
  })

  it('fails when the stream has no tool calls at all', () => {
    const body = 'data: {"type":"text-delta","id":"t1","delta":"I would call a tool."}'
    expect(() => assertToolCallsAttempted(body)).toThrow(/without any tool invocation/)
  })
})
