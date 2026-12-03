import type { DesignPolicyPack } from '../../server/utils/agent/loadPolicyPack'

export interface ValidationIssue {
  path: string
  message: string
}

export interface ValidationResult {
  ok: boolean
  issues: ValidationIssue[]
}

function flattenTokens(
  obj: Record<string, unknown>,
  prefix = ''
): Map<string, unknown> {
  const out = new Map<string, unknown>()

  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [k, v] of flattenTokens(value as Record<string, unknown>, path)) {
        out.set(k, v)
      }
    } else {
      out.set(path, value)
    }
  }

  return out
}

/**
 * Validate that color/spacing/radius/typography values reference known tokens
 * instead of ad-hoc literals when a policy pack is loaded.
 */
export function validateDesignTokens(
  values: Record<string, unknown>,
  pack: DesignPolicyPack
): ValidationResult {
  const issues: ValidationIssue[] = []

  if (!pack.tokens) {
    return { ok: true, issues }
  }

  const known = flattenTokens(pack.tokens)
  const knownColors = new Set(
    [...known.entries()]
      .filter(([path]) => path.startsWith('color.'))
      .map(([, value]) => String(value).toLowerCase())
  )
  const knownSpacing = new Set(
    [...known.entries()]
      .filter(([path]) => path.startsWith('spacing.'))
      .map(([, value]) => Number(value))
  )

  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value)) {
      if (!knownColors.has(value.toLowerCase())) {
        issues.push({
          path: key,
          message: `Color "${value}" is not in the design token pack. Use an existing token instead.`
        })
      }
    }

    if (typeof value === 'number' && /spacing|gap|padding|margin/i.test(key)) {
      if (knownSpacing.size && !knownSpacing.has(value)) {
        issues.push({
          path: key,
          message: `Spacing value ${value} is not on the approved spacing scale.`
        })
      }
    }
  }

  return { ok: issues.length === 0, issues }
}

/**
 * Validate that a component name is approved (approved component or mapped Nuxt UI).
 */
export function validateComponentName(
  name: string,
  pack: DesignPolicyPack
): ValidationResult {
  const issues: ValidationIssue[] = []

  if (!pack.components && !pack.nuxtUiMap) {
    return { ok: true, issues }
  }

  const wrappers = (pack.components?.wrappers as Array<{ name?: string }> | undefined) ?? []
  const wrapperNames = new Set(wrappers.map(w => w.name).filter(Boolean) as string[])
  const mappedNames = new Set(Object.values(pack.nuxtUiMap ?? {}).map(String))

  if (wrapperNames.has(name) || mappedNames.has(name)) {
    return { ok: true, issues }
  }

  if (name.startsWith('Ch') && mappedNames.has(name)) {
    return { ok: true, issues }
  }

  issues.push({
    path: name,
    message: `"${name}" is not an approved component. Prefer approved components, then mapped Nuxt UI components.`
  })

  return { ok: false, issues }
}

/**
 * Validate a batch of component references in generated code or design args.
 */
export function validateComponentList(
  names: string[],
  pack: DesignPolicyPack
): ValidationResult {
  const issues: ValidationIssue[] = []

  for (const name of names) {
    const result = validateComponentName(name, pack)
    issues.push(...result.issues)
  }

  return { ok: issues.length === 0, issues }
}
