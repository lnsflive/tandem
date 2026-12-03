import { loadTandemEnv } from '../e2e/helpers/load-env'

loadTandemEnv()

export interface TandemWorkspaceIds {
  teamId: string
  fileId: string
  pageId: string
  projectId?: string
}

/** Fixed ids for mocked Playwright routes (stable across CI). */
export const MOCK_WORKSPACE: TandemWorkspaceIds = {
  teamId: '00000000-0000-4000-8000-000000000001',
  fileId: '00000000-0000-4000-8000-000000000002',
  pageId: '00000000-0000-4000-8000-000000000003'
}

/** Default live workspace from .env (PENPOT_DEFAULT_*), resolved at module load. */
export const LIVE_WORKSPACE: TandemWorkspaceIds = resolveLiveWorkspaceFromEnv()

/** Back-compat alias used by existing specs — mock ids for routed tests. */
export const WORKSPACE = MOCK_WORKSPACE

export function resolveLiveWorkspaceFromEnv(): TandemWorkspaceIds {
  return {
    teamId: process.env.PENPOT_DEFAULT_TEAM_ID ?? MOCK_WORKSPACE.teamId,
    fileId: process.env.PENPOT_DEFAULT_FILE_ID ?? MOCK_WORKSPACE.fileId,
    pageId: process.env.PENPOT_DEFAULT_PAGE_ID ?? MOCK_WORKSPACE.pageId,
    projectId: process.env.PENPOT_DEFAULT_PROJECT_ID
  }
}

export function resolveLiveWorkspace(): TandemWorkspaceIds {
  return resolveLiveWorkspaceFromEnv()
}

export function tandemWorkspacePath(
  ids: TandemWorkspaceIds
): string {
  const qs = new URLSearchParams({
    'team-id': ids.teamId,
    'file-id': ids.fileId,
    'page-id': ids.pageId
  })
  if (ids.projectId) qs.set('project-id', ids.projectId)
  return `/workspace?${qs.toString()}`
}
