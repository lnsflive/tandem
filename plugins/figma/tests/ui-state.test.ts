import { describe, expect, it } from 'vitest'
import {
  activitySummary,
  collapseRepeatedParagraphs,
  contextUsagePercent,
  estimateTokens,
  resolveApprovalMode
} from '../src/ui-state'

describe('resolveApprovalMode', () => {
  it('preserves approval consent from legacy saved settings', () => {
    expect(resolveApprovalMode({ requireApproval: true })).toBe('ask')
    expect(resolveApprovalMode({ requireApproval: false })).toBe('allow')
  })

  it('prefers the current approval mode and defaults new installs to allow', () => {
    expect(resolveApprovalMode({ approvalMode: 'allow', requireApproval: true })).toBe('allow')
    expect(resolveApprovalMode({ approvalMode: 'ask' })).toBe('ask')
    expect(resolveApprovalMode()).toBe('allow')
  })
})

describe('activitySummary', () => {
  it('does not present completed turns with failed actions as successful', () => {
    expect(activitySummary('completed', 2, 1)).toBe('⚠ Completed with errors · 1 of 2 Figma actions failed')
  })

  it('reports fully successful, stopped, and failed turns', () => {
    expect(activitySummary('completed', 1, 0)).toBe('✓ Completed · 1 Figma action')
    expect(activitySummary('stopped', 1, 0)).toBe('■ Stopped · 1 Figma action')
    expect(activitySummary('failed', 1, 1)).toBe('✗ Failed · 1 Figma action')
  })
})

describe('context helpers', () => {
  it('calculates usage against context after reserving output space', () => {
    expect(contextUsagePercent(127_000, 262_144, 8_144)).toBe(50)
    expect(contextUsagePercent(100, undefined)).toBeNull()
    expect(estimateTokens('12345678')).toBe(2)
  })

  it('collapses only adjacent exact duplicate paragraphs', () => {
    expect(collapseRepeatedParagraphs('Answer\n\nAnswer\n\nDetails')).toBe('Answer\n\nDetails')
    expect(collapseRepeatedParagraphs('A\n\nB\n\nA')).toBe('A\n\nB\n\nA')
  })
})
