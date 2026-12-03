/**
 * Adapter-neutral workspace addressing for Tandem's URL bar.
 * Penpot and Figma both map into the same query shape on Tandem's origin;
 * adapters translate when building iframe / API URLs.
 */
export interface WorkspaceState {
  teamId: string | null
  projectId: string | null
  fileId: string | null
  pageId: string | null
}

export const LAST_WORKSPACE_KEY = 'tandem:last-workspace'

const QUERY_KEYS = {
  teamId: 'team-id',
  projectId: 'project-id',
  fileId: 'file-id',
  pageId: 'page-id'
} as const

export function emptyWorkspace(): WorkspaceState {
  return { teamId: null, projectId: null, fileId: null, pageId: null }
}

export function parseWorkspaceQuery(query: Record<string, unknown>): WorkspaceState {
  const get = (key: string): string | null => {
    const v = query[key]
    if (Array.isArray(v)) return (v[0] as string) ?? null
    return typeof v === 'string' ? v : null
  }
  return {
    teamId: get(QUERY_KEYS.teamId),
    projectId: get(QUERY_KEYS.projectId),
    fileId: get(QUERY_KEYS.fileId),
    pageId: get(QUERY_KEYS.pageId)
  }
}

export function workspaceToQuery(state: WorkspaceState): Record<string, string> {
  const q: Record<string, string> = {}
  if (state.teamId) q[QUERY_KEYS.teamId] = state.teamId
  if (state.projectId) q[QUERY_KEYS.projectId] = state.projectId
  if (state.fileId) q[QUERY_KEYS.fileId] = state.fileId
  if (state.pageId) q[QUERY_KEYS.pageId] = state.pageId
  return q
}

export function buildWorkspacePath(state: WorkspaceState): string | null {
  if (!state.fileId) return null
  const q = workspaceToQuery(state)
  const qs = new URLSearchParams(q).toString()
  return qs ? `/workspace?${qs}` : null
}

export function isWorkspaceReady(state: WorkspaceState): boolean {
  return Boolean(state.fileId && state.teamId)
}

export function loadLastWorkspace(): WorkspaceState | null {
  if (!import.meta.client) return null
  const raw = localStorage.getItem(LAST_WORKSPACE_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as WorkspaceState
    return parsed?.fileId ? parsed : null
  } catch {
    return null
  }
}

export function saveLastWorkspace(state: WorkspaceState): void {
  if (!import.meta.client || !state.fileId) return
  try {
    localStorage.setItem(LAST_WORKSPACE_KEY, JSON.stringify(state))
  } catch {
    // best-effort
  }
}

export function workspacesEqual(a: WorkspaceState, b: WorkspaceState): boolean {
  return a.teamId === b.teamId
    && a.projectId === b.projectId
    && a.fileId === b.fileId
    && a.pageId === b.pageId
}

/** Fields that determine which Penpot iframe URL to load (not project-id). */
export function workspaceNavEqual(a: WorkspaceState, b: WorkspaceState): boolean {
  if (a.teamId !== b.teamId || a.fileId !== b.fileId) return false
  if (a.pageId && b.pageId && a.pageId !== b.pageId) return false
  return true
}

export function workspacePathsEqual(a: string, b: string): boolean {
  if (a === b) return true
  try {
    const left = parseWorkspaceQuery(Object.fromEntries(new URL(a, 'http://local').searchParams))
    const right = parseWorkspaceQuery(Object.fromEntries(new URL(b, 'http://local').searchParams))
    return workspacesEqual(left, right)
  } catch {
    return false
  }
}

/** Prefer iframe/canvas when it reports a full workspace; otherwise use route. */
export function mergeWorkspace(
  route: WorkspaceState,
  iframe: WorkspaceState
): WorkspaceState {
  if (iframe.fileId && iframe.teamId) {
    return { ...iframe }
  }
  if (route.fileId) {
    return {
      teamId: route.teamId ?? iframe.teamId,
      projectId: route.projectId ?? iframe.projectId,
      fileId: route.fileId,
      pageId: route.pageId ?? iframe.pageId
    }
  }
  return iframe
}
