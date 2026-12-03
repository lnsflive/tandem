import { afterEach, describe, expect, it } from 'vitest'
import {
  hasLiveCredentials,
  hasLoginCredentials,
  liveEnabled,
  liveSkipReason,
  loginSkipReason,
  loginTestsEnabled,
  MOCK_CREDENTIALS,
  resolveAccessTokenFromEnv,
  resolveLiveCredentials,
  resolveLoginFromEnv,
  resolvePenpotBaseUrl,
  sessionHeader,
  toMockCredentials
} from '../fixtures/credentials'
import { parseStoredCredentials } from '../fixtures/localStorage'
import { MOCK_WORKSPACE, resolveLiveWorkspace } from '../fixtures/workspace'

const envBackup = { ...process.env }

afterEach(() => {
  process.env = { ...envBackup }
})

describe('credentials fixtures', () => {
  it('resolves mock credentials with overrides', () => {
    const creds = toMockCredentials({ accessToken: 'custom-pat' })
    expect(creds.baseUrl).toBe(MOCK_CREDENTIALS.baseUrl)
    expect(creds.accessToken).toBe('custom-pat')
  })

  it('reads live credentials from env', () => {
    process.env.DESIGN_TOOL_BASE_URL = 'https://penpot.live.example/'
    process.env.PENPOT_ACCESS_TOKEN = 'pat-live'
    process.env.PENPOT_MCP_TOKEN = 'mcp-live'

    expect(resolvePenpotBaseUrl()).toBe('https://penpot.live.example')
    expect(resolveAccessTokenFromEnv()).toBe('pat-live')
    expect(resolveLiveCredentials()).toEqual({
      baseUrl: 'https://penpot.live.example',
      accessToken: 'pat-live',
      mcpToken: 'mcp-live'
    })
  })

  it('falls back MCP token to access token', () => {
    process.env.PENPOT_ACCESS_TOKEN = 'pat-only'
    delete process.env.PENPOT_MCP_TOKEN

    expect(resolveLiveCredentials().mcpToken).toBe('pat-only')
  })

  it('builds session header from credentials', () => {
    const header = sessionHeader(MOCK_CREDENTIALS)
    const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'))
    expect(decoded.accessToken).toBe('pat-test')
  })

  it('reports live skip reason when flag unset', () => {
    delete process.env.TANDEM_E2E_LIVE
    expect(liveEnabled()).toBe(false)
    expect(liveSkipReason()).toMatch(/TANDEM_E2E_LIVE/)
  })

  it('reports live skip reason when token missing', () => {
    process.env.TANDEM_E2E_LIVE = '1'
    delete process.env.PENPOT_ACCESS_TOKEN
    delete process.env.TANDEM_E2E_ACCESS_TOKEN
    expect(hasLiveCredentials()).toBe(false)
    expect(liveSkipReason()).toMatch(/ACCESS_TOKEN/)
  })

  it('resolves login credentials and skip reasons', () => {
    delete process.env.TANDEM_E2E_LOGIN
    delete process.env.PENPOT_EMAIL
    delete process.env.PENPOT_PASSWORD
    delete process.env.TANDEM_E2E_PENPOT_EMAIL
    delete process.env.TANDEM_E2E_PENPOT_PASSWORD

    expect(loginTestsEnabled()).toBe(false)
    expect(loginSkipReason()).toMatch(/TANDEM_E2E_LOGIN/)

    process.env.TANDEM_E2E_LOGIN = '1'
    expect(hasLoginCredentials()).toBe(false)
    expect(loginSkipReason()).toMatch(/PENPOT_EMAIL/)

    process.env.PENPOT_EMAIL = 'you@example.com'
    process.env.PENPOT_PASSWORD = 'secret'
    expect(resolveLoginFromEnv()).toEqual({ email: 'you@example.com', password: 'secret' })
    expect(hasLoginCredentials()).toBe(true)
    expect(loginSkipReason()).toBe('')
  })
})

describe('localStorage fixtures', () => {
  it('parses stored credentials safely', () => {
    expect(parseStoredCredentials(null)).toBeNull()
    expect(parseStoredCredentials('not-json')).toBeNull()
    expect(parseStoredCredentials(JSON.stringify({ baseUrl: 'https://x.com' }))).toEqual({
      baseUrl: 'https://x.com'
    })
    expect(parseStoredCredentials(JSON.stringify({ accessToken: 'x' }))).toBeNull()
  })
})

describe('workspace fixtures', () => {
  it('keeps stable mock workspace ids', () => {
    expect(MOCK_WORKSPACE.fileId).toBeTruthy()
    expect(resolveLiveWorkspace().teamId).toBeTruthy()
  })

  it('prefers PENPOT_DEFAULT_* for live workspace', () => {
    process.env.PENPOT_DEFAULT_TEAM_ID = 'team-live'
    process.env.PENPOT_DEFAULT_FILE_ID = 'file-live'
    process.env.PENPOT_DEFAULT_PAGE_ID = 'page-live'

    expect(resolveLiveWorkspace()).toEqual({
      teamId: 'team-live',
      fileId: 'file-live',
      pageId: 'page-live',
      projectId: undefined
    })
  })
})
