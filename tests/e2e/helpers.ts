import type { Page } from '@playwright/test'
import { PENPOT_HOST } from './fixtures/penpot-workspace'

export {
  clearTandemLocalStorage,
  loadLiveCredentials,
  readTandemLocalStorage,
  seedMockCredentials,
  seedPenpotCredentials,
  seedTandemLocalStorage,
  blockDevBootstrap
} from './helpers/credentials'

export function mockHealthPenpot(routeHandler: Parameters<Page['route']>[1]) {
  return {
    url: '**/api/health',
    handler: routeHandler
  }
}

export function penpotHealthJson(
  opts: string | { baseUrl?: string, proxyPath?: string } = PENPOT_HOST
) {
  const baseUrl = typeof opts === 'string' ? opts : (opts.baseUrl ?? PENPOT_HOST)
  const proxyPath = typeof opts === 'string' ? '' : (opts.proxyPath ?? '')
  return {
    ok: true,
    llm: { baseUrl: 'http://llm', model: 'test-model', configured: true },
    designTool: {
      id: 'penpot',
      label: 'Penpot',
      baseUrl,
      configured: true,
      defaultWorkspace: null
    },
    agent: { autoApproveAll: true, requireApproval: false },
    ...(proxyPath ? { penpot: { proxyPath } } : {})
  }
}
