import { describe, expect, it } from 'vitest'
import {
  buildWorkspacePath,
  parseWorkspaceQuery,
  workspaceToQuery
} from '../../app/utils/workspace'
import { WORKSPACE, tandemWorkspacePath } from '../e2e/fixtures/penpot-workspace'

describe('Tandem workspace URLs', () => {
  it('builds the canonical /workspace path from Penpot ids', () => {
    expect(buildWorkspacePath(WORKSPACE)).toBe(tandemWorkspacePath(WORKSPACE))
    expect(tandemWorkspacePath(WORKSPACE)).toBe(
      '/workspace?team-id=00000000-0000-4000-8000-000000000001'
      + '&file-id=00000000-0000-4000-8000-000000000002'
      + '&page-id=00000000-0000-4000-8000-000000000003'
    )
  })

  it('round-trips query params', () => {
    const qs = new URLSearchParams(workspaceToQuery(WORKSPACE)).toString()
    const parsed = parseWorkspaceQuery(Object.fromEntries(new URLSearchParams(qs)))
    expect(parsed).toEqual({ ...WORKSPACE, projectId: null })
  })
})
