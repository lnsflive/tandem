import { getActiveAdapter } from '../../../utils/designTool/adapter'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({ statusCode: 400, message: 'file id required' })
  }
  const adapter = await getActiveAdapter()
  return adapter.getFile(event, id)
})
