import { canvasOpsCatalog } from '../../utils/penpot/runCanvasOp'

export default defineEventHandler(() => {
  return { ops: canvasOpsCatalog() }
})
