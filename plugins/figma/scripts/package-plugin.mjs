#!/usr/bin/env node
/**
 * Package the minimal Figma import bundle for distribution.
 *
 * Figma only needs three files to run an imported plugin:
 *   - manifest.json  (entry; references main + ui)
 *   - code.js        (sandbox)
 *   - ui.html        (self-contained UI — JS + CSS are inlined at build time)
 *
 * Produces release/tandem-figma-plugin.zip containing a single folder the
 * recipient unzips and imports via Plugins -> Development -> Import plugin
 * from manifest...
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const RUNTIME = ['manifest.json', 'code.js', 'ui.html']

const OUT_DIR = resolve(ROOT, 'release')
const PKG_NAME = 'tandem-figma'
const PKG_DIR = resolve(OUT_DIR, PKG_NAME)
const ZIP_NAME = 'tandem-figma-plugin.zip'

rmSync(OUT_DIR, { recursive: true, force: true })
mkdirSync(PKG_DIR, { recursive: true })

for (const file of RUNTIME) {
  const src = resolve(ROOT, file)
  if (!existsSync(src)) {
    throw new Error(`Missing ${file}. Run "npm run build" before packaging.`)
  }
  copyFileSync(src, resolve(PKG_DIR, file))
}

try {
  execFileSync('zip', ['-r', '-q', ZIP_NAME, PKG_NAME], { cwd: OUT_DIR })
} catch (err) {
  throw new Error(
    `Failed to create zip (is the "zip" CLI installed?). ${err instanceof Error ? err.message : String(err)}`
  )
}

console.log(`[figma] packaged -> ${resolve(OUT_DIR, ZIP_NAME)}`)
console.log(`        contents: ${RUNTIME.join(', ')}`)
console.log('        recipient: unzip, then Figma -> Plugins -> Development -> Import plugin from manifest...')
