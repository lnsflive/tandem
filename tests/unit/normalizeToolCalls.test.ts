import { describe, expect, it } from 'vitest'
import { normalizeToolCalls } from '../../server/utils/agent/normalizeToolCalls'

describe('normalizeToolCalls', () => {
  it('maps native adapter tool names to Tandem actions', () => {
    const calls = normalizeToolCalls({
      adapterId: 'penpot',
      nativeToolCalls: [{
        toolCallId: '1',
        toolName: 'high_level_overview',
        input: {}
      }]
    })

    expect(calls).toHaveLength(1)
    expect(calls[0]!.name).toBe('design_overview')
    expect(calls[0]!.source).toBe('native')
  })

  it('parses delimited TOOL_CALL blocks', () => {
    const calls = normalizeToolCalls({
      adapterId: 'penpot',
      assistantText: 'Checking file. TOOL_CALL {"name":"design_overview","arguments":{}} END_TOOL_CALL'
    })

    expect(calls).toHaveLength(1)
    expect(calls[0]!.name).toBe('design_overview')
    expect(calls[0]!.source).toBe('inline-delimited')
  })

  it('maps figma adapter tools to Tandem actions', () => {
    const calls = normalizeToolCalls({
      adapterId: 'figma',
      nativeToolCalls: [{
        toolCallId: '2',
        toolName: 'get_metadata',
        input: { fileKey: 'abc' }
      }]
    })

    expect(calls[0]!.name).toBe('design_overview')
  })

  it('drops unknown tool names', () => {
    const calls = normalizeToolCalls({
      adapterId: 'penpot',
      nativeToolCalls: [{
        toolCallId: '3',
        toolName: 'delete_everything',
        input: {}
      }]
    })

    expect(calls).toHaveLength(0)
  })
})
