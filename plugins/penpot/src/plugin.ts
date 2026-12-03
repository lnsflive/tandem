/**
 * Tandem — Penpot plugin sandbox.
 *
 * This file is the ONLY place the global `penpot` API exists. It opens the UI
 * iframe and routes messages between Penpot and the chat panel.
 *
 * Communication contract (matches official Penpot plugin guide):
 *   plugin -> ui :  penpot.ui.sendMessage({ type, ... })
 *   ui     -> plugin :  parent.postMessage({ type, ... }, '*')  →  window 'message' event
 */

penpot.ui.open('Tandem', '', { width: 380, height: 640 })

interface SelectionShape {
  id: string
  name: string | null
  type: string | null
  x: number | null
  y: number | null
  width: number | null
  height: number | null
}

interface ContextSnapshot {
  fileId: string | null
  fileName: string | null
  pageId: string | null
  pageName: string | null
  selection: SelectionShape[]
}

function snapshotContext(): ContextSnapshot {
  const file = penpot.currentFile
  const page = penpot.currentPage
  const sel = penpot.selection ?? []
  return {
    fileId: file?.id ?? null,
    fileName: file?.name ?? null,
    pageId: page?.id ?? null,
    pageName: page?.name ?? null,
    selection: sel.map(s => ({
      id: s.id,
      name: s.name ?? null,
      type: s.type ?? null,
      x: s.x ?? null,
      y: s.y ?? null,
      width: s.width ?? null,
      height: s.height ?? null
    }))
  }
}

function pushContext() {
  penpot.ui.sendMessage({ type: 'tandem:context', payload: snapshotContext() })
}

penpot.on('selectionchange', pushContext)
penpot.on('pagechange', pushContext)
penpot.on('filechange', pushContext)
pushContext()

interface ExecRequest {
  type: 'tandem:exec'
  id: string
  code: string
}

interface ContextRequest { type: 'tandem:context-request' }

type IncomingMessage = ExecRequest | ContextRequest

window.addEventListener('message', async (event) => {
  const msg = event.data as IncomingMessage | null
  if (!msg || typeof msg !== 'object' || typeof (msg as { type?: unknown }).type !== 'string') return

  if (msg.type === 'tandem:context-request') {
    pushContext()
    return
  }

  if (msg.type === 'tandem:exec') {
    const { id, code } = msg
    try {
      // eslint-disable-next-line no-new-func
      const fn = new Function('penpot', `"use strict"; return (async () => {\n${code}\n})()`)
      const result = await fn(penpot)
      penpot.ui.sendMessage({ type: 'tandem:exec-result', id, ok: true, result })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      penpot.ui.sendMessage({ type: 'tandem:exec-result', id, ok: false, error: message })
    }
  }
})
