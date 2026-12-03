import { createOpenAI } from '@ai-sdk/openai'
import type { LanguageModel } from 'ai'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw createError({
      statusCode: 500,
      message: `${name} must be set in .env`
    })
  }
  return value
}

export function getDefaultModel(): LanguageModel {
  const baseURL = requireEnv('OPENAI_BASE_URL')
  const model = requireEnv('LLM_CHAT_MODEL')
  const apiKey = process.env.OPENAI_API_KEY ?? 'not-needed'

  const openai = createOpenAI({ baseURL, apiKey })
  // Use chat completions (/v1/chat/completions). The default openai(model)
  // path targets the Responses API (/v1/responses), which LM Studio and most
  // local OpenAI-compatible servers do not implement.
  return openai.chat(model)
}

const ADAPTER_LABELS: Record<string, string> = {
  penpot: 'Penpot',
  figma: 'Figma'
}

/**
 * Server-side configuration surface for /api/health and the design-tool
 * proxy. Each user authenticates to the design tool themselves; the
 * server only carries adapter id + host + LLM info.
 */
export function getTandemEnv() {
  const designToolId = process.env.DESIGN_TOOL?.toLowerCase() || 'penpot'
  // Accept both the new generic name and a tool-specific override for
  // the host (DESIGN_TOOL_BASE_URL takes precedence).
  const designToolBaseUrl = process.env.DESIGN_TOOL_BASE_URL
    ?? process.env.PENPOT_BASE_URL
    ?? process.env.FIGMA_BASE_URL
    ?? (designToolId === 'figma' ? 'https://www.figma.com' : null)

  return {
    openaiBaseUrl: process.env.OPENAI_BASE_URL ?? null,
    openaiApiKey: process.env.OPENAI_API_KEY ?? 'not-needed',
    llmChatModel: process.env.LLM_CHAT_MODEL ?? null,
    designToolId,
    designToolLabel: ADAPTER_LABELS[designToolId] ?? designToolId,
    designToolBaseUrl,
    penpotMcpPath: process.env.PENPOT_MCP_PATH ?? '/mcp/stream',
    figmaMcpUrl: process.env.FIGMA_MCP_URL ?? 'https://mcp.figma.com/mcp',
    defaultWorkspace: readDefaultWorkspace(designToolId),
    agent: {
      /** Default on; set TANDEM_REQUIRE_APPROVAL=1 to force approval gates. */
      autoApproveAll: process.env.TANDEM_REQUIRE_APPROVAL !== '1',
      requireApproval: process.env.TANDEM_REQUIRE_APPROVAL === '1'
    },
    penpot: {
      proxyPath: process.env.TANDEM_PENPOT_PROXY === '1' ? '/penpot' : ''
    }
  }
}

function readDefaultWorkspace(adapterId: string) {
  if (adapterId === 'figma') {
    const fileId = process.env.FIGMA_DEFAULT_FILE_KEY ?? null
    const pageId = process.env.FIGMA_DEFAULT_NODE_ID ?? null
    if (!fileId) return null
    return { teamId: null, projectId: null, fileId, pageId }
  }

  const teamId = process.env.PENPOT_DEFAULT_TEAM_ID ?? null
  const fileId = process.env.PENPOT_DEFAULT_FILE_ID ?? null
  const pageId = process.env.PENPOT_DEFAULT_PAGE_ID ?? null
  const projectId = process.env.PENPOT_DEFAULT_PROJECT_ID ?? null
  if (!teamId || !fileId) return null
  return { teamId, projectId, fileId, pageId }
}
