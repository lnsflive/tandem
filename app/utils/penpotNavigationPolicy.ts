import { isWorkspaceReady, workspaceNavEqual, type WorkspaceState } from './workspace'
import { buildPenpotWorkspaceUrl, parsePenpotUrl, type CurrentPenpot } from './penpotUrl'

/** Dev/test instrumentation — iframe navigations should stay near zero after boot. */
export const penpotNavigationMetrics = {
  count: 0,
  log: [] as string[]
}

export function resetPenpotNavigationMetrics(): void {
  penpotNavigationMetrics.count = 0
  penpotNavigationMetrics.log = []
}

export function recordPenpotNavigation(reason: string, url: string): void {
  penpotNavigationMetrics.count += 1
  penpotNavigationMetrics.log.push(`${reason}:${url}`)
  if (import.meta.dev) {
    console.debug('[tandem:penpot-nav]', reason, url)
  }
  if (import.meta.client) {
    ;(window as unknown as { __tandemPenpotNavMetrics?: typeof penpotNavigationMetrics }).__tandemPenpotNavMetrics
      = penpotNavigationMetrics
  }
}

export function isPenpotWorkspaceHref(href: string): boolean {
  return Boolean(parsePenpotUrl(href).fileId)
}

/** Merge MCP canvas context into store without dropping known ids. */
export function mergeCanvasWorkspace(
  current: WorkspaceState,
  fromCanvas: CurrentPenpot
): WorkspaceState | null {
  if (!fromCanvas.fileId) return null
  return {
    teamId: fromCanvas.teamId ?? current.teamId,
    projectId: fromCanvas.projectId ?? current.projectId,
    fileId: fromCanvas.fileId,
    pageId: fromCanvas.pageId ?? current.pageId
  }
}

export function penpotNavigationEqual(a: string, b: string): boolean {
  const left = parsePenpotUrl(a)
  const right = parsePenpotUrl(b)
  if (!left.fileId || !right.fileId) return false
  return workspaceNavEqual(left, right)
}

export function buildRoutePenpotUrl(baseUrl: string, ws: WorkspaceState): string | null {
  if (!isWorkspaceReady(ws)) return null
  return buildPenpotWorkspaceUrl({
    baseUrl,
    teamId: ws.teamId!,
    fileId: ws.fileId!,
    pageId: ws.pageId
  })
}

/** Route/user/init may push the iframe; canvas/hash sync must not. */
export type PenpotNavReason = 'boot' | 'route' | 'user'

export function shouldPushPenpotIframe(
  reason: PenpotNavReason,
  lastUrl: string,
  nextUrl: string
): boolean {
  if (!nextUrl) return false
  if (penpotNavigationEqual(lastUrl, nextUrl)) return false
  return reason === 'boot' || reason === 'route' || reason === 'user'
}

/**
 * Events that can move the Penpot iframe. `boot` / `route` / `user` are
 * Tandem-initiated and may push the iframe; `iframe-report` is the iframe
 * telling us where it ALREADY is (hash poll, MCP canvas sync, or a
 * `location.replace` echo) and must never push — it only records the
 * current location so a later route echo is treated as "already there".
 */
export type PenpotNavEvent
  = | { kind: PenpotNavReason, url: string }
    | { kind: 'iframe-report', url: string }

export interface PenpotNavState {
  lastUrl: string
}

export interface PenpotNavPlan {
  push: boolean
  lastUrl: string
}

/**
 * Pure decision for whether a navigation event should reload the iframe.
 * Keeping this isolated lets us prove (in tests) that canvas/hash sync never
 * re-pushes the iframe — the source of the workspace ↔ dashboard flicker.
 */
export function planPenpotNavigation(
  state: PenpotNavState,
  event: PenpotNavEvent
): PenpotNavPlan {
  if (event.kind === 'iframe-report') {
    // Authoritative current location; record it, never navigate.
    return { push: false, lastUrl: event.url || state.lastUrl }
  }
  const push = shouldPushPenpotIframe(event.kind, state.lastUrl, event.url)
  return { push, lastUrl: push ? event.url : state.lastUrl }
}
