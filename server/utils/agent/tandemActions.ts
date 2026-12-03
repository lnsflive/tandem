import { z } from 'zod'
import { getFigmaMcpToolPolicy } from './figmaMcpTools'
import { getPenpotMcpToolPolicy } from './penpotMcpTools'

export type TandemActionRisk = 'read' | 'write' | 'asset' | 'code-exec'

export interface TandemActionPolicy {
  name: string
  description: string
  risk: TandemActionRisk
  requiresApproval: boolean
  schema: z.ZodTypeAny
}

export interface AdapterToolMapping {
  adapterId: string
  toolName: string
  policy: {
    name: string
    description: string
    risk: TandemActionRisk
    requiresApproval: boolean
  }
}

/**
 * Model-facing action registry.
 *
 * The model should request these Tandem API actions, not raw Penpot/Figma MCP
 * calls. Tandem then validates policy and maps the action to the active design
 * adapter behind server middleware.
 */
export const tandemActions: Record<string, TandemActionPolicy> = {
  design_overview: {
    name: 'design_overview',
    description: 'Read a high-level overview of the active design file/page.',
    risk: 'read',
    requiresApproval: false,
    schema: z.object({}).passthrough()
  },

  design_api_info: {
    name: 'design_api_info',
    description: 'Read available design-tool API information for the active adapter.',
    risk: 'read',
    requiresApproval: false,
    schema: z.object({}).passthrough()
  },

  design_export_shape: {
    name: 'design_export_shape',
    description: 'Export a shape from the active design file.',
    risk: 'asset',
    requiresApproval: false,
    schema: z.object({}).passthrough()
  },

  design_import_image: {
    name: 'design_import_image',
    description: 'Import an image into the active design file.',
    risk: 'asset',
    requiresApproval: true,
    schema: z.object({}).passthrough()
  },

  design_execute_code: {
    name: 'design_execute_code',
    description: 'Execute adapter-specific design-tool code through Tandem policy middleware.',
    risk: 'code-exec',
    requiresApproval: true,
    schema: z.object({}).passthrough()
  }
}

const penpotActionMap: Record<string, string> = {
  design_overview: 'high_level_overview',
  design_api_info: 'penpot_api_info',
  design_export_shape: 'export_shape',
  design_import_image: 'import_image',
  design_execute_code: 'execute_code'
}

const figmaActionMap: Record<string, string> = {
  design_overview: 'get_metadata',
  design_api_info: 'get_design_context',
  design_export_shape: 'use_figma',
  design_import_image: 'use_figma',
  design_execute_code: 'use_figma'
}

const penpotReverseMap = invertMap(penpotActionMap)
const figmaReverseMap = invertMap(figmaActionMap)

export function getTandemActionPolicy(name: string) {
  return tandemActions[name] ?? null
}

export function listTandemActionNames(): string[] {
  return Object.keys(tandemActions)
}

const CORE_EDITOR_ACTIONS = [
  'design_overview',
  'design_api_info',
  'design_execute_code'
] as const

const ASSET_ACTIONS = [
  'design_export_shape',
  'design_import_image'
] as const

/**
 * Actions exposed to the model for in-editor work. Asset import/export are
 * omitted unless TANDEM_ENABLE_ASSET_ACTIONS=1.
 */
export function listEditorActionNames(): string[] {
  const names: string[] = [...CORE_EDITOR_ACTIONS]
  if (process.env.TANDEM_ENABLE_ASSET_ACTIONS === '1') {
    names.push(...ASSET_ACTIONS)
  }
  return names.filter(name => tandemActions[name])
}

export function resolveAdapterToolToTandemAction(adapterId: string, toolName: string): string | null {
  const reverse = adapterId === 'figma' ? figmaReverseMap : penpotReverseMap
  return reverse[toolName] ?? null
}

export function mapTandemActionToAdapterTool(actionName: string, adapterId: string): AdapterToolMapping | null {
  const actionPolicy = getTandemActionPolicy(actionName)
  if (!actionPolicy) return null

  const actionMap = adapterId === 'figma' ? figmaActionMap : penpotActionMap
  const adapterToolName = actionMap[actionName]
  if (!adapterToolName) return null

  const adapterPolicy = adapterId === 'figma'
    ? getFigmaMcpToolPolicy(adapterToolName)
    : getPenpotMcpToolPolicy(adapterToolName)

  if (!adapterPolicy) return null

  return {
    adapterId,
    toolName: adapterToolName,
    policy: {
      name: adapterPolicy.name,
      description: adapterPolicy.description,
      risk: adapterPolicy.risk,
      requiresApproval: adapterPolicy.requiresApproval
    }
  }
}

export function validateTandemActionArgs(actionName: string, args: Record<string, unknown>) {
  const policy = getTandemActionPolicy(actionName)
  if (!policy) {
    return { ok: false as const, error: `Unknown Tandem action "${actionName}".` }
  }

  const parsed = policy.schema.safeParse(args)
  if (!parsed.success) {
    return {
      ok: false as const,
      error: parsed.error.issues.map(i => i.message).join('; ')
    }
  }

  return { ok: true as const, args: parsed.data as Record<string, unknown> }
}

function invertMap(map: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [action, tool] of Object.entries(map)) {
    out[tool] = action
  }
  return out
}
