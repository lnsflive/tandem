import type { UIMessage } from 'ai'

const STORAGE_PREFIX = 'tandem:chat:'
const MAX_MESSAGES_PER_THREAD = 50

function storageKey(threadId: string): string {
  return `${STORAGE_PREFIX}${threadId}`
}

function safeParse(raw: string | null): UIMessage[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as UIMessage[]) : []
  } catch {
    return []
  }
}

/**
 * localStorage-backed message store keyed by Penpot file-id (or any
 * stable thread id). Each thread holds at most MAX_MESSAGES_PER_THREAD
 * messages — older ones are evicted from the head when the cap is hit.
 *
 * Reads return [] when running on the server (no localStorage) and on
 * any malformed payload, so callers can treat it as a hot cache without
 * defensive code at every call site.
 */
export function useChatStore() {
  function load(threadId: string): UIMessage[] {
    if (!import.meta.client) return []
    return safeParse(localStorage.getItem(storageKey(threadId)))
  }

  function save(threadId: string, messages: UIMessage[]): void {
    if (!import.meta.client) return
    const trimmed = messages.length > MAX_MESSAGES_PER_THREAD
      ? messages.slice(messages.length - MAX_MESSAGES_PER_THREAD)
      : messages
    try {
      localStorage.setItem(storageKey(threadId), JSON.stringify(trimmed))
    } catch (err) {
      // Quota errors etc.: don't block the UI; persistence is best-effort.
      console.warn('[tandem] chat persist failed', err)
    }
  }

  function clear(threadId: string): void {
    if (!import.meta.client) return
    localStorage.removeItem(storageKey(threadId))
  }

  return { load, save, clear, MAX_MESSAGES_PER_THREAD }
}
