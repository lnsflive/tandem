import { describe, expect, it } from 'vitest'
import {
  hasXmlToolCall,
  parseXmlToolCalls,
  stripXmlToolCalls
} from '../../server/utils/mcp/xmlToolCalls'

describe('parseXmlToolCalls', () => {
  it('parses a Qwen-style execute_code tool call with one parameter', () => {
    const text = [
      'Sure, I can help.',
      '<tool_call>',
      '<function=execute_code>',
      '<parameter=code>',
      'const s = penpot.selection[0]; s.resize(100, 100);',
      '</parameter>',
      '</function>',
      '</tool_call>'
    ].join('\n')

    const calls = parseXmlToolCalls(text)

    expect(calls).toHaveLength(1)
    expect(calls[0]!.name).toBe('execute_code')
    expect(calls[0]!.arguments.code).toContain('penpot.selection[0]')
  })

  it('parses multiple tool calls in one response', () => {
    const text = [
      '<tool_call><function=high_level_overview></function></tool_call>',
      '<tool_call><function=execute_code><parameter=code>return 1;</parameter></function></tool_call>'
    ].join('\n')

    const calls = parseXmlToolCalls(text)

    expect(calls.map(c => c.name)).toEqual(['high_level_overview', 'execute_code'])
    expect(calls[1]!.arguments.code).toBe('return 1;')
  })

  it('returns nothing for plain prose', () => {
    expect(parseXmlToolCalls('I would call the tool but I will not.')).toEqual([])
    expect(hasXmlToolCall('no markup here')).toBe(false)
  })

  it('strips tool-call markup so user-facing text stays clean', () => {
    const text = 'Here we go.\n<tool_call>\n<function=execute_code>\n</function>\n</tool_call>\nDone.'
    expect(stripXmlToolCalls(text)).toBe('Here we go.\n\nDone.')
  })
})
