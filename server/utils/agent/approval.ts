import type { TandemActionPolicy, TandemActionRisk } from './tandemActions'
import { getTandemActionPolicy } from './tandemActions'

export interface ApprovalContext {
  /** Action names the client explicitly approved for this request. */
  approvedActions?: string[]
  /** When true, skip approval for write/asset actions (not code-exec unless also set). */
  autoApproveWrites?: boolean
  /** When true, skip approval for all actions including code-exec. */
  autoApproveAll?: boolean
}

export interface ApprovalDecision {
  approved: boolean
  requiresApproval: boolean
  reason?: string
  risk: TandemActionRisk
}

/**
 * Decide whether a Tandem action may execute on this request.
 *
 * Read actions always run automatically. Write/asset/code-exec actions require
 * explicit approval unless the server or client opts into auto-approval.
 */
export function evaluateActionApproval(
  actionName: string,
  context: ApprovalContext = {}
): ApprovalDecision {
  const policy = getTandemActionPolicy(actionName)
  if (!policy) {
    return {
      approved: false,
      requiresApproval: true,
      risk: 'write',
      reason: `Unknown Tandem action "${actionName}".`
    }
  }

  if (!policy.requiresApproval || policy.risk === 'read') {
    return {
      approved: true,
      requiresApproval: false,
      risk: policy.risk
    }
  }

  const envAutoAll = process.env.TANDEM_AUTO_APPROVE_ALL === '1'
  const envAutoWrites = process.env.TANDEM_AUTO_APPROVE_WRITES === '1'

  if (context.autoApproveAll || envAutoAll) {
    return { approved: true, requiresApproval: false, risk: policy.risk }
  }

  if (
    (context.autoApproveWrites || envAutoWrites)
    && policy.risk !== 'code-exec'
  ) {
    return { approved: true, requiresApproval: false, risk: policy.risk }
  }

  if (context.approvedActions?.includes(actionName)) {
    return { approved: true, requiresApproval: false, risk: policy.risk }
  }

  return {
    approved: false,
    requiresApproval: true,
    risk: policy.risk,
    reason: approvalReason(policy)
  }
}

function approvalReason(policy: TandemActionPolicy): string {
  return [
    `Action "${policy.name}" requires user approval (${policy.risk}).`,
    'Ask the user to confirm, then retry with approvedActions including this action name.'
  ].join(' ')
}

export function formatPendingApprovalMessage(actionName: string, reason: string): string {
  return JSON.stringify({
    status: 'pending_approval',
    action: actionName,
    message: reason
  })
}
