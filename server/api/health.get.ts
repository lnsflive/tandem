import { getTandemEnv } from '../utils/providers'

export default defineEventHandler(() => {
  const env = getTandemEnv()

  return {
    ok: true,
    llm: {
      baseUrl: env.openaiBaseUrl,
      model: env.llmChatModel,
      configured: Boolean(env.openaiBaseUrl && env.llmChatModel)
    },
    designTool: {
      id: env.designToolId,
      label: env.designToolLabel,
      baseUrl: env.designToolBaseUrl,
      configured: Boolean(env.designToolBaseUrl),
      defaultWorkspace: env.defaultWorkspace
    },
    agent: env.agent,
    penpot: env.penpot
  }
})
