/**
 * Tandem — Figma plugin sandbox.
 *
 * Only file with access to the `figma` global. Opens the UI iframe and routes
 * messages between Figma and the chat panel.
 *
 *   sandbox -> ui : figma.ui.postMessage({ type, ... })
 *   ui -> sandbox : parent.postMessage({ pluginMessage }, '*') -> figma.ui.onmessage
 */

figma.showUI(__html__, { width: 380, height: 640 })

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

function shapeMetrics(node: SceneNode): Pick<SelectionShape, 'x' | 'y' | 'width' | 'height'> {
  if (!('x' in node)) {
    return { x: null, y: null, width: null, height: null }
  }

  const layout = node as LayoutMixin & DimensionAndPositionMixin
  return {
    x: layout.x != null ? layout.x : null,
    y: layout.y != null ? layout.y : null,
    width: 'width' in layout && layout.width != null ? layout.width : null,
    height: 'height' in layout && layout.height != null ? layout.height : null
  }
}

function snapshotContext(): ContextSnapshot {
  const page = figma.currentPage
  const selection = page.selection != null ? page.selection : []

  return {
    fileId: figma.root.id,
    fileName: figma.root.name,
    pageId: page.id,
    pageName: page.name,
    selection: selection.map((node) => {
      const metrics = shapeMetrics(node)
      return {
        id: node.id,
        name: node.name != null ? node.name : null,
        type: node.type != null ? node.type : null,
        x: metrics.x,
        y: metrics.y,
        width: metrics.width,
        height: metrics.height
      }
    })
  }
}

function pushContext() {
  figma.ui.postMessage({ type: 'tandem:context', payload: snapshotContext() })
}

figma.on('selectionchange', pushContext)
figma.on('currentpagechange', pushContext)
pushContext()

interface ExecRequest {
  type: 'tandem:exec'
  id: string
  code: string
}

interface ContextRequest { type: 'tandem:context-request' }

interface ResizeRequest {
  type: 'tandem:resize'
  width: number
  height: number
}

interface SettingsGetRequest { type: 'tandem:settings-get' }

interface SettingsSetRequest {
  type: 'tandem:settings-set'
  payload: unknown
}

interface SizeGetRequest { type: 'tandem:size-get' }
interface SizeSetRequest { type: 'tandem:size-set'; width: number; height: number }

type IncomingMessage = ExecRequest | ContextRequest | ResizeRequest | SettingsGetRequest | SettingsSetRequest | SizeGetRequest | SizeSetRequest

const SETTINGS_KEY = 'tandem.plugin.settings.v2'
const SIZE_KEY = 'tandem.plugin.size.v2'

figma.ui.onmessage = async (msg: IncomingMessage) => {
  if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return

  if (msg.type === 'tandem:context-request') {
    pushContext()
    return
  }

  if (msg.type === 'tandem:resize') {
    const width = Math.max(320, Math.floor(msg.width) || 380)
    const height = Math.max(400, Math.floor(msg.height) || 640)
    figma.ui.resize(width, height)
    return
  }

  if (msg.type === 'tandem:settings-get') {
    const payload = await figma.clientStorage.getAsync(SETTINGS_KEY)
    figma.ui.postMessage({ type: 'tandem:settings', payload: payload ?? null })
    return
  }

  if (msg.type === 'tandem:settings-set') {
    try {
      await figma.clientStorage.setAsync(SETTINGS_KEY, msg.payload)
      figma.ui.postMessage({ type: 'tandem:settings-saved', ok: true })
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      figma.ui.postMessage({ type: 'tandem:settings-saved', ok: false, error })
    }
    return
  }


  if (msg.type === 'tandem:size-get') {
    const size = await figma.clientStorage.getAsync(SIZE_KEY) as { width?: number, height?: number } | undefined
    if (size?.width && size.height) {
      figma.ui.resize(Math.max(320, size.width), Math.max(400, size.height))
    }
    return
  }

  if (msg.type === 'tandem:size-set') {
    await figma.clientStorage.setAsync(SIZE_KEY, { width: msg.width, height: msg.height })
    return
  }

  if (msg.type === 'tandem:exec') {
    const { id, code } = msg
    try {
      const fn = new Function('figma', `"use strict"; return (async () => {\n${code}\n})()`)
      const result = await fn(figma)
      figma.ui.postMessage({ type: 'tandem:exec-result', id, ok: true, result })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      figma.ui.postMessage({ type: 'tandem:exec-result', id, ok: false, error: message })
    }
  }
}
