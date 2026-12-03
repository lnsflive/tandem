import { runCanvasOp } from '../../../utils/penpot/runCanvasOp'

export default defineEventHandler(async (event) => {
  const op = getRouterParam(event, 'op')
  if (!op) {
    throw createError({ statusCode: 400, message: 'Canvas op id required.' })
  }

  const body = await readBody(event).catch(() => null)
  const params: Record<string, unknown>
    = body && typeof body === 'object' && !Array.isArray(body)
      ? { ...(body as Record<string, unknown>) }
      : {}
  return runCanvasOp(event, op, params)
})
