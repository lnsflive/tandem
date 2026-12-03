import { describe, expect, it } from 'vitest'
import { CANVAS_OPS, getCanvasOp, listCanvasOps } from '../../server/utils/penpot/canvasOps'
import {
  isPluginDisconnectedMessage,
  unwrapPenpotPluginResult
} from '../../server/utils/penpot/parsePluginResult'

describe('unwrapPenpotPluginResult', () => {
  it('unwraps { result, log } from plugin', () => {
    expect(unwrapPenpotPluginResult({ result: { count: 3 }, log: 'ok' })).toEqual({
      result: { count: 3 },
      log: 'ok'
    })
  })

  it('detects disconnected plugin message', () => {
    const out = unwrapPenpotPluginResult('No plugin instance connected')
    expect(out.pluginError).toMatch(/no plugin instance connected/i)
    expect(out.result).toBeNull()
  })

  it('parses JSON string payloads', () => {
    expect(unwrapPenpotPluginResult('{"result":{"id":"abc"}}')).toEqual({
      result: { id: 'abc' }
    })
  })
})

describe('isPluginDisconnectedMessage', () => {
  it('matches known failure strings', () => {
    expect(isPluginDisconnectedMessage('Tool execution failed: no plugin')).toBe(true)
    expect(isPluginDisconnectedMessage('connected')).toBe(false)
  })
})

describe('canvasOps registry', () => {
  it('lists expected common ops', () => {
    const ids = listCanvasOps().map(o => o.id)
    expect(ids).toEqual(
      expect.arrayContaining([
        'read-context',
        'count-shapes',
        'create-rectangle',
        'create-triangle',
        'square-selection',
        'delete-by-name-prefix'
      ])
    )
  })

  it('create-rectangle embeds params in generated code', () => {
    const op = getCanvasOp('create-rectangle')!
    const code = op.buildCode({ x: 10, y: 20, width: 50, height: 30, fill: '#ff0000', name: 'box' })
    expect(code).toContain('shape.x = 10')
    expect(code).toContain('shape.y = 20')
    expect(code).toContain('shape.resize(50, 30)')
    expect(code).toContain('#ff0000')
    expect(code).toContain('box')
  })

  it('create-triangle defaults aboveSelection to true', () => {
    const code = CANVAS_OPS['create-triangle']!.buildCode({})
    expect(code).toContain('tandem-test-triangle')
    expect(code).toContain('#ef4444')
  })

  it('returns null for unknown op', () => {
    expect(getCanvasOp('not-real')).toBeNull()
  })
})
