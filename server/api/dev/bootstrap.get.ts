import { resolveDevBootstrapCredentials } from '../../utils/devBootstrap'

/**
 * Dev-only: expose Penpot credentials from .env so the browser can auto-fill
 * Settings on first load. Never enable in production deployments.
 */
export default defineEventHandler(async () => {
  const payload = await resolveDevBootstrapCredentials()
  return payload
})
