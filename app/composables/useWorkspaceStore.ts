import type { PenpotCanvasContext } from '~/types/tandem'
import { mergeCanvasWorkspace } from '~/utils/penpotNavigationPolicy'
import { parsePenpotUrl } from '~/utils/penpotUrl'
import {
  buildWorkspacePath,
  emptyWorkspace,
  parseWorkspaceQuery,
  saveLastWorkspace,
  workspacePathsEqual,
  workspacesEqual,
  type WorkspaceState
} from '~/utils/workspace'

/**
 * Global workspace + live canvas context. Route query hydrates on load;
 * Penpot iframe navigation (via MCP plugin poll) updates this and syncs
 * the Tandem URL bar.
 */
export function useWorkspaceStore() {
  const router = useRouter()
  const route = useRoute()

  const workspace = useState<WorkspaceState>('tandem:workspace', () => emptyWorkspace())
  const canvasContext = useState<PenpotCanvasContext | null>('tandem:canvas-context', () => null)
  const canvasConnected = useState('tandem:canvas-connected', () => false)

  function hydrateFromRoute(query: Record<string, unknown> = route.query as Record<string, unknown>) {
    const parsed = parseWorkspaceQuery(query)
    if (!parsed.fileId) return
    workspace.value = { ...parsed }
  }

  function applyCanvasContext(ctx: PenpotCanvasContext) {
    canvasContext.value = ctx
    const merged = mergeCanvasWorkspace(workspace.value, ctx)
    if (!merged) return
    if (workspacesEqual(workspace.value, merged)) return
    workspace.value = merged
  }

  function applyIframeLocation(href: string) {
    const parsed = parsePenpotUrl(href)
    if (!parsed.fileId) return
    const next: WorkspaceState = { ...parsed }
    if (workspacesEqual(workspace.value, next)) return
    workspace.value = next
  }

  function syncRouteFromWorkspace() {
    if (!import.meta.client || !workspace.value.fileId) return
    const target = buildWorkspacePath(workspace.value)
    if (!target || workspacePathsEqual(route.fullPath, target)) return
    saveLastWorkspace(workspace.value)
    router.replace(target).catch(() => { /* aborted nav */ })
  }

  return {
    workspace,
    canvasContext,
    canvasConnected,
    hydrateFromRoute,
    applyCanvasContext,
    applyIframeLocation,
    syncRouteFromWorkspace
  }
}
