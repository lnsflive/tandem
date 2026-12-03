import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkConnection, discoverModels, runChatTurn } from '../src/chat'

afterEach(() => vi.unstubAllGlobals())

describe('Figma plugin chat cancellation', () => {
  it('keeps cancellation connected while reading the response body', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => ({
      ok: true,
      json: () => new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
      })
    })))

    const controller = new AbortController()
    const turn = runChatTurn({
      config: { baseUrl: 'https://llm.example.test/v1', model: 'test' },
      conversation: [{ role: 'user', content: 'hello' }],
      context: null,
      execInFigma: async () => null,
      onToolCall: () => {},
      onToolResult: () => {},
      signal: controller.signal
    })

    await Promise.resolve()
    controller.abort()

    await expect(turn).rejects.toThrow('Request cancelled.')
  })
})

describe('OpenAI-compatible transport', () => {
  it('discovers model context limits', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({ data: [{ id: 'Qwen3', owned_by: 'vllm', max_model_len: 262_144 }] })
    })))

    await expect(discoverModels({ baseUrl: 'https://llm.example.test/v1' })).resolves.toEqual([{
      id: 'Qwen3',
      ownedBy: 'vllm',
      maxModelLen: 262_144
    }])
  })

  it('times out model discovery using the configured request timeout', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    })))

    await expect(discoverModels({
      baseUrl: 'https://llm.example.test/v1',
      requestTimeoutMs: 5
    })).rejects.toThrow('Model discovery timed out')
  })

  it('sends persisted generation settings and reports usage phases', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => ({
      ok: true,
      json: async () => ({
        choices: [{ message: { role: 'assistant', content: 'done' } }],
        usage: { prompt_tokens: 100, completion_tokens: 5, total_tokens: 105 }
      })
    }))
    vi.stubGlobal('fetch', fetchMock)
    const phases: string[] = []
    const usages: unknown[] = []

    const result = await runChatTurn({
      config: {
        baseUrl: 'https://llm.example.test/v1',
        model: 'Qwen3',
        maxTokens: 4096,
        temperature: 0.4,
        requestTimeoutMs: 300_000
      },
      conversation: [{ role: 'user', content: 'hello' }],
      context: null,
      execInFigma: async () => null,
      onToolCall: () => {},
      onToolResult: () => {},
      onPhase: phase => phases.push(phase),
      onUsage: usage => usages.push(usage)
    })

    const body = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))
    expect(body).toMatchObject({ model: 'Qwen3', max_tokens: 4096, temperature: 0.4, tool_choice: 'auto' })
    expect(phases).toEqual(['waiting'])
    expect(usages).toEqual([{ promptTokens: 100, completionTokens: 5, totalTokens: 105 }])
    expect(result).toEqual({ content: 'done', usage: { promptTokens: 100, completionTokens: 5, totalTokens: 105 } })
  })

  it('rejects a connection test that requests another tool instead of finishing', async () => {
    const toolCall = {
      id: 'call-1',
      type: 'function',
      function: { name: 'figma_exec', arguments: '{"code":"return figma.currentPage.name"}' }
    }
    const responses = [
      { data: [{ id: 'Qwen3' }] },
      { choices: [{ message: { role: 'assistant', content: 'tandem-ok' } }] },
      { choices: [{ message: { role: 'assistant', content: null, tool_calls: [toolCall] } }] },
      { choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ ...toolCall, id: 'call-2' }] } }] }
    ]
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => responses.shift() })))

    await expect(checkConnection({
      baseUrl: 'https://llm.example.test/v1',
      model: 'Qwen3'
    })).rejects.toThrow('did not produce a final assistant response')
  })
})
