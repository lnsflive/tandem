export interface AgentStepLike {
  output: unknown
  error?: string
  pendingApproval?: boolean
}

const FAILURE_PATTERNS = [
  /no plugin instance connected/i,
  /tool execution failed/i,
  /mcp is not configured/i,
  /plugin not connected/i,
  /ECONNREFUSED/i
]

export function detectOutputError(output: unknown): string | undefined {
  if (output == null) return undefined

  if (typeof output === 'string') {
    for (const pattern of FAILURE_PATTERNS) {
      if (pattern.test(output)) return output
    }
    try {
      return detectOutputError(JSON.parse(output))
    } catch {
      return undefined
    }
  }

  if (typeof output === 'object') {
    const record = output as Record<string, unknown>
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error
    }
    if (record.isError === true && typeof record.content === 'string') {
      return record.content
    }
    if (typeof record.message === 'string') {
      for (const pattern of FAILURE_PATTERNS) {
        if (pattern.test(record.message)) return record.message
      }
    }
  }

  return undefined
}

export function parseToolStepResult(output: unknown): {
  output: unknown
  error?: string
  pendingApproval?: boolean
} {
  if (typeof output === 'string') {
    if (output.includes('pending_approval')) {
      return { output, pendingApproval: true }
    }
    const error = detectOutputError(output)
    return error ? { output, error } : { output }
  }

  if (output && typeof output === 'object') {
    const record = output as Record<string, unknown>
    if (record.status === 'pending_approval') {
      return { output, pendingApproval: true }
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return { output: record.output ?? null, error: record.error }
    }
    const nestedError = detectOutputError(output)
    if (nestedError) return { output, error: nestedError }
  }

  return { output }
}

export function stepFailed(step: AgentStepLike): boolean {
  if (step.pendingApproval) return false
  if (step.error) return true
  return Boolean(detectOutputError(step.output))
}

export function stepsHaveFailures(steps: AgentStepLike[]): boolean {
  return steps.some(stepFailed)
}
