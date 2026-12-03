#!/usr/bin/env node
/** Audit tracked source without printing matching private content. */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean)
const termsPath = process.env.TANDEM_PRIVATE_TERMS_FILE
const terms = termsPath
  ? readFileSync(termsPath, 'utf8').split('\n').map(line => line.trim().toLowerCase()).filter(line => line && !line.startsWith('#'))
  : []
const findings = []
for (const file of files) {
  if (/(?:^|\/)(?:\.env(?:\.(?!example$)[^/]+)?|\.npmrc|mcp\.json|tandem\.tokens\.json)$/.test(file)
    || /\.(?:pem|crt|p12|pfx|key)$/i.test(file)
    || file.startsWith('provisioning/')) {
    findings.push(file)
    continue
  }
  const contents = readFileSync(file, 'utf8')
  if (/-----BEGIN (?:[A-Z ]*PRIVATE KEY|CERTIFICATE)-----/.test(contents)
    || terms.some(term => contents.toLowerCase().includes(term))) findings.push(file)
}
if (findings.length) {
  console.error(`Source audit failed for ${findings.length} file(s):\n${findings.join('\n')}`)
  process.exitCode = 1
} else {
  console.log(`Source audit passed for ${files.length} tracked files. History and external artifacts require separate review.`)
}
