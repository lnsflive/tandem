#!/usr/bin/env node
/**
 * Render a plugin manifest from a template by injecting:
 *   - brand name + description from tandem.tokens.json (`brand.name`, `brand.description`)
 *
 * Network permissions remain as declared in each template. Figma permits
 * user-configured endpoints without tying the build to a particular provider.
 *
 * Usage:
 *   node scripts/build-plugin-manifest.mjs --tool penpot
 *   node scripts/build-plugin-manifest.mjs --tool figma
 *
 * Templates use ${brand.name}, ${brand.description} placeholders.
 * Unset placeholders fall back to the values committed in the template.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// Resolve repo root from this script's location so the build works whether
// you run it from the repo root or from a plugin subfolder (via package.json
// scripts).
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(SCRIPT_DIR, '..')

function arg(name) {
  const idx = process.argv.indexOf(name)
  if (idx === -1) return null
  return process.argv[idx + 1] ?? true
}

function loadTokens() {
  const candidates = [
    resolve(ROOT, 'tandem.tokens.json'),
    resolve(ROOT, 'tandem.tokens.example.json')
  ]
  const path = candidates.find(p => existsSync(p))
  if (!path) return {}
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8'))
    delete raw.$schema
    delete raw._comment
    return raw
  } catch {
    return {}
  }
}

function deepReplace(node, vars) {
  if (typeof node === 'string') {
    return node.replace(/\$\{([\w.]+)\}/g, (match, path) => {
      const segments = path.split('.')
      let value = vars
      for (const seg of segments) {
        if (value == null) return match
        value = value[seg]
      }
      return value == null ? match : String(value)
    })
  }
  if (Array.isArray(node)) {
    return node.map(item => deepReplace(item, vars)).filter(item => item !== null)
  }
  if (node && typeof node === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(node)) {
      const replaced = deepReplace(v, vars)
      // Drop keys whose value resolved to a literal "__DROP__" sentinel.
      if (replaced === '__DROP__') continue
      out[k] = replaced
    }
    return out
  }
  return node
}

function buildVars(tokens, tool) {
  const brand = tokens.brand ?? {}
  return {
    brand: {
      name: brand.name || (tool === 'figma' ? 'Tandem (Figma)' : 'Tandem'),
      description: brand.description
        || `AI design pair — chat to inspect and edit the open ${tool === 'figma' ? 'Figma' : 'Penpot'} file using your own LLM.`
    }
  }
}

function manifestPaths(tool) {
  if (tool === 'penpot') {
    return {
      template: resolve(ROOT, 'plugins/penpot/manifest.template.json'),
      // Penpot loads from dist/ at preview/build time. Vite's publicDir copies
      // the rendered manifest from public/ into dist/.
      output: resolve(ROOT, 'plugins/penpot/public/manifest.json')
    }
  }
  if (tool === 'figma') {
    return {
      template: resolve(ROOT, 'plugins/figma/manifest.template.json'),
      // Same layout as plugins/test/: manifest.json lives beside code.js + ui.html.
      output: resolve(ROOT, 'plugins/figma/manifest.json')
    }
  }
  throw new Error(`Unknown tool: ${tool}. Use "penpot" or "figma".`)
}

function main() {
  const tool = arg('--tool')
  if (!tool || typeof tool !== 'string') {
    console.error('usage: build-plugin-manifest.mjs --tool <penpot|figma>')
    process.exit(1)
  }

  const { template: templatePath, output: outputPath } = manifestPaths(tool)
  if (!existsSync(templatePath)) {
    throw new Error(`Template not found: ${templatePath}`)
  }

  const tokens = loadTokens()
  const vars = buildVars(tokens, tool)

  const template = JSON.parse(readFileSync(templatePath, 'utf8'))
  const rendered = deepReplace(template, vars)

  mkdirSync(dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, JSON.stringify(rendered, null, 2) + '\n')

  console.log(`[manifest] ${tool} -> ${outputPath}`)
  console.log(`           brand.name:        "${vars.brand.name}"`)
  console.log(`           brand.description: "${vars.brand.description}"`)
}

main()
