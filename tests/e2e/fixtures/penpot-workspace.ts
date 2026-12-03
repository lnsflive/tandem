import { MOCK_CREDENTIALS } from '../../fixtures/credentials'

export {
  LIVE_WORKSPACE,
  MOCK_WORKSPACE,
  WORKSPACE,
  resolveLiveWorkspace,
  tandemWorkspacePath
} from '../../fixtures/workspace'

/** Stable mock host for routed e2e tests (not your real Penpot instance). */
export const PENPOT_HOST = MOCK_CREDENTIALS.baseUrl
