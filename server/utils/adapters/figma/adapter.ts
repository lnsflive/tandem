import type { H3Event } from 'h3'
import type { DesignToolAdapter } from '../../designTool/adapter'
import { registerAdapter } from '../../designTool/adapter'
import type {
  DesignToolFileSummary,
  DesignToolPage,
  DesignToolProfile
} from '../../designTool/types'
import { figmaCall } from './client'

interface FigmaMeRaw {
  id: string
  email: string
  handle: string
}

interface FigmaFileRaw {
  name: string
  lastModified: string
  document: {
    id: string
    name: string
    children?: Array<{ id: string, name: string, type: string }>
  }
}

function mapProfile(raw: FigmaMeRaw): DesignToolProfile {
  return {
    id: raw.id,
    email: raw.email,
    fullname: raw.handle,
    defaultTeamId: null,
    defaultProjectId: null
  }
}

function mapFile(fileKey: string, raw: FigmaFileRaw): DesignToolFileSummary {
  const canvases = raw.document.children?.filter(c => c.type === 'CANVAS') ?? []
  const pages: DesignToolPage[] = canvases.map((canvas, index) => ({
    id: canvas.id,
    name: canvas.name,
    index
  }))

  const modifiedAt = Date.parse(raw.lastModified)

  return {
    id: fileKey,
    teamId: null,
    projectId: raw.document.id,
    name: raw.name,
    isShared: false,
    createdAt: modifiedAt,
    modifiedAt,
    pages
  }
}

export const figmaAdapter: DesignToolAdapter = {
  id: 'figma',
  label: 'Figma',

  async getProfile(event: H3Event) {
    const raw = await figmaCall<FigmaMeRaw>(event, '/v1/me')
    return mapProfile(raw)
  },

  async getFile(event: H3Event, fileId: string) {
    const raw = await figmaCall<FigmaFileRaw>(event, `/v1/files/${fileId}?depth=1`)
    return mapFile(fileId, raw)
  }
}

registerAdapter(figmaAdapter)
