import { describe, expect, it } from 'vitest'
import { loadDesignTokens, summarizeTokensForPrompt } from '../../server/utils/designTokens'

describe('designTokens', () => {
  it('loads tandem.tokens.json and strips schema metadata', () => {
    const tokens = loadDesignTokens()
    expect(tokens.brand?.name).toBe('Tandem')
    expect(tokens.colors?.green).toBeDefined()
    expect(tokens).not.toHaveProperty('$schema')
    expect(tokens).not.toHaveProperty('_comment')
  })

  it('summarises tokens into a markdown block for the LLM', () => {
    const summary = summarizeTokensForPrompt()
    expect(summary).toContain('## Design tokens')
    expect(summary).toContain('Tandem')
    expect(summary).toContain('Color scales')
  })
})
