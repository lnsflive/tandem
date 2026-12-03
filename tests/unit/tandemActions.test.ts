import { describe, expect, it } from 'vitest'
import { evaluateActionApproval } from '../../server/utils/agent/approval'
import {
  listEditorActionNames,
  mapTandemActionToAdapterTool
} from '../../server/utils/agent/tandemActions'

describe('tandemActions', () => {
  it('maps penpot actions to MCP tools', () => {
    const mapping = mapTandemActionToAdapterTool('design_overview', 'penpot')
    expect(mapping?.toolName).toBe('high_level_overview')
  })

  it('maps figma actions to MCP tools', () => {
    expect(mapTandemActionToAdapterTool('design_overview', 'figma')?.toolName).toBe('get_metadata')
    expect(mapTandemActionToAdapterTool('design_api_info', 'figma')?.toolName).toBe('get_design_context')
    expect(mapTandemActionToAdapterTool('design_execute_code', 'figma')?.toolName).toBe('use_figma')
  })

  it('exposes only editor actions to the model by default', () => {
    const prev = process.env.TANDEM_ENABLE_ASSET_ACTIONS
    delete process.env.TANDEM_ENABLE_ASSET_ACTIONS
    try {
      expect(listEditorActionNames()).toEqual([
        'design_overview',
        'design_api_info',
        'design_execute_code'
      ])
    } finally {
      if (prev === undefined) delete process.env.TANDEM_ENABLE_ASSET_ACTIONS
      else process.env.TANDEM_ENABLE_ASSET_ACTIONS = prev
    }
  })
})

describe('evaluateActionApproval', () => {
  it('auto-approves read actions', () => {
    const decision = evaluateActionApproval('design_overview')
    expect(decision.approved).toBe(true)
    expect(decision.requiresApproval).toBe(false)
  })

  it('blocks code-exec without approval', () => {
    const decision = evaluateActionApproval('design_execute_code')
    expect(decision.approved).toBe(false)
    expect(decision.requiresApproval).toBe(true)
  })

  it('allows code-exec when explicitly approved', () => {
    const decision = evaluateActionApproval('design_execute_code', {
      approvedActions: ['design_execute_code']
    })
    expect(decision.approved).toBe(true)
  })
})
