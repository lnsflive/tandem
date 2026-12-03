import type { DesignToolCredentials } from '../designTool/types'
import { resolveMcpEndpoint, resolveMcpHeaders } from '../mcp/harness'
import { callMcpTool, openMcpSession } from '../mcp/transport'
import { isPluginDisconnectedMessage, unwrapPenpotPluginResult } from './parsePluginResult'

export interface PenpotPluginExecResult {
  ok: boolean
  result: unknown
  log?: string
  pluginConnected: boolean
  error?: string
}

export async function executePenpotPluginCode(
  adapterId: string,
  credentials: DesignToolCredentials,
  code: string
): Promise<PenpotPluginExecResult> {
  const endpoint = resolveMcpEndpoint(adapterId, credentials)
  if (!endpoint) {
    return {
      ok: false,
      result: null,
      pluginConnected: false,
      error: 'Penpot MCP token required in Settings.'
    }
  }

  const extraHeaders = resolveMcpHeaders(adapterId, credentials)

  try {
    const session = await openMcpSession(endpoint, extraHeaders)
    const raw = await callMcpTool(session, 'execute_code', { code }, extraHeaders)
    const unwrapped = unwrapPenpotPluginResult(raw)

    if (unwrapped.pluginError) {
      return {
        ok: false,
        result: unwrapped.result,
        log: unwrapped.log,
        pluginConnected: !isPluginDisconnectedMessage(unwrapped.pluginError),
        error: unwrapped.pluginError
      }
    }

    return {
      ok: true,
      result: unwrapped.result,
      log: unwrapped.log,
      pluginConnected: true
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return {
      ok: false,
      result: null,
      pluginConnected: !isPluginDisconnectedMessage(message),
      error: message
    }
  }
}
