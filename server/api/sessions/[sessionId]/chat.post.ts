import { createOpenAI } from '@ai-sdk/openai'
import { convertToModelMessages, streamText, type UIMessage } from 'ai'
import { resolveAgentContext } from '../../../utils/agent/resolveAgentContext'
import { runTandemAgent } from '../../../utils/agent/runTandemAgent'
import { readCredentialsOptional } from '../../../utils/designTool/credentials'
import { getActiveAdapter } from '../../../utils/designTool/adapter'
import { buildTandemSystemPrompt } from '../../../utils/systemPrompt'

interface ChatRequestBody {
  messages?: UIMessage[]
  context?: {
    fileId?: string | null
    fileName?: string | null
    pageId?: string | null
    pageName?: string | null
    projectId?: string | null
    teamId?: string | null
    adapterId?: string | null
  }
  approvedActions?: string[]
}

export default defineEventHandler(async (event) => {
  const body = await readBody<ChatRequestBody>(event)
  const context = body.context ?? {}

  const provider = createOpenAI({
    baseURL: process.env.OPENAI_BASE_URL,
    apiKey: process.env.OPENAI_API_KEY || 'local'
  })

  const model = provider.chat(process.env.LLM_CHAT_MODEL || 'gpt-4o-mini')
  const adapter = await getActiveAdapter()
  const credentials = readCredentialsOptional(event)

  const agentContext = resolveAgentContext({
    adapterId: context.adapterId ?? adapter.id,
    fileName: context.fileName,
    pageName: context.pageName
  })

  const system = [
    agentContext.preamble,
    buildTandemSystemPrompt({
      ...context,
      adapterId: context.adapterId ?? adapter.id
    })
  ].join('\n\n')

  const agentResult = await runTandemAgent({
    model,
    system,
    messages: await convertToModelMessages(body.messages ?? []),
    adapterId: context.adapterId ?? adapter.id,
    credentials,
    context: { ...context, adapterId: context.adapterId ?? adapter.id },
    approval: { approvedActions: body.approvedActions }
  })

  setHeader(event, 'x-tandem-mcp-available', agentResult.mcpAvailable ? '1' : '0')

  const result = streamText({
    model,
    system,
    messages: agentResult.steps.length ? agentResult.messages : await convertToModelMessages(body.messages ?? [])
  })

  return result.toUIMessageStreamResponse()
})
