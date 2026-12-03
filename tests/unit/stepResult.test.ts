import { describe, expect, it } from 'vitest'
import {
  detectOutputError,
  parseToolStepResult,
  stepFailed
} from '../../server/utils/agent/stepResult'

describe('stepResult', () => {
  it('detects plugin disconnected errors', () => {
    expect(detectOutputError('No plugin instance connected')).toContain('No plugin instance connected')
  })

  it('parses tool error objects from native handlers', () => {
    const parsed = parseToolStepResult({
      error: 'MCP is not configured.',
      output: null
    })
    expect(parsed.error).toBe('MCP is not configured.')
    expect(stepFailed({ output: parsed.output, error: parsed.error })).toBe(true)
  })

  it('marks pending approval separately from failures', () => {
    const parsed = parseToolStepResult('{"status":"pending_approval","action":"design_execute_code"}')
    expect(parsed.pendingApproval).toBe(true)
    expect(stepFailed({ output: parsed.output, pendingApproval: true })).toBe(false)
  })
})
