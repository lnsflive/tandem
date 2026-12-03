/**
 * Copy text to the clipboard. Tries a synchronous execCommand path first
 * (required for dropdown menu handlers that lose the user-gesture context).
 */
export function copyTextToClipboardSync(text: string): boolean {
  return copyViaExecCommand(text)
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (copyTextToClipboardSync(text)) return

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  throw new Error('Clipboard is not available in this browser context.')
}

function copyViaExecCommand(text: string): boolean {
  if (typeof document === 'undefined') return false

  try {
    const el = document.createElement('textarea')
    el.value = text
    el.style.position = 'fixed'
    el.style.top = '0'
    el.style.left = '0'
    el.style.width = '1px'
    el.style.height = '1px'
    el.style.padding = '0'
    el.style.border = 'none'
    el.style.outline = 'none'
    el.style.boxShadow = 'none'
    el.style.background = 'transparent'
    document.body.appendChild(el)
    el.focus()
    el.select()
    el.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(el)
    return ok
  } catch {
    return false
  }
}

/**
 * Run copy from a menu handler: preventDefault, sync copy, async fallback.
 */
export function copyFromMenu(
  text: string,
  event?: Event
): Promise<'sync' | 'async' | 'failed'> {
  event?.preventDefault()
  if (!text) return Promise.resolve('failed')

  if (copyTextToClipboardSync(text)) return Promise.resolve('sync')

  return copyTextToClipboard(text)
    .then(() => 'async' as const)
    .catch(() => 'failed' as const)
}
