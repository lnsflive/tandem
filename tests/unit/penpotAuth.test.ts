import { afterEach, describe, expect, it, vi } from 'vitest'

const envBackup = { ...process.env }

vi.mock('../../server/utils/penpotLogin', () => ({
  penpotLoginWithPassword: vi.fn(async () => ({
    email: 'you@example.com',
    fullname: 'Test User',
    authToken: 'session-token-from-login'
  }))
}))

describe('penpotAuth', () => {
  afterEach(() => {
    process.env = { ...envBackup }
    vi.resetModules()
  })

  it('builds Penpot #/auth/login URL', async () => {
    const { buildPenpotAuthLoginUrl } = await import('../../server/utils/penpotAuth')
    expect(buildPenpotAuthLoginUrl('https://penpot.jaimegonzalezjr.com/'))
      .toBe('https://penpot.jaimegonzalezjr.com/#/auth/login')
  })

  it('prefers PAT over password login', async () => {
    process.env.DESIGN_TOOL_BASE_URL = 'https://penpot.example.com'
    process.env.PENPOT_ACCESS_TOKEN = 'pat-123'
    process.env.PENPOT_EMAIL = 'you@example.com'
    process.env.PENPOT_PASSWORD = 'secret'

    const { resolvePenpotAuthCredentials } = await import('../../server/utils/penpotAuth')
    const { penpotLoginWithPassword } = await import('../../server/utils/penpotLogin')

    const result = await resolvePenpotAuthCredentials()
    expect(result?.source).toBe('pat')
    expect(result?.credentials.accessToken).toBe('pat-123')
    expect(penpotLoginWithPassword).not.toHaveBeenCalled()
  })

  it('logs in with password when PAT is unset', async () => {
    process.env.DESIGN_TOOL_BASE_URL = 'https://penpot.example.com'
    delete process.env.PENPOT_ACCESS_TOKEN
    process.env.PENPOT_EMAIL = 'you@example.com'
    process.env.PENPOT_PASSWORD = 'secret'

    const { resolvePenpotAuthCredentials } = await import('../../server/utils/penpotAuth')
    const { penpotLoginWithPassword } = await import('../../server/utils/penpotLogin')

    const result = await resolvePenpotAuthCredentials()
    expect(result?.source).toBe('password')
    expect(result?.credentials.accessToken).toBe('session-token-from-login')
    expect(penpotLoginWithPassword).toHaveBeenCalledWith(
      'https://penpot.example.com',
      'you@example.com',
      'secret'
    )
  })

  it('requires explicit flag for server auto-login', async () => {
    delete process.env.TANDEM_AUTO_LOGIN
    delete process.env.TANDEM_DEV_BOOTSTRAP
    const { serverAutoLoginEnabled } = await import('../../server/utils/penpotAuth')
    expect(serverAutoLoginEnabled()).toBe(false)
  })
})
