import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateText,
  streamText,
  type UIMessage
} from 'ai'
import { stripResidualToolMarkup } from '../../../utils/stripToolMarkup'
import { resolveAgentContext } from '../../../utils/agent/resolveAgentContext'
import { runTandemAgent, summarizeTandemSteps } from '../../../utils/agent/runTandemAgent'
import { stepsHaveFailures } from '../../../utils/agent/stepResult'
import { listEditorActionNames } from '../../../utils/agent/tandemActions'
import { resolveApprovalContext, approvedActionsFromUserMessage } from '../../../utils/agent/resolveApprovalContext'
import { readCredentialsOptional } from '../../../utils/designTool/credentials'
import { getActiveAdapter } from '../../../utils/designTool/adapter'
import { getDefaultModel } from '../../../utils/providers'
import { buildTandemSystemPrompt, type TandemChatContext } from '../../../utils/systemPrompt'

interface ChatRequestBody {
  messages?: UIMessage[]
  context?: TandemChatContext
  /** Tandem action names the user approved for this request. */
  approvedActions?: string[]
  autoApproveWrites?: boolean
  autoApproveAll?: boolean
}

export default defineEventHandler(async (event) => {
  const body = await readBody<ChatRequestBody>(event)
  const { messages, context, approvedActions, autoApproveWrites, autoApproveAll } = body

  if (!messages?.length) {
    throw createError({ statusCode: 400, message: 'messages required' })
  }

  const model = getDefaultModel()
  const adapter = await getActiveAdapter()
  const credentials = readCredentialsOptional(event)
  const chatContext: TandemChatContext = {
    ...context,
    adapterId: adapter.id
  }

  const agentContext = resolveAgentContext({
    adapterId: adapter.id,
    fileName: context?.fileName,
    pageName: context?.pageName
  })

  const workspacePrompt = buildTandemSystemPrompt(chatContext)

  const system = [agentContext.preamble, workspacePrompt].join('\n\n')
  const modelMessages = await convertToModelMessages(messages)

  const lastUserText = [...messages].reverse().find(m => m.role === 'user')
  const lastUserPart = lastUserText?.parts?.find(p => p.type === 'text')
  const lastUserMessage = lastUserPart && 'text' in lastUserPart ? lastUserPart.text : ''

  const approval = resolveApprovalContext({
    approvedActions: approvedActions ?? approvedActionsFromUserMessage(lastUserMessage),
    autoApproveWrites,
    autoApproveAll
  })

  let agentResult
  try {
    agentResult = await runTandemAgent({
      model,
      system,
      messages: modelMessages,
      adapterId: adapter.id,
      credentials,
      context: chatContext,
      approval
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    if (/ECONNREFUSED|Cannot connect to API|fetch failed|ENOTFOUND/i.test(message)) {
      throw createError({
        statusCode: 503,
        message: `LLM unreachable at ${process.env.OPENAI_BASE_URL ?? 'OPENAI_BASE_URL'}. `
          + 'Start LM Studio/Ollama and verify OPENAI_BASE_URL in .env matches the running host.'
      })
    }
    throw err
  }

  setHeader(event, 'x-tandem-mcp-available', agentResult.mcpAvailable ? '1' : '0')
  setHeader(event, 'x-tandem-actions', listEditorActionNames().join(','))
  if (agentResult.steps.length) {
    setHeader(
      event,
      'x-tandem-actions-used',
      agentResult.steps.map(s => s.toolCall.name).join(',')
    )
  }
  if (agentResult.pendingApprovals.length) {
    setHeader(event, 'x-tandem-pending-approvals', agentResult.pendingApprovals.join(','))
  }

  if (!agentResult.mcpAvailable) {
    console.warn('[tandem] chat running without MCP (advice-only)')
  }

  const synthesisSystem = [
    system,
    'Respond in plain prose only.',
    'Never output TOOL_CALL, END_TOOL_CALL, <tool_call>, or XML tool syntax.',
    'Tool execution already happened server-side when results were provided.'
  ].join('\n\n')

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const prelude: string[] = []

      if (agentResult.steps.length) {
        prelude.push(summarizeTandemSteps(agentResult.steps))
      }

      if (agentResult.pendingApprovals.length) {
        prelude.push(
          [
            'Some canvas edits require approval before they can run.',
            `Pending: ${agentResult.pendingApprovals.join(', ')}.`,
            'Turn on auto-approve in Settings, or confirm the action and send again.'
          ].join(' ')
        )
      }

      if (agentResult.pendingApprovals.length) {
        const textId = crypto.randomUUID()
        const full = prelude.join('\n\n')
        writer.write({ type: 'text-start', id: textId })
        writer.write({ type: 'text-delta', id: textId, delta: full })
        writer.write({ type: 'text-end', id: textId })
        return
      }

      const streamMessages = agentResult.steps.length
        ? [
            ...modelMessages,
            {
              role: 'user' as const,
              content: [
                'Tandem executed the requested action(s). Results:',
                '',
                summarizeTandemSteps(agentResult.steps),
                '',
                stepsHaveFailures(agentResult.steps)
                  ? 'Some actions FAILED or the Penpot MCP plugin is not connected. Report failures honestly. Do NOT claim shapes were created or modified unless the tool result confirms success.'
                  : 'Respond directly to my original request using these results. Only describe canvas changes that the tool results confirm.'
              ].join('\n')
            }
          ]
        : modelMessages

      if (agentResult.steps.length) {
        const synthesis = await generateText({
          model,
          system: synthesisSystem,
          messages: streamMessages
        })
        const body = stripResidualToolMarkup(synthesis.text)
        const full = [prelude.join('\n\n'), body].filter(Boolean).join('\n\n')
        const textId = crypto.randomUUID()
        writer.write({ type: 'text-start', id: textId })
        writer.write({ type: 'text-delta', id: textId, delta: full })
        writer.write({ type: 'text-end', id: textId })
        return
      }

      const result = streamText({
        model,
        system: synthesisSystem,
        messages: streamMessages
      })
      result.consumeStream()
      writer.merge(result.toUIMessageStream())
    }
  })

  return createUIMessageStreamResponse({ stream })
})
