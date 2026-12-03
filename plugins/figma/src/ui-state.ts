export type ApprovalMode = 'allow' | 'ask'
export type RunOutcome = 'completed' | 'stopped' | 'failed'

export interface SavedApprovalSettings {
  approvalMode?: ApprovalMode
  requireApproval?: boolean
}

export const DEFAULT_REQUEST_TIMEOUT_MS = 600_000
export const DEFAULT_MAX_TOKENS = 8192
export const DEFAULT_TEMPERATURE = 0.2

export function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback
}

export function contextUsagePercent(promptTokens: number, maxModelLen?: number, reservedTokens = DEFAULT_MAX_TOKENS): number | null {
  if (!maxModelLen || maxModelLen <= reservedTokens) return null
  return Math.min(100, Math.round((promptTokens / (maxModelLen - reservedTokens)) * 100))
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

export function collapseRepeatedParagraphs(text: string): string {
  const paragraphs = text.trim().split(/\n\s*\n/).map(part => part.trim()).filter(Boolean)
  if (paragraphs.length < 2) return text.trim()
  const result: string[] = []
  for (const paragraph of paragraphs) {
    if (result[result.length - 1] !== paragraph) result.push(paragraph)
  }
  return result.join('\n\n')
}

export function resolveApprovalMode(saved?: SavedApprovalSettings | null): ApprovalMode {
  if (saved?.approvalMode === 'ask' || saved?.approvalMode === 'allow') return saved.approvalMode
  if (saved?.requireApproval === true) return 'ask'
  return 'allow'
}

export function activitySummary(
  outcome: RunOutcome,
  actionCount: number,
  failedActionCount: number
): string {
  const actions = `${actionCount} Figma action${actionCount === 1 ? '' : 's'}`
  if (outcome === 'stopped') return `■ Stopped · ${actions}`
  if (outcome === 'failed') return `✗ Failed · ${actions}`
  if (failedActionCount) {
    return `⚠ Completed with errors · ${failedActionCount} of ${actions} failed`
  }
  return `✓ Completed · ${actions}`
}
