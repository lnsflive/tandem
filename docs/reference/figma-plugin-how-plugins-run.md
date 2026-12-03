# Figma Plugin — How Plugins Run (mirror)

Source: https://www.figma.com/plugin-docs/how-plugins-run/
Fetched: 2026-06-15

Explains the Figma plugin sandbox model. **Required reading for the Tandem
Figma plugin Tandemification** — the sandbox/UI split below is exactly the
shape `plugins/figma/code.ts` (sandbox) and `plugins/figma/ui.html`
(iframe) implement.

## Plugin environment

Plugin **sandbox** code runs on Figma's main thread in a minimal JS
environment — no browser APIs. You have:

- Modern JS (ES2020+): classes, generators, `async`/`await`, modules, `?.`,
  `??`, logical assignment
- Built-ins: `Array`, `Object`, `Map`, `Set`, `WeakMap/Set/Ref`,
  `FinalizationRegistry`, `Proxy`, `Reflect`, `Symbol`, typed arrays,
  `BigInt`
- Async: `Promise` (incl. `allSettled`, `any`, `withResolvers`)
- `JSON`, `Math`, `Date`, `RegExp` (with `v` flag), `structuredClone`
- Iteration protocol
- A minimal `console` API

You **don't** have:

- `XMLHttpRequest`, `fetch`, `setTimeout`, `setInterval`, the DOM
- Anything else browser-specific

## The two-thread split

| Where | Has | Lacks |
|---|---|---|
| Sandbox (`code.ts`) | `figma.*` Plugin API | Browser APIs — no `fetch`, no DOM |
| UI iframe (`ui.html`) | Full browser environment incl. `fetch`, DOM, WebGL, WebAssembly | `figma.*` |

Communication between the two: `postMessage`. Sandbox sends with
`figma.ui.postMessage(...)`; UI sends back with
`parent.postMessage({ pluginMessage: {...} }, '*')`.

To inspect what's available in the sandbox, run `console.log(this)` on
the first line of your plugin.

## Network access

Network access is enforced via `manifest.json`'s `networkAccess` field.
If the plugin requests a domain not in the allowlist, Figma blocks it
with a CSP error.

**Important caveat:** the enforcement applies **only to the plugin's
own requests** (e.g. `fetch` from the iframe). If the plugin embeds an
external website in an iframe, the network rules apply only to that
website's domain — resources the website itself loads (analytics scripts,
CDN images, etc.) are **not** further restricted.

This means for Tandem:

- Add the user's LLM domain to `allowedDomains` so the iframe can
  `fetch` it.
- Don't worry about transitive resources fetched by the LLM response.
- The sandbox itself can't make network calls — it must `postMessage`
  the request to the UI iframe, which then `fetch`es.

## Plugin lifecycle

When the plugin is done, it must call `figma.closePlugin()`. Otherwise
Figma shows a "Running [plugin name]" toast indefinitely until the user
cancels.

The user can cancel at any time using Figma's "Cancel" UI; in that case
Figma calls `figma.closePlugin()` on your plugin's behalf.

For Tandem's chat use case, **don't** call `closePlugin` on every
message — keep the panel open across the conversation. Only close on
explicit user action (a "Close" button) or when the user dismisses the
panel.

## File loading

Pages in Figma files are loaded on demand. With
`documentAccess: "dynamic-page"` set in the manifest (which is required
for new plugins anyway), the plugin starts without forcing all pages to
load.

If your plugin needs to walk multiple pages, use the async iteration APIs
(`figma.loadAllPagesAsync()` etc.) instead of forcing eager load. See the
official `@figma/plugin-typings` package for exact method names.

## Why this matters for Tandem

Three concrete consequences for `plugins/figma/`:

1. **The LLM call must originate from `ui.html`'s iframe** — the sandbox
   can't `fetch`. Same architecture as `plugins/penpot/`, just enforced
   harder by Figma.
2. **The user's LLM URL must be in the manifest's `allowedDomains`** at
   build time. We'll likely want a small templating step that reads
   `OPENAI_BASE_URL` from `.env` and injects it before `tsc` runs.
3. **Don't call `figma.closePlugin()` after each tool round.** Keep the
   panel alive for the conversation; only close on explicit user action.
