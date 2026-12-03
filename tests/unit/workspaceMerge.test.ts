import { describe, expect, it } from 'vitest'
import { mergeWorkspace, workspacesEqual } from '../../app/utils/workspace'

describe('workspace merge', () => {
  it('prefers iframe/canvas workspace when complete', () => {
    const route = {
      teamId: 'team-a',
      projectId: 'proj-a',
      fileId: 'file-a',
      pageId: 'page-a'
    }
    const iframe = {
      teamId: 'team-b',
      projectId: 'proj-b',
      fileId: 'file-b',
      pageId: 'page-b'
    }
    expect(mergeWorkspace(route, iframe)).toEqual(iframe)
  })

  it('falls back to route when iframe is empty', () => {
    const route = {
      teamId: 'team-a',
      projectId: null,
      fileId: 'file-a',
      pageId: 'page-a'
    }
    const iframe = { teamId: null, projectId: null, fileId: null, pageId: null }
    expect(mergeWorkspace(route, iframe)).toEqual(route)
  })

  it('detects workspace equality', () => {
    const a = { teamId: 't', projectId: 'p', fileId: 'f', pageId: 'pg' }
    expect(workspacesEqual(a, { ...a })).toBe(true)
    expect(workspacesEqual(a, { ...a, pageId: 'other' })).toBe(false)
  })
})
