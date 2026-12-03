import { describe, expect, it } from 'vitest'
import { buildTandemSystemPrompt } from '../../server/utils/systemPrompt'

describe('buildTandemSystemPrompt', () => {
  it('includes file and page ids when context is present', () => {
    const prompt = buildTandemSystemPrompt({
      fileId: 'file-1',
      fileName: 'Demo Tokens',
      pageId: 'page-1',
      pageName: 'Primitives',
      adapterId: 'penpot',
      mcpAvailable: true
    })

    expect(prompt).toContain('file-1')
    expect(prompt).toContain('Demo Tokens')
    expect(prompt).toContain('page-1')
    expect(prompt).toContain('Tandem actions are connected')
    expect(prompt).toContain('design_overview')
  })

  it('tells the model MCP is unavailable without a token', () => {
    const prompt = buildTandemSystemPrompt({
      fileId: 'file-1',
      mcpAvailable: false
    })

    expect(prompt).toContain('MCP is not configured')
  })
})
