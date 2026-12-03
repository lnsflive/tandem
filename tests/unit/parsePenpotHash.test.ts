import { describe, expect, it } from 'vitest'
import { buildPenpotWorkspaceUrl, parsePenpotHash, parsePenpotUrl } from '../../app/utils/penpotUrl'
import { penpotNavigationEqual } from '../../app/utils/penpotNavigationPolicy'
import { workspaceNavEqual, workspacePathsEqual } from '../../app/utils/workspace'

const SAMPLE = 'https://penpot.example.com/#/workspace?team-id=00000000-0000-4000-8000-000000000001&project-id=00000000-0000-4000-8000-000000000006&file-id=00000000-0000-4000-8000-000000000004&page-id=00000000-0000-4000-8000-000000000005&layout=tokens'

describe('parsePenpotHash', () => {
  it('extracts team, project, file, and page ids from workspace hash', () => {
    const hash = new URL(SAMPLE).hash
    expect(parsePenpotHash(hash)).toEqual({
      teamId: '00000000-0000-4000-8000-000000000001',
      projectId: '00000000-0000-4000-8000-000000000006',
      fileId: '00000000-0000-4000-8000-000000000004',
      pageId: '00000000-0000-4000-8000-000000000005'
    })
  })

  it('parses a full workspace URL', () => {
    expect(parsePenpotUrl(SAMPLE).fileId).toBe('00000000-0000-4000-8000-000000000004')
  })

  it('returns null ids for non-workspace hashes', () => {
    expect(parsePenpotHash('#/dashboard')).toEqual({
      teamId: null,
      projectId: null,
      fileId: null,
      pageId: null
    })
  })
})

describe('penpotNavigationEqual', () => {
  it('treats URLs with and without project-id as the same target', () => {
    const withProject = 'https://penpot.example.com/#/workspace?team-id=a&project-id=b&file-id=c&page-id=d'
    const withoutProject = buildPenpotWorkspaceUrl({
      baseUrl: 'https://penpot.example.com',
      teamId: 'a',
      fileId: 'c',
      pageId: 'd'
    })
    expect(penpotNavigationEqual(withProject, withoutProject)).toBe(true)
  })
})

describe('workspacePathsEqual', () => {
  it('ignores query param order', () => {
    expect(workspacePathsEqual(
      '/workspace?team-id=a&file-id=b&page-id=c',
      '/workspace?file-id=b&page-id=c&team-id=a'
    )).toBe(true)
  })
})

describe('workspaceNavEqual', () => {
  it('ignores null page-id on one side', () => {
    expect(workspaceNavEqual(
      { teamId: 'a', projectId: null, fileId: 'b', pageId: 'c' },
      { teamId: 'a', projectId: 'p', fileId: 'b', pageId: null }
    )).toBe(true)
  })
})
