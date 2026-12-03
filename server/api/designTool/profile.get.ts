import { getActiveAdapter } from '../../utils/designTool/adapter'

export default defineEventHandler(async (event) => {
  const adapter = await getActiveAdapter()
  return adapter.getProfile(event)
})
