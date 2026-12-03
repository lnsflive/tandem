import { describe, expect, it } from 'vitest'
import {
  approvedActionsFromUserMessage,
  resolveApprovalContext
} from '../../server/utils/agent/resolveApprovalContext'
import { evaluateActionApproval } from '../../server/utils/agent/approval'

describe('resolveApprovalContext', () => {
  it('auto-approves editor actions by default', () => {
    const prevRequire = process.env.TANDEM_REQUIRE_APPROVAL
    delete process.env.TANDEM_REQUIRE_APPROVAL
    try {
      const ctx = resolveApprovalContext()
      expect(ctx.autoApproveAll).toBe(true)
      expect(evaluateActionApproval('design_execute_code', ctx).approved).toBe(true)
    } finally {
      if (prevRequire === undefined) delete process.env.TANDEM_REQUIRE_APPROVAL
      else process.env.TANDEM_REQUIRE_APPROVAL = prevRequire
    }
  })

  it('respects client opt-out', () => {
    const ctx = resolveApprovalContext({ autoApproveAll: false })
    expect(ctx.autoApproveAll).toBe(false)
    expect(evaluateActionApproval('design_execute_code', ctx).approved).toBe(false)
  })

  it('auto-approves when client opts in explicitly', () => {
    const ctx = resolveApprovalContext({ autoApproveAll: true })
    expect(ctx.autoApproveAll).toBe(true)
    expect(evaluateActionApproval('design_execute_code', ctx).approved).toBe(true)
  })

  it('requires approval when TANDEM_REQUIRE_APPROVAL=1', () => {
    const prev = process.env.TANDEM_REQUIRE_APPROVAL
    process.env.TANDEM_REQUIRE_APPROVAL = '1'
    try {
      const ctx = resolveApprovalContext({ autoApproveAll: true })
      expect(ctx.autoApproveAll).toBe(false)
      expect(evaluateActionApproval('design_execute_code', ctx).approved).toBe(false)
    } finally {
      if (prev === undefined) delete process.env.TANDEM_REQUIRE_APPROVAL
      else process.env.TANDEM_REQUIRE_APPROVAL = prev
    }
  })

  it('auto-approves when TANDEM_AUTO_APPROVE_ALL=1', () => {
    const prev = process.env.TANDEM_AUTO_APPROVE_ALL
    process.env.TANDEM_AUTO_APPROVE_ALL = '1'
    try {
      const ctx = resolveApprovalContext()
      expect(evaluateActionApproval('design_execute_code', ctx).approved).toBe(true)
    } finally {
      if (prev === undefined) delete process.env.TANDEM_AUTO_APPROVE_ALL
      else process.env.TANDEM_AUTO_APPROVE_ALL = prev
    }
  })

  it('maps short user approval replies to all actions', () => {
    expect(approvedActionsFromUserMessage('Approved')).toContain('design_execute_code')
    expect(approvedActionsFromUserMessage('draw a triangle')).toBeUndefined()
  })
})
