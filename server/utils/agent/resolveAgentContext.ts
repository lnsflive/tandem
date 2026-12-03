import { formatPolicyPackForContext, loadDesignPolicyPack } from './loadPolicyPack'

export interface AgentContextInput {
  adapterId?: string | null
  fileName?: string | null
  pageName?: string | null
  userContext?: string | null
}

export interface ResolvedAgentContext {
  preamble: string
}

/**
 * Build the managed Tandem instruction preamble that is sent with every chat
 * request. This is intentionally not tied to one conversation because users can
 * refresh, switch files, or use local browser-only state.
 *
 * In providers where true system messages are unavailable or unreliable, prepend
 * this to the first instruction in the server chat loop.
 */
export function resolveAgentContext(input: AgentContextInput): ResolvedAgentContext {
  const policyPack = loadDesignPolicyPack()
  const policyText = formatPolicyPackForContext(policyPack)

  const managed = [
    process.env.TANDEM_AGENT_PREAMBLE,
    input.adapterId ? `Current design adapter: ${input.adapterId}.` : null,
    input.fileName ? `Current design file: ${input.fileName}.` : null,
    input.pageName ? `Current design page: ${input.pageName}.` : null,
    input.userContext?.trim() || null,
    policyText || null,
    tandemActionInstructions()
  ]
    .filter(Boolean)
    .join('\n\n')

  return {
    preamble: managed || defaultTandemPreamble()
  }
}

function defaultTandemPreamble() {
  const policyText = formatPolicyPackForContext(loadDesignPolicyPack())

  return [
    'You are Tandem, a browser-based AI design pair for non-technical users.',
    'Help the user work inside their design tool without requiring an IDE.',
    'Prefer existing brand tokens and standard Nuxt UI components when generating code.',
    'Do not invent one-off colors, spacing, typography, or components when a token or approved component exists.',
    'When a design-tool action is needed, request a Tandem action instead of claiming the change was made.',
    policyText,
    tandemActionInstructions()
  ].filter(Boolean).join('\n\n')
}

function tandemActionInstructions() {
  return [
    'Use Tandem API actions only. Do not invent raw HTTP requests, raw MCP calls, or adapter-specific tool names.',
    'Available Tandem actions: design_overview, design_api_info, design_export_shape, design_import_image, design_execute_code.',
    'When native tool calling is unavailable, request one action using exactly: TOOL_CALL {"name":"design_overview","arguments":{}} END_TOOL_CALL',
    'Use design_overview before making non-trivial edits when current file context is missing.',
    'When canvas edits require approval, tell the user to use the Approve button in the chat UI — do not ask them to type "yes" or "approved".',
    'Use design_execute_code when the user asks to draw, move, style, or otherwise edit the canvas.'
  ].join('\n')
}
