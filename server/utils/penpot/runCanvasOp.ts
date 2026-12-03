import type { H3Event } from 'h3'
import { getActiveAdapter } from '../designTool/adapter'
import { readCredentialsOptional } from '../designTool/credentials'
import { getCanvasOp, listCanvasOps } from './canvasOps'
import { executePenpotPluginCode } from './executePluginCode'

export interface CanvasOpResponse {
  ok: boolean
  op: string
  pluginConnected: boolean
  result: unknown
  log?: string
  error?: string
}

export async function runCanvasOp(
  event: H3Event,
  opId: string,
  params: Record<string, unknown> = {}
): Promise<CanvasOpResponse> {
  const op = getCanvasOp(opId)
  if (!op) {
    throw createError({ statusCode: 404, message: `Unknown canvas op: ${opId}` })
  }

  const adapter = await getActiveAdapter()
  if (adapter.id !== 'penpot') {
    return {
      ok: false,
      op: opId,
      pluginConnected: false,
      result: null,
      error: 'Canvas ops are Penpot-only.'
    }
  }

  const credentials = readCredentialsOptional(event)
  const code = op.buildCode(params)
  const exec = await executePenpotPluginCode(adapter.id, credentials, code)

  let result = exec.result
  if (exec.ok && op.normalize) {
    result = op.normalize(result)
  }

  return {
    ok: exec.ok,
    op: opId,
    pluginConnected: exec.pluginConnected,
    result,
    log: exec.log,
    error: exec.error
  }
}

export function canvasOpsCatalog() {
  return listCanvasOps()
}
