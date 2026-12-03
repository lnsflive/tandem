import { describe, expect, it } from 'vitest'
import { commandName, normalizeBaseUrl, summarizeSelection } from '../src/commands'

describe('Figma plugin commands', () => {
  it('recognizes a local slash command only at the start', () => {
    expect(commandName('/STOP now')).toBe('stop')
    expect(commandName('please /stop')).toBeNull()
  })

  it('normalizes OpenAI model-list URLs to the API base URL', () => {
    expect(normalizeBaseUrl('https://llm.example.test/v1/models')).toBe('https://llm.example.test/v1')
    expect(normalizeBaseUrl('http://127.0.0.1:11434/v1/')).toBe('http://127.0.0.1:11434/v1')
  })

  it('summarizes the active selection', () => {
    expect(summarizeSelection([])).toBe('Nothing is selected.')
    expect(summarizeSelection([{ id: '1:2', name: 'Hero', type: 'FRAME' }])).toBe('Hero (1:2)')
  })
})
