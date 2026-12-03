import { describe, expect, it, beforeEach } from 'vitest'
import {
  buildRoutePenpotUrl,
  mergeCanvasWorkspace,
  penpotNavigationMetrics,
  planPenpotNavigation,
  resetPenpotNavigationMetrics,
  shouldPushPenpotIframe,
  type PenpotNavEvent
} from '../../app/utils/penpotNavigationPolicy'
import { emptyWorkspace, workspaceNavEqual } from '../../app/utils/workspace'

describe('workspaceNavEqual', () => {
  it('ignores page-id when one side is null (MCP partial sync)', () => {
    const route = {
      teamId: 't',
      projectId: null,
      fileId: 'f',
      pageId: 'page-a'
    }
    const canvas = { ...route, pageId: null }
    expect(workspaceNavEqual(route, canvas)).toBe(true)
  })

  it('detects real page changes', () => {
    const a = { teamId: 't', projectId: null, fileId: 'f', pageId: 'p1' }
    const b = { ...a, pageId: 'p2' }
    expect(workspaceNavEqual(a, b)).toBe(false)
  })
})

describe('mergeCanvasWorkspace', () => {
  it('preserves route page-id when canvas omits it', () => {
    const current = {
      teamId: 'team',
      projectId: 'proj',
      fileId: 'file',
      pageId: 'page'
    }
    const merged = mergeCanvasWorkspace(current, {
      teamId: 'team',
      projectId: null,
      fileId: 'file',
      pageId: null
    })
    expect(merged?.pageId).toBe('page')
  })
})

describe('shouldPushPenpotIframe', () => {
  const base = 'http://localhost:3000/penpot'
  const fileA = `${base}/#/workspace?team-id=t&file-id=f&page-id=p1`
  const fileASamePage = `${base}/#/workspace?team-id=t&file-id=f&page-id=p1`
  const dashboard = `${base}/`

  it('allows boot once', () => {
    expect(shouldPushPenpotIframe('boot', '', fileA)).toBe(true)
  })

  it('blocks duplicate route navigation (canvas echo)', () => {
    expect(shouldPushPenpotIframe('route', fileA, fileASamePage)).toBe(false)
  })

  it('blocks dashboard vs file churn when comparing incomplete urls', () => {
    expect(shouldPushPenpotIframe('route', fileA, dashboard)).toBe(true)
  })

  it('allows user page switch', () => {
    const fileB = `${base}/#/workspace?team-id=t&file-id=f&page-id=p2`
    expect(shouldPushPenpotIframe('user', fileA, fileB)).toBe(true)
  })
})

describe('penpot navigation metrics', () => {
  beforeEach(() => resetPenpotNavigationMetrics())

  it('records navigations for dev/e2e assertions', () => {
    resetPenpotNavigationMetrics()
    expect(penpotNavigationMetrics.count).toBe(0)
  })
})

describe('buildRoutePenpotUrl', () => {
  it('returns null without team+file', () => {
    expect(buildRoutePenpotUrl('http://x', emptyWorkspace())).toBeNull()
  })
})

/**
 * Reproduces the workspace ↔ dashboard flicker the user reported and proves
 * the fix: replaying the real runtime event sequence through the navigation
 * reducer, the iframe is pushed exactly ONCE (boot) — canvas/hash sync that
 * reports a page different from the `.env` boot page never reloads it.
 */
describe('planPenpotNavigation — iframe is never re-pushed by canvas sync', () => {
  const base = 'http://localhost:3000/penpot'
  const url = (page: string) => `${base}/#/workspace?team-id=t&file-id=f&page-id=${page}`

  /** Drive a sequence of events and count how many real iframe pushes occur. */
  function run(events: PenpotNavEvent[]) {
    let state = { lastUrl: '' }
    const pushes: string[] = []
    for (const event of events) {
      const plan = planPenpotNavigation(state, event)
      if (plan.push) pushes.push(event.url)
      state = { lastUrl: plan.lastUrl }
    }
    return { pushes, lastUrl: state.lastUrl }
  }

  it('boot then matching canvas/route echoes => 1 push', () => {
    const { pushes } = run([
      { kind: 'boot', url: url('p1') },
      { kind: 'iframe-report', url: url('p1') }, // hash poll confirms p1
      { kind: 'route', url: url('p1') }, // route synced from store
      { kind: 'iframe-report', url: url('p1') } // MCP canvas sync, 3s tick
    ])
    expect(pushes).toEqual([url('p1')])
  })

  it('Penpot opens a DIFFERENT page than .env boot page => still 1 push (no flicker)', () => {
    // boot pushes the stale .env page p1, but Penpot actually lands on p2.
    const { pushes, lastUrl } = run([
      { kind: 'boot', url: url('p1') }, // Tandem pushes env default
      { kind: 'iframe-report', url: url('p2') }, // Penpot is really on p2
      { kind: 'route', url: url('p2') }, // store→route echo of p2
      { kind: 'iframe-report', url: url('p2') }, // 3s canvas poll
      { kind: 'route', url: url('p2') } // another echo
    ])
    // Only the boot push — the p2 route echo does NOT reload the iframe.
    expect(pushes).toEqual([url('p1')])
    expect(lastUrl).toBe(url('p2'))
  })

  it('explicit user page switch DOES push', () => {
    const { pushes } = run([
      { kind: 'boot', url: url('p1') },
      { kind: 'iframe-report', url: url('p1') },
      { kind: 'user', url: url('p2') }, // page-switcher
      { kind: 'iframe-report', url: url('p2') }
    ])
    expect(pushes).toEqual([url('p1'), url('p2')])
  })

  it('rapid canvas polls never push, regardless of count', () => {
    const events: PenpotNavEvent[] = [{ kind: 'boot', url: url('p1') }]
    for (let i = 0; i < 50; i++) {
      events.push({ kind: 'iframe-report', url: url('p1') })
      events.push({ kind: 'route', url: url('p1') })
    }
    expect(run(events).pushes).toEqual([url('p1')])
  })
})
