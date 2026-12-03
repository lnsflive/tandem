import type { H3Event } from 'h3'
import type {
  DesignToolFileSummary,
  DesignToolProfile
} from './types'

/**
 * Contract every design-tool adapter must implement. Each method takes
 * the H3Event so the adapter can pull the user's per-request
 * credentials from `x-tandem-session`. Anything tool-specific (transit
 * encoding, REST RPC paths, plugin protocols, etc.) lives inside the
 * adapter implementation.
 */
export interface DesignToolAdapter {
  /** Stable identifier (e.g. 'penpot'). Matches DESIGN_TOOL env var. */
  id: string
  /** Human-friendly label for UI ("Penpot", "Figma"). */
  label: string

  getProfile(event: H3Event): Promise<DesignToolProfile>
  getFile(event: H3Event, fileId: string): Promise<DesignToolFileSummary>
}

const adapters = new Map<string, DesignToolAdapter>()

export function registerAdapter(adapter: DesignToolAdapter): void {
  adapters.set(adapter.id, adapter)
}

export function listAdapters(): DesignToolAdapter[] {
  return Array.from(adapters.values())
}

function activeAdapterId(): string {
  return (process.env.DESIGN_TOOL?.toLowerCase() || 'penpot')
}

let lazyLoaded = false

/**
 * Lazy-loads bundled adapter modules so they self-register the first
 * time the registry is consulted. We can't rely on a Nitro plugin or
 * a top-level barrel import: each Nitro route is bundled as its own
 * chunk, and tree-shaking can drop pure side-effect imports unless
 * they're actually reachable from the route's code.
 *
 * Adding a new adapter is a single line in this function.
 */
async function ensureAdaptersLoaded(): Promise<void> {
  if (lazyLoaded) return
  lazyLoaded = true
  await import('../adapters/penpot/adapter')
  await import('../adapters/figma/adapter')
}

export async function getActiveAdapter(): Promise<DesignToolAdapter> {
  await ensureAdaptersLoaded()
  const id = activeAdapterId()
  const adapter = adapters.get(id)
  if (!adapter) {
    throw createError({
      statusCode: 500,
      message: `No design-tool adapter registered for "${id}". Available: ${[...adapters.keys()].join(', ') || '(none)'}.`
    })
  }
  return adapter
}
