import { describe, expect, it, vi, beforeEach } from 'vitest'
import * as transport from '../../server/utils/mcp/transport'
import { buildDesignToolMcpTools } from '../../server/utils/mcp/harness'

describe('buildDesignToolMcpTools', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(transport, 'openMcpSession').mockResolvedValue({
      endpoint: 'http://mcp',
      sessionId: 'sess-1'
    })
    vi.spyOn(transport, 'listMcpTools').mockResolvedValue([
      {
        name: 'execute_code',
        description: 'Run plugin JS',
        inputSchema: {
          type: 'object',
          properties: { code: { type: 'string' } },
          required: ['code']
        }
      }
    ])
    vi.spyOn(transport, 'callMcpTool').mockResolvedValue({ ok: true })
  })

  it('proxies execute_code to the Penpot MCP server', async () => {
    const tools = await buildDesignToolMcpTools({
      adapterId: 'penpot',
      credentials: {
        baseUrl: 'https://penpot.example.com',
        mcpToken: 'mcp-key'
      },
      context: {
        fileId: 'file-1',
        fileName: 'Tokens',
        pageId: 'page-1'
      }
    })

    expect(tools).not.toBeNull()
    expect(tools!.execute_code).toBeDefined()

    await tools!.execute_code.execute!(
      { code: 'return penpot.currentPage.name;' },
      { toolCallId: '1', messages: [] }
    )

    expect(transport.callMcpTool).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'sess-1' }),
      'execute_code',
      expect.objectContaining({
        code: expect.stringContaining('Tandem workspace: file Tokens')
      }),
      undefined
    )
  })
})
