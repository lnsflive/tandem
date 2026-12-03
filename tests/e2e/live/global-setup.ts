import { loadTandemEnv } from '../helpers/load-env'
import { liveEnabled, liveSkipReason } from '../helpers/live'

loadTandemEnv()

export default async function globalSetup() {
  if (liveEnabled()) return

  throw new Error(
    `[tandem] Live E2E prerequisites missing: ${liveSkipReason()}\n\n`
    + 'Add to your gitignored `.env` (same folder as package.json):\n'
    + '  TANDEM_E2E_LIVE=1\n'
    + '  PENPOT_ACCESS_TOKEN=your-penpot-pat\n'
    + '  DESIGN_TOOL_BASE_URL=https://your-penpot-host\n'
    + '  PENPOT_DEFAULT_FILE_ID=...  (optional workspace ids)\n'
    + 'Or export TANDEM_E2E_ACCESS_TOKEN in the shell before running.\n'
    + 'For Penpot iframe login UI tests: TANDEM_E2E_LOGIN=1 + PENPOT_EMAIL/PENPOT_PASSWORD.\n'
    + 'Then rerun: pnpm test:e2e:live'
  )
}
