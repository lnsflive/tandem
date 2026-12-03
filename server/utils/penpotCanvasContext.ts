/** Penpot plugin code — read live canvas workspace + selection for Tandem sync. */
export const READ_PENPOT_CANVAS_CONTEXT_CODE = `
const page = penpot.currentPage;
const file = penpot.currentFile;
const selection = penpot.selection ?? [];

return {
  teamId: file?.teamId ?? null,
  projectId: file?.projectId ?? null,
  fileId: file?.id ?? null,
  fileName: file?.name ?? null,
  pageId: page?.id ?? null,
  pageName: page?.name ?? null,
  selection: selection.map((shape) => ({
    id: shape.id,
    name: shape.name ?? null,
    type: shape.type ?? null,
    width: shape.width ?? null,
    height: shape.height ?? null
  }))
};
`.trim()

export interface PenpotCanvasSelection {
  id: string
  name: string | null
  type: string | null
  width: number | null
  height: number | null
}

export interface PenpotCanvasContext {
  teamId: string | null
  projectId: string | null
  fileId: string | null
  fileName: string | null
  pageId: string | null
  pageName: string | null
  selection: PenpotCanvasSelection[]
}

export function normalizePenpotCanvasContext(raw: unknown): PenpotCanvasContext | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (!o.fileId || typeof o.fileId !== 'string') return null
  return {
    teamId: typeof o.teamId === 'string' ? o.teamId : null,
    projectId: typeof o.projectId === 'string' ? o.projectId : null,
    fileId: o.fileId,
    fileName: typeof o.fileName === 'string' ? o.fileName : null,
    pageId: typeof o.pageId === 'string' ? o.pageId : null,
    pageName: typeof o.pageName === 'string' ? o.pageName : null,
    selection: Array.isArray(o.selection)
      ? o.selection.filter((s): s is PenpotCanvasSelection =>
          Boolean(s && typeof s === 'object' && typeof (s as PenpotCanvasSelection).id === 'string')
        )
      : []
  }
}
