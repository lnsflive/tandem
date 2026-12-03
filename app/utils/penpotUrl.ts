import {
  emptyWorkspace,
  parseWorkspaceQuery
} from './workspace'

const PENPOT_HASH_PATTERN = /^#\/workspace\?(.+)$/

export interface CurrentPenpot {
  teamId: string | null
  projectId: string | null
  fileId: string | null
  pageId: string | null
}

export function parsePenpotHash(hash: string): CurrentPenpot {
  const match = PENPOT_HASH_PATTERN.exec(hash)
  if (!match) return emptyWorkspace()
  return parseWorkspaceQuery(Object.fromEntries(new URLSearchParams(match[1])))
}

export function parsePenpotUrl(url: string): CurrentPenpot {
  try {
    const parsed = new URL(url)
    return parsePenpotHash(parsed.hash)
  } catch {
    return emptyWorkspace()
  }
}

export function buildPenpotWorkspaceUrl(opts: {
  baseUrl: string
  teamId: string
  fileId: string
  projectId?: string | null
  pageId?: string | null
}): string {
  const base = opts.baseUrl.replace(/\/$/, '')
  // Penpot opens a file with team + file (+ page). project-id is optional and
  // omitting it avoids iframe reload loops when MCP/route disagree on projectId.
  const q: Record<string, string> = {
    'team-id': opts.teamId,
    'file-id': opts.fileId
  }
  if (opts.pageId) q['page-id'] = opts.pageId
  const qs = new URLSearchParams(q).toString()
  return `${base}/#/workspace?${qs}`
}

/** Penpot SPA login screen (email/password form inside the iframe). */
export function buildPenpotAuthLoginUrl(baseUrl: string): string {
  return `${baseUrl.replace(/\/$/, '')}/#/auth/login`
}
