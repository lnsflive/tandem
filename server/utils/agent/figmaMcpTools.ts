import { z } from 'zod'
import type { ToolRisk } from './penpotMcpTools'

export interface FigmaMcpToolPolicy {
  name: string
  description: string
  risk: ToolRisk
  requiresApproval: boolean
  schema: z.ZodTypeAny
}

/**
 * Figma MCP tool policy metadata. Tandem delegates execution to the hosted
 * Figma MCP server after args are validated and approval checks pass.
 */
export const figmaMcpTools: Record<string, FigmaMcpToolPolicy> = {
  get_metadata: {
    name: 'get_metadata',
    description: 'Read metadata for a Figma file or node.',
    risk: 'read',
    requiresApproval: false,
    schema: z.record(z.string(), z.unknown()).default({})
  },

  get_design_context: {
    name: 'get_design_context',
    description: 'Read design context, components, and API hints for a Figma node.',
    risk: 'read',
    requiresApproval: false,
    schema: z.record(z.string(), z.unknown()).default({})
  },

  use_figma: {
    name: 'use_figma',
    description: 'Execute Figma Plugin API operations against the active file.',
    risk: 'code-exec',
    requiresApproval: true,
    schema: z.record(z.string(), z.unknown())
  },

  generate_figma_design: {
    name: 'generate_figma_design',
    description: 'Generate or update Figma design content from a description or screenshot.',
    risk: 'write',
    requiresApproval: true,
    schema: z.record(z.string(), z.unknown())
  }
}

export function getFigmaMcpToolPolicy(name: string) {
  return figmaMcpTools[name] ?? null
}
