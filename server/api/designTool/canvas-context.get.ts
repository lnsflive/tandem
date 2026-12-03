import { getActiveAdapter } from '../../utils/designTool/adapter'
import { readCredentialsOptional } from '../../utils/designTool/credentials'
import { executePenpotPluginCode } from '../../utils/penpot/executePluginCode'
import {
  normalizePenpotCanvasContext,
  READ_PENPOT_CANVAS_CONTEXT_CODE,
  type PenpotCanvasContext
} from '../../utils/penpotCanvasContext'

export interface CanvasContextResponse {
  connected: boolean
  message: string
  workspace: PenpotCanvasContext | null
}

export default defineEventHandler(async (event): Promise<CanvasContextResponse> => {
  const adapter = await getActiveAdapter()
  if (adapter.id !== 'penpot') {
    return { connected: false, message: 'Canvas sync is Penpot-only.', workspace: null }
  }

  const credentials = readCredentialsOptional(event)
  const exec = await executePenpotPluginCode(
    adapter.id,
    credentials,
    READ_PENPOT_CANVAS_CONTEXT_CODE
  )

  if (!exec.pluginConnected) {
    return {
      connected: false,
      message: exec.error ?? 'Penpot MCP plugin not connected in the canvas iframe.',
      workspace: null
    }
  }

  if (!exec.ok) {
    return {
      connected: false,
      message: exec.error ?? 'Canvas sync failed.',
      workspace: null
    }
  }

  const workspace = normalizePenpotCanvasContext(exec.result)
  if (!workspace) {
    return {
      connected: true,
      message: 'Plugin connected but no file is open on the canvas.',
      workspace: null
    }
  }

  return {
    connected: true,
    message: 'Canvas context synced.',
    workspace
  }
})
