/** Keys mirrored from app/composables/useDesignToolCredentials and settings.vue */
export const TANDEM_STORAGE_KEYS = {
  credentials: 'tandem:designTool-credentials',
  penpotVerifiedAt: 'tandem:penpot-verified-at'
} as const

export interface StoredDesignToolCredentials {
  baseUrl: string
  accessToken?: string
  mcpToken?: string
  figmaMcpToken?: string
}

export interface TandemLocalStorageSnapshot {
  credentials: StoredDesignToolCredentials | null
  penpotVerifiedAt: number | null
}

export function parseStoredCredentials(raw: string | null): StoredDesignToolCredentials | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as StoredDesignToolCredentials
    return parsed?.baseUrl ? parsed : null
  } catch {
    return null
  }
}
