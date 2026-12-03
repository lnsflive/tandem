import { describe, expect, it } from 'vitest'
import { stripResidualToolMarkup } from '../../server/utils/stripToolMarkup'

describe('stripResidualToolMarkup', () => {
  it('strips complete delimited blocks', () => {
    const text = 'Checking. TOOL_CALL {"name":"design_overview","arguments":{}} END_TOOL_CALL Done.'
    expect(stripResidualToolMarkup(text)).toBe('Checking. Done.')
  })

  it('strips partial delimited fragments', () => {
    const text = 'TOOL_CALL } END_TOOL_CALL'
    expect(stripResidualToolMarkup(text)).toBe('')
  })

  it('strips XML tool_call blocks', () => {
    const text = 'Hi <tool_call><function=execute_code></function></tool_call> there'
    expect(stripResidualToolMarkup(text)).toBe('Hi there')
  })
})
