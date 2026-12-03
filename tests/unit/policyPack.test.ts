import { describe, expect, it } from 'vitest'
import {
  formatPolicyPackForContext,
  loadDesignPolicyPack
} from '../../server/utils/agent/loadPolicyPack'
import {
  validateComponentName,
  validateDesignTokens
} from '../../design-system/validators'

describe('loadDesignPolicyPack', () => {
  it('loads the bundled design-system pack', () => {
    const prev = process.env.TANDEM_POLICY_PACK
    process.env.TANDEM_POLICY_PACK = '1'
    try {
      const pack = loadDesignPolicyPack(true)
      expect(pack.loadedFrom).toContain('design-system')
      expect(pack.brand).toContain('Brand guidelines')
      expect(pack.tokens).toBeTruthy()
    } finally {
      if (prev === undefined) delete process.env.TANDEM_POLICY_PACK
      else process.env.TANDEM_POLICY_PACK = prev
    }
  })

  it('formats policy sections for agent context', () => {
    const prev = process.env.TANDEM_POLICY_PACK
    process.env.TANDEM_POLICY_PACK = '1'
    try {
      const pack = loadDesignPolicyPack(true)
      const text = formatPolicyPackForContext(pack)
      expect(text).toContain('Design policy pack')
      expect(text).toContain('Brand rules')
    } finally {
      if (prev === undefined) delete process.env.TANDEM_POLICY_PACK
      else process.env.TANDEM_POLICY_PACK = prev
    }
  })
})

describe('validators', () => {
  it('flags unknown hex colors', () => {
    const prev = process.env.TANDEM_POLICY_PACK
    process.env.TANDEM_POLICY_PACK = '1'
    try {
      const pack = loadDesignPolicyPack(true)
      const result = validateDesignTokens({ fill: '#ff00ff' }, pack)
      expect(result.ok).toBe(false)
      expect(result.issues[0]!.message).toContain('not in the design token pack')
    } finally {
      if (prev === undefined) delete process.env.TANDEM_POLICY_PACK
      else process.env.TANDEM_POLICY_PACK = prev
    }
  })

  it('accepts approved component names', () => {
    const prev = process.env.TANDEM_POLICY_PACK
    process.env.TANDEM_POLICY_PACK = '1'
    try {
      const pack = loadDesignPolicyPack(true)
      expect(validateComponentName('UButton', pack).ok).toBe(true)
    } finally {
      if (prev === undefined) delete process.env.TANDEM_POLICY_PACK
      else process.env.TANDEM_POLICY_PACK = prev
    }
  })

  it('rejects unapproved component names', () => {
    const prev = process.env.TANDEM_POLICY_PACK
    process.env.TANDEM_POLICY_PACK = '1'
    try {
      const pack = loadDesignPolicyPack(true)
      expect(validateComponentName('RandomWidget', pack).ok).toBe(false)
    } finally {
      if (prev === undefined) delete process.env.TANDEM_POLICY_PACK
      else process.env.TANDEM_POLICY_PACK = prev
    }
  })
})
