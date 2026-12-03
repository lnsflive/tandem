import type { TandemHealthResponse } from '~/types/tandem'
import {
  loadLastWorkspace,
  workspaceToQuery,
  type WorkspaceState
} from '~/utils/workspace'

function pickDefaultWorkspace(
  fromHealth: WorkspaceState | null | undefined
): WorkspaceState | null {
  const last = import.meta.client ? loadLastWorkspace() : null
  if (last?.fileId && last.teamId) return last
  if (fromHealth?.fileId && fromHealth.teamId) return fromHealth
  return null
}

export default defineNuxtRouteMiddleware(async (to) => {
  if (to.path !== '/') return

  const health = await $fetch<TandemHealthResponse>('/api/health')
  const ws = pickDefaultWorkspace(health.designTool.defaultWorkspace)
  if (!ws) return

  return navigateTo({ path: '/workspace', query: workspaceToQuery(ws) }, { replace: true })
})
