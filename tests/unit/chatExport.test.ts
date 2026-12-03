import type { UIMessage } from 'ai'
import { describe, expect, it } from 'vitest'
import { exportConversationOpenAI, exportConversationPlain } from '../../app/utils/chatExport'

const sample: UIMessage[] = [
  {
    id: '1',
    role: 'user',
    parts: [{ type: 'text', text: 'Hello' }]
  },
  {
    id: '2',
    role: 'assistant',
    parts: [{ type: 'text', text: 'Hi there' }]
  }
]

describe('chatExport', () => {
  it('exports plain conversation transcript', () => {
    const text = exportConversationPlain(sample)
    expect(text).toContain('## You')
    expect(text).toContain('Hello')
    expect(text).toContain('## Tandem')
    expect(text).toContain('Hi there')
  })

  it('exports OpenAI JSON with messages array and uiMessages', () => {
    const json = exportConversationOpenAI(sample, { model: 'test-model' })
    const parsed = JSON.parse(json)
    expect(parsed.model).toBe('test-model')
    expect(parsed.messages).toEqual([
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there' }
    ])
    expect(parsed.uiMessages).toHaveLength(2)
  })

  it('serializes tool parts without throwing', () => {
    const withTool: UIMessage[] = [
      ...sample,
      {
        id: '3',
        role: 'assistant',
        parts: [
          {
            type: 'tool-design_execute_code',
            toolCallId: 'call-1',
            state: 'output-available',
            input: { code: 'penpot.createRectangle()' },
            output: { ok: true }
          } as UIMessage['parts'][number]
        ]
      }
    ]
    expect(() => exportConversationOpenAI(withTool)).not.toThrow()
    const parsed = JSON.parse(exportConversationOpenAI(withTool))
    expect(parsed.uiMessages).toHaveLength(3)
    const plain = exportConversationPlain(withTool)
    expect(plain).toContain('[tool: design_execute_code]')
    expect(plain).toContain('penpot.createRectangle()')
  })

  it('strips leaked tool markup from exported text', () => {
    const withMarkup: UIMessage[] = [
      {
        id: '4',
        role: 'assistant',
        parts: [{ type: 'text', text: 'Done. TOOL_CALL } END_TOOL_CALL' }]
      }
    ]
    const plain = exportConversationPlain(withMarkup)
    expect(plain).toContain('Done.')
    expect(plain).not.toContain('TOOL_CALL')
  })
})
