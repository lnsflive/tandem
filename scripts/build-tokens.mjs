#!/usr/bin/env node
/**
 * Build Tailwind v4 @theme variables from tandem.tokens.json.
 *
 * Reads:  tandem.tokens.json (falls back to tandem.tokens.example.json)
 * Writes: app/assets/css/main.css (between TANDEM_TOKENS_BEGIN/END markers)
 *
 * Run with:
 *   pnpm tokens:build                       # build from current tokens
 *   pnpm tokens:init                        # copy example -> tandem.tokens.json
 *   pnpm tokens:build -- --preset burgundy # apply a named preset, then build
 *   pnpm tokens:build -- --preset penpot
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const TOKENS_PATH = resolve(ROOT, 'tandem.tokens.json')
const EXAMPLE_PATH = resolve(ROOT, 'tandem.tokens.example.json')
const PRESETS_DIR = resolve(ROOT, 'tandem.tokens.presets')
const CSS_PATH = resolve(ROOT, 'app/assets/css/main.css')
const BEGIN = '/* TANDEM_TOKENS_BEGIN */'
const END = '/* TANDEM_TOKENS_END */'

function arg(name) {
  const idx = process.argv.indexOf(name)
  if (idx === -1) return null
  return process.argv[idx + 1] ?? true
}

function ensureLocalTokens() {
  if (existsSync(TOKENS_PATH)) return
  if (!existsSync(EXAMPLE_PATH)) {
    throw new Error(`Neither ${TOKENS_PATH} nor ${EXAMPLE_PATH} exists.`)
  }
  copyFileSync(EXAMPLE_PATH, TOKENS_PATH)
  console.log(`[tokens] initialised tandem.tokens.json from example`)
}

function applyPreset(name) {
  const path = resolve(PRESETS_DIR, `${name}.json`)
  if (!existsSync(path)) {
    throw new Error(`Preset not found: ${path}. Available: see tandem.tokens.presets/`)
  }
  copyFileSync(path, TOKENS_PATH)
  console.log(`[tokens] applied preset "${name}" -> tandem.tokens.json`)
}

function loadTokens() {
  const path = existsSync(TOKENS_PATH) ? TOKENS_PATH : EXAMPLE_PATH
  if (!existsSync(path)) {
    throw new Error('No tandem.tokens.json or tandem.tokens.example.json found.')
  }
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  delete raw.$schema
  delete raw._comment
  return raw
}

function buildThemeBlock(tokens) {
  const lines = ['@theme static {']

  if (tokens.fonts) {
    for (const [name, value] of Object.entries(tokens.fonts)) {
      if (typeof value !== 'string') continue
      lines.push(`  --font-${name}: ${value};`)
    }
    lines.push('')
  }

  if (tokens.colors) {
    for (const [scaleName, scale] of Object.entries(tokens.colors)) {
      if (typeof scale === 'string') {
        lines.push(`  --color-${scaleName}: ${scale};`)
        continue
      }
      if (!scale || typeof scale !== 'object') continue
      for (const [step, value] of Object.entries(scale)) {
        if (step.startsWith('_') || typeof value !== 'string') continue
        lines.push(`  --color-${scaleName}-${step}: ${value};`)
      }
      lines.push('')
    }
  }

  if (tokens.spacing) {
    for (const [name, value] of Object.entries(tokens.spacing)) {
      if (typeof value !== 'string') continue
      lines.push(`  --spacing-${name}: ${value};`)
    }
    lines.push('')
  }

  if (tokens.radius) {
    for (const [name, value] of Object.entries(tokens.radius)) {
      if (typeof value !== 'string') continue
      lines.push(`  --radius-${name}: ${value};`)
    }
  }

  lines.push('}')
  return lines.join('\n').replace(/\n{3,}/g, '\n\n')
}

function writeThemeBlock(block) {
  let css = readFileSync(CSS_PATH, 'utf8')
  const beginIdx = css.indexOf(BEGIN)
  const endIdx = css.indexOf(END)
  if (beginIdx === -1 || endIdx === -1) {
    throw new Error(`Could not find ${BEGIN} / ${END} markers in ${CSS_PATH}`)
  }
  const before = css.slice(0, beginIdx + BEGIN.length)
  const after = css.slice(endIdx)
  writeFileSync(CSS_PATH, `${before}\n${block}\n${after}`)
  console.log(`[tokens] wrote @theme block (${block.split('\n').length} lines) to ${CSS_PATH}`)
}

function main() {
  const init = arg('--init')
  const preset = arg('--preset')

  if (init) ensureLocalTokens()
  if (preset && typeof preset === 'string') applyPreset(preset)

  const tokens = loadTokens()
  const block = buildThemeBlock(tokens)
  writeThemeBlock(block)
}

main()
