import { z } from 'zod'

export type ToolRisk = 'read' | 'write' | 'asset' | 'code-exec'

export interface PenpotMcpToolPolicy {
  name: string
  description: string
  risk: ToolRisk
  availableInRemote: boolean
  requiresApproval: boolean
  schema: z.ZodTypeAny
}

/**
 * Penpot MCP tool names documented by Penpot.
 *
 * Tandem keeps these as policy metadata instead of reimplementing Penpot's
 * tools. The actual execution should be delegated to the configured Penpot MCP
 * server after args are validated and policy checks pass.
 */
export const penpotMcpTools: Record<string, PenpotMcpToolPolicy> = {
  execute_code: {
    name: 'execute_code',
    description: 'Execute Penpot Plugin API code against the active MCP-connected Penpot page.',
    risk: 'code-exec',
    availableInRemote: true,
    requiresApproval: true,
    schema: z.record(z.string(), z.unknown())
  },

  high_level_overview: {
    name: 'high_level_overview',
    description: 'Read a high-level overview of the active Penpot file/page.',
    risk: 'read',
    availableInRemote: true,
    requiresApproval: false,
    schema: z.record(z.string(), z.unknown()).default({})
  },

  penpot_api_info: {
    name: 'penpot_api_info',
    description: 'Read information about the Penpot API available to MCP code execution.',
    risk: 'read',
    availableInRemote: true,
    requiresApproval: false,
    schema: z.record(z.string(), z.unknown()).default({})
  },

  export_shape: {
    name: 'export_shape',
    description: 'Export a shape from Penpot. Remote mode may restrict export destinations.',
    risk: 'asset',
    availableInRemote: true,
    requiresApproval: false,
    schema: z.record(z.string(), z.unknown())
  },

  import_image: {
    name: 'import_image',
    description: 'Import an image into Penpot. Remote mode does not support local path imports.',
    risk: 'asset',
    availableInRemote: false,
    requiresApproval: true,
    schema: z.record(z.string(), z.unknown())
  }
}

export function getPenpotMcpToolPolicy(name: string) {
  return penpotMcpTools[name] ?? null
}

export function listAllowedPenpotMcpTools() {
  return Object.values(penpotMcpTools)
}
