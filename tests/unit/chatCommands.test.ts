import { describe, expect, it } from 'vitest'
import {
  applyChatCommand,
  detectChatCommandTrigger,
  filterChatCommands
} from '../../app/utils/chatCommands'

describe('chatCommands', () => {
  it('detects @ trigger before caret', () => {
    const value = 'what is @sel'
    const state = detectChatCommandTrigger(value, value.length)
    expect(state?.trigger).toBe('@')
    expect(state?.query).toBe('sel')
  })

  it('filters commands by trigger and query', () => {
    const items = filterChatCommands('@', 'sel')
    expect(items).toHaveLength(1)
    expect(items[0]?.insert).toBe('@selected')
  })

  it('replaces token with command insert', () => {
    const value = 'hold @sel'
    const state = detectChatCommandTrigger(value, value.length)!
    const { nextValue, nextCursor } = applyChatCommand(value, state, {
      id: 'selected-at',
      trigger: '@',
      label: 'selected',
      insert: '@selected',
      description: '',
      icon: ''
    })
    expect(nextValue).toBe('hold @selected ')
    expect(nextCursor).toBe('hold @selected '.length)
  })
})
