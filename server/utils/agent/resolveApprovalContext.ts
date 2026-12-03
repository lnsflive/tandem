import type { ApprovalContext } from './approval'
import { listTandemActionNames } from './tandemActions'

export interface ApprovalRequestBody {
  approvedActions?: string[]
  autoApproveWrites?: boolean
  autoApproveAll?: boolean
}

/**
 * Resolve approval flags for a chat request.
 *
 * Tandem's purpose is canvas editing — editor actions auto-approve by default.
 * Opt out per-request with `autoApproveAll: false` (client toggle), or set
 * `TANDEM_REQUIRE_APPROVAL=1` to force approval gates server-wide.
 */
export function resolveApprovalContext(body: ApprovalRequestBody = {}): ApprovalContext {
  const requireApproval = process.env.TANDEM_REQUIRE_APPROVAL === '1'
  const envAutoAll = process.env.TANDEM_AUTO_APPROVE_ALL === '1'
  const envAutoWrites = process.env.TANDEM_AUTO_APPROVE_WRITES === '1'

  const clientOff = body.autoApproveAll === false
  const clientOn = body.autoApproveAll === true

  const autoApproveAll = !requireApproval && !clientOff && (
    clientOn || envAutoAll || body.autoApproveAll === undefined
  )

  const autoApproveWrites = !requireApproval && (
    body.autoApproveWrites === true || envAutoWrites || autoApproveAll
  )

  return {
    approvedActions: body.approvedActions,
    autoApproveWrites,
    autoApproveAll
  }
}

const APPROVAL_KEYWORDS = /^(yes|yep|yeah|approved|approve|go ahead|do it|proceed)\.?$/i

/** When the user explicitly approves in chat, include all Tandem actions. */
export function approvedActionsFromUserMessage(text: string): string[] | undefined {
  const trimmed = text.trim()
  if (!APPROVAL_KEYWORDS.test(trimmed)) return undefined
  return listTandemActionNames()
}
