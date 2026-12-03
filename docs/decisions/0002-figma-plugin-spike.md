# 0002 — Figma plugin spike

- **Status:** superseded by [0003 — Shared source and private provisioning](0003-shared-source-private-provisioning.md)
- **Date:** 2026-06-15
- **Decider:** @jgonzalez
- **Depends on:** [`0001-penpot-plugin-spike.md`](./0001-penpot-plugin-spike.md)

## Context

Tandem's wrapper supports both Penpot and Figma adapters. ADR 0001 spiked a
native **Penpot** plugin to test whether the wrapper is needed at all. If
that spike succeeds (wrapper retired or shrunk), we'll need a matching
**Figma** plugin to keep multi-tool support — otherwise Tandem becomes
Penpot-only.

## Decision

**Defer the Figma spike until ADR 0001 resolves.** Reasoning:

- Penpot loads plugins by URL, Figma loads by file path — different deploy
  story. Validate the chat-via-plugin pattern in one tool first.
- Building both in parallel doubles the surface to debug if the pattern
  itself is wrong.
- When we do build it, the Penpot spike's chat/sandbox bridge transfers
  directly — Figma's only meaningful differences are the manifest
  (`networkAccess.allowedDomains`), the message envelope (`pluginMessage`),
  and the sandbox global (`figma` vs `penpot`).

## Pre-decided shape (when we Tandemify)

- **Template:** Custom UI (now committed to `plugins/figma/` as the
  unmodified upstream starter — verified to build).
- **Scope:** 1:1 with Penpot spike — chat panel + single `figma_exec` tool
  that runs JS against the live `figma.*` API. No Figma MCP integration in
  the spike (mcp.figma.com requires OAuth — out of scope for validation).
- **Settings:** LLM URL/model/key in plugin localStorage; vLLM URL listed
  in `networkAccess.allowedDomains` (currently `["none"]` in the starter).
- **Build:** TBD — keep starter's `tsc -p` for simplicity, or upgrade to
  Vite to share patterns with `plugins/penpot/`. Will decide during
  Tandemification.

## Current state

- ✅ Starter scaffold committed at `plugins/figma/`.
- ✅ `npm install && npm run build` produces `code.js` cleanly.
- ⏳ Validate in Figma desktop (`Plugins → Development → Import plugin
  from manifest…` → `plugins/figma/manifest.json`).
- ❌ Tandemification — waits on ADR 0001 outcome.

## Exit criteria (when un-deferred)

- Spike compiles and produces `dist/code.js`, `dist/ui.html`,
  `dist/manifest.json` (or equivalent layout).
- Loads in Figma desktop via `Plugins → Development → Import plugin from
  manifest…`.
- Edits the canvas with a real LLM (vLLM or OpenAI) on at least one prompt.
- Decision: keep both plugins, drop Figma path, or fold both behind a
  shared `tandem-plugin-shared` package.

## What's intentionally not in scope

- Figma's hosted MCP (`mcp.figma.com`) — OAuth flow is its own project.
- Figma Dev Mode plugin variant — separate API surface, not what most
  designers use.
- FigJam — different `editorType`, can be added trivially after the spike
  proves out.

## Reference

- [Figma plugin quickstart (mirror)](../reference/figma-plugin-quickstart.md)
- [`docs/implementations/figma-plugin.md`](../implementations/figma-plugin.md)
