import type { H3Event } from 'h3'
import type {
  DesignToolAdapter
} from '../../designTool/adapter'
import { registerAdapter } from '../../designTool/adapter'
import type {
  DesignToolFileSummary,
  DesignToolPage,
  DesignToolProfile
} from '../../designTool/types'
import { penpotCall } from './client'

interface PenpotProfileRaw {
  id: string
  email: string
  fullname: string
  defaultTeamId: string
  defaultProjectId: string
}

interface PenpotPageRaw {
  name?: string
  options?: { name?: string }
  objects?: Record<string, { name?: string }>
}

interface PenpotFileRaw {
  id: string
  teamId?: string
  projectId: string
  name: string
  isShared: boolean
  createdAt: number
  modifiedAt: number
  data?: {
    pages?: string[]
    pagesIndex?: Record<string, PenpotPageRaw>
  }
}

const ROOT_SHAPE_ID = '00000000-0000-0000-0000-000000000000'

/**
 * Penpot stores the page label on its root frame's `:name`. Newly
 * created pages start with the placeholder "Root Frame" so we fall
 * back to a positional label when we see that.
 */
function pageNameOf(entry: PenpotPageRaw | undefined, fallback: string): string {
  if (!entry) return fallback
  const root = entry.objects?.[ROOT_SHAPE_ID]
  if (root?.name && root.name !== 'Root Frame') return root.name
  if (entry.options?.name) return entry.options.name
  return fallback
}

function mapProfile(raw: PenpotProfileRaw): DesignToolProfile {
  return {
    id: raw.id,
    email: raw.email,
    fullname: raw.fullname,
    defaultTeamId: raw.defaultTeamId ?? null,
    defaultProjectId: raw.defaultProjectId ?? null
  }
}

function mapFile(raw: PenpotFileRaw): DesignToolFileSummary {
  const pageOrder = raw.data?.pages ?? []
  const pageIndex = raw.data?.pagesIndex ?? {}

  const pages: DesignToolPage[] = pageOrder.map((pid, index) => ({
    id: pid,
    name: pageNameOf(pageIndex[pid], `Page ${index + 1}`),
    index
  }))

  return {
    id: raw.id,
    teamId: raw.teamId ?? null,
    projectId: raw.projectId,
    name: raw.name,
    isShared: raw.isShared,
    createdAt: raw.createdAt,
    modifiedAt: raw.modifiedAt,
    pages
  }
}

export const penpotAdapter: DesignToolAdapter = {
  id: 'penpot',
  label: 'Penpot',

  async getProfile(event: H3Event) {
    const raw = await penpotCall<PenpotProfileRaw>(event, 'get-profile')
    return mapProfile(raw)
  },

  async getFile(event: H3Event, fileId: string) {
    const raw = await penpotCall<PenpotFileRaw>(event, 'get-file', { id: fileId })
    return mapFile(raw)
  }
}

// Self-registration. Importing this file from the adapter barrel makes
// the Penpot adapter available to getActiveAdapter().
registerAdapter(penpotAdapter)
