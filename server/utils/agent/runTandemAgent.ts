import { tool, zodSchema, type LanguageModel, type ModelMessage, type ToolSet } from 'ai'
import { z } from 'zod/v4'
import type { DesignToolCredentials } from '../designTool/types'
import type { TandemChatContext } from '../systemPrompt'
import type { ApprovalContext } from './approval'
import { executeTandemAction, getTandemMcpClient } from './mcpClient'
import {
  normalizeToolCalls,
  type NormalizedToolCall
} from './normalizeToolCalls'
import { stripResidualToolMarkup } from '../stripToolMarkup'
import { listEditorActionNames, tandemActions } from './tandemActions'
import { detectOutputError, parseToolStepResult, stepFailed } from './stepResult'

export interface TandemAgentStep {
  toolCall: NormalizedToolCall
  output: unknown
  error?: string
  pendingApproval?: boolean
}

export interface RunTandemAgentOptions {
  model: LanguageModel
  system: string
  messages: ModelMessage[]
  adapterId: string
  credentials: DesignToolCredentials
  context?: TandemChatContext
  approval?: ApprovalContext
  maxSteps?: number
}

export interface RunTandemAgentResult {
  text: string
  messages: ModelMessage[]
  steps: TandemAgentStep[]
  mcpAvailable: boolean
  pendingApprovals: string[]
}

const DEFAULT_MAX_STEPS = 8

/**
 * Build AI SDK tools that expose Tandem actions to the model.
 * Execution is delegated to executeTandemAction (policy + MCP wrapper).
 */
export function buildTandemActionTools(opts: {
  adapterId: string
  credentials: DesignToolCredentials
  context?: TandemChatContext
  approval?: ApprovalContext
}): ToolSet {
  const tools: ToolSet = {}

  for (const name of listEditorActionNames()) {
    const policy = tandemActions[name]!
    tools[name] = tool({
      description: policy.description,
      inputSchema: zodSchema(z.object({}).passthrough()),
      execute: async (input: Record<string, unknown>) => {
        const result = await executeTandemAction(
          name,
          input as Record<string, unknown>,
          opts
        )
        if (result.error) {
          return { error: result.error, output: result.output }
        }
        return result.output
      }
    })
  }

  return tools
}

async function executeNormalizedCalls(
  calls: NormalizedToolCall[],
  opts: RunTandemAgentOptions
): Promise<{ steps: TandemAgentStep[], pendingApprovals: string[] }> {
  const steps: TandemAgentStep[] = []
  const pendingApprovals: string[] = []

  for (const call of calls) {
    const execution = await executeTandemAction(
      call.name,
      call.arguments,
      {
        adapterId: opts.adapterId,
        credentials: opts.credentials,
        context: opts.context,
        approval: opts.approval
      }
    )

    steps.push({
      toolCall: call,
      output: execution.output,
      error: execution.error,
      pendingApproval: execution.pendingApproval
    })

    if (execution.pendingApproval) {
      pendingApprovals.push(call.name)
    }
  }

  return { steps, pendingApprovals }
}

/**
 * Tandem agent loop:
 *
 * user message → managed preamble → model response → normalize tool calls →
 * validate Tandem action → map to adapter → enforce approval → MCP →
 * append tool result → continue → final answer
 *
 * Native tool calls run through AI SDK tool handlers. Inline/XML fallbacks
 * are parsed from assistant text and executed by Tandem directly.
 */
export async function runTandemAgent(opts: RunTandemAgentOptions): Promise<RunTandemAgentResult> {
  const { generateText, stepCountIs } = await import('ai')
  const maxSteps = opts.maxSteps ?? DEFAULT_MAX_STEPS
  const mcpClient = await getTandemMcpClient({
    adapterId: opts.adapterId,
    credentials: opts.credentials,
    context: opts.context
  })
  const mcpAvailable = mcpClient !== null

  const tools = mcpAvailable
    ? buildTandemActionTools({
        adapterId: opts.adapterId,
        credentials: opts.credentials,
        context: opts.context,
        approval: opts.approval
      })
    : undefined

  let messages = [...opts.messages]
  const steps: TandemAgentStep[] = []
  const pendingApprovals: string[] = []

  let nativeResult
  try {
    nativeResult = await generateText({
      model: opts.model,
      system: opts.system,
      messages,
      tools,
      toolChoice: tools ? 'auto' : undefined,
      stopWhen: stepCountIs(maxSteps)
    })
  } catch (err) {
    // Local OpenAI-compatible servers may reject native tool schemas. Fall back
    // to a text-only turn and rely on inline/XML tool-call parsing instead.
    if (!tools) throw err

    console.warn('[tandem] native tool calling failed, using inline fallback', err)
    nativeResult = await generateText({
      model: opts.model,
      system: opts.system,
      messages
    })
  }

  let finalText = nativeResult.text
  messages = nativeResult.response.messages

  for (const step of nativeResult.steps ?? []) {
    if (step.toolCalls?.length) {
      for (const call of step.toolCalls) {
        const rawOutput = step.toolResults?.find(r => r.toolCallId === call.toolCallId)?.output ?? null
        const parsed = parseToolStepResult(rawOutput)
        steps.push({
          toolCall: {
            id: call.toolCallId,
            name: call.toolName,
            arguments: (call.input ?? {}) as Record<string, unknown>,
            source: 'native'
          },
          output: parsed.output,
          error: parsed.error,
          pendingApproval: parsed.pendingApproval
        })
        if (parsed.pendingApproval) {
          pendingApprovals.push(call.toolName)
        }
      }
    }
  }

  const inlineCalls = normalizeToolCalls({
    adapterId: opts.adapterId,
    assistantText: finalText
  }).filter(call => !steps.some(s => s.toolCall.name === call.name))

  if (inlineCalls.length) {
    const inlineExecution = await executeNormalizedCalls(inlineCalls, opts)
    steps.push(...inlineExecution.steps)
    pendingApprovals.push(...inlineExecution.pendingApprovals)

    messages = [
      ...messages,
      {
        role: 'user',
        content: [
          'Tandem executed inline action(s) from your message. Results:',
          '',
          summarizeTandemSteps(inlineExecution.steps),
          '',
          'Continue from here. Respond directly to the original request.'
        ].join('\n')
      }
    ]

    if (!pendingApprovals.length) {
      const synthesis = await generateText({
        model: opts.model,
        system: opts.system,
        messages
      })
      finalText = synthesis.text
      messages = synthesis.response.messages
    }
  }

  if (pendingApprovals.length) {
    finalText = [
      finalText,
      '',
      'Some actions require user approval before they can run.',
      `Pending: ${pendingApprovals.join(', ')}.`,
      'Ask the user to confirm, then retry with approvedActions in the request body.'
    ].filter(Boolean).join('\n')
  }

  return {
    text: stripResidualToolMarkup(finalText),
    messages,
    steps,
    mcpAvailable,
    pendingApprovals
  }
}

export function summarizeTandemSteps(steps: TandemAgentStep[]): string {
  return steps
    .map((step) => {
      const failed = stepFailed(step)
      const status = step.pendingApproval
        ? 'pending approval'
        : failed
          ? `error: ${step.error ?? detectOutputError(step.output) ?? 'action failed'}`
          : 'ok'
      const payload = failed && !step.pendingApproval
        ? ''
        : `\n\nResult:\n\n\`\`\`json\n${JSON.stringify(step.output, null, 2)}\n\`\`\``
      return `Tandem action \`${step.toolCall.name}\` (${status})${payload}`
    })
    .join('\n\n')
}
