import { describe, expect, it, vi } from 'vitest'
import { copyFromMenu, copyTextToClipboardSync } from '../../app/utils/clipboard'

describe('clipboard', () => {
  it('uses execCommand when available', () => {
    const execCommand = vi.fn(() => true)
    vi.stubGlobal('document', {
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn()
      },
      createElement: () => ({
        value: '',
        style: {},
        focus: vi.fn(),
        select: vi.fn(),
        setSelectionRange: vi.fn()
      }),
      execCommand
    })

    expect(copyTextToClipboardSync('hello')).toBe(true)
    expect(execCommand).toHaveBeenCalledWith('copy')
  })

  it('copyFromMenu returns sync when execCommand succeeds', async () => {
    vi.stubGlobal('document', {
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn()
      },
      createElement: () => ({
        value: '',
        style: {},
        focus: vi.fn(),
        select: vi.fn(),
        setSelectionRange: vi.fn()
      }),
      execCommand: vi.fn(() => true)
    })

    await expect(copyFromMenu('hello')).resolves.toBe('sync')
  })
})
