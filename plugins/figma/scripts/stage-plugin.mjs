#!/usr/bin/env node
/**
 * Stage the Figma import bundle into the plugin root.
 *
 * Figma loads the UI by inlining the single `ui` HTML file as `__html__` — it
 * does NOT serve sibling files over a web server. So external
 * `<script src>` / `<link href>` never resolve. We inline the built JS + CSS
 * into one self-contained ui.html (the same shape as the working test plugin).
 *
 * code.js (sandbox) stays a separate file — that's referenced by `main`, not
 * fetched by a browser.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = resolve(ROOT, 'dist')

function read(name) {
  const path = resolve(DIST, name)
  if (!existsSync(path)) {
    throw new Error(`Missing build artifact: ${path}. Run the build first.`)
  }
  return readFileSync(path, 'utf8')
}

// Sandbox code: separate file referenced by manifest `main`.
copyFileSync(resolve(DIST, 'code.js'), resolve(ROOT, 'code.js'))

// Vite lib mode emits CSS as style.css; fall back to ui.css for safety.
const cssName = existsSync(resolve(DIST, 'style.css')) ? 'style.css' : 'ui.css'
const css = read(cssName)
const js = read('ui.js')

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tandem</title>
  <style>
${css}
  </style>
</head>
<body data-theme="dark">
  <header>
    <div class="brand"><span class="dot"></span>Tandem</div>
    <button id="settings-toggle" class="icon-btn" aria-label="Settings">\u2699</button>
  </header>

  <section id="settings-panel" hidden>
    <label>
      <span>OpenAI-compatible base URL</span>
      <input id="llm-url" type="text" inputmode="url" autocomplete="off" placeholder="https://llm.example.com:8000/v1" />
    </label>
    <label>
      <span>Model</span>
      <input id="llm-model" type="text" list="model-options" autocomplete="off" placeholder="Discover or enter a model ID" />
      <datalist id="model-options"></datalist>
    </label>
    <label>
      <span>API key (optional)</span>
      <input id="llm-key" type="password" autocomplete="off" />
    </label>
    <label class="check-label">
      <input id="require-approval" type="checkbox" />
      <span>Ask before each Figma action</span>
    </label>
    <details id="advanced-settings">
      <summary>Advanced</summary>
      <label>
        <span>Request timeout (minutes)</span>
        <input id="request-timeout" type="number" min="1" max="60" step="1" />
      </label>
      <label>
        <span>Maximum output tokens</span>
        <input id="max-tokens" type="number" min="64" max="131072" step="64" />
      </label>
      <label>
        <span>Temperature</span>
        <input id="temperature" type="number" min="0" max="2" step="0.1" />
      </label>
    </details>
    <div class="settings-actions">
      <button type="button" id="discover-models" class="secondary-btn">Discover models</button>
      <button type="button" id="test-connection" class="secondary-btn">Test connection</button>
      <button type="button" id="settings-save">Save</button>
    </div>
    <div id="connection-status" role="status"></div>
  </section>

  <section id="context"></section>
  <section id="run-bar" aria-live="polite">
    <span><span id="run-status">Ready</span><span id="context-usage"></span></span>
    <span class="run-actions">
      <button type="button" id="clear" class="text-btn">New chat</button>
      <button type="button" id="stop" class="text-btn danger" hidden>Stop</button>
    </span>
  </section>
  <section id="approval-banner" hidden>
    <strong>Allow this Figma action?</strong>
    <code id="approval-code"></code>
    <span class="approval-actions">
      <button type="button" id="approval-deny" class="text-btn">Deny</button>
      <button type="button" id="approval-allow">Allow</button>
    </span>
  </section>
  <main id="messages" aria-live="polite"></main>

  <form id="composer">
    <textarea id="input" rows="2" placeholder="Ask Tandem or type /help\u2026" aria-label="Message Tandem"></textarea>
    <button type="submit" id="send">Send</button>
  </form>

  <div id="resize-handle" title="Drag to resize"></div>

  <script>
${js}
  </script>
</body>
</html>
`

writeFileSync(resolve(ROOT, 'ui.html'), html)

console.log('[figma] staged self-contained ui.html + code.js -> plugins/figma/')
