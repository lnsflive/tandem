# 0001 — Penpot plugin spike

- **Status:** in progress
- **Date:** 2026-06-15
- **Decider:** @jgonzalez

## Context

Tandem's Nuxt app embeds Penpot in an iframe, requires a separate Penpot MCP
plugin in that iframe to reach the canvas, manages credentials with a custom
session header, and proxies all chat/tool calls through its own server. This
works but the cost is high:

- Editing config means editing JSON + restarting the dev server.
- The MCP plugin must be connected manually in the Penpot iframe; if not,
  reads/writes silently fail.
- Adding another MCP (nuxt-ui, example-docs, design-tool MCP service) means another
  config row and another server-side relay.
- Same-origin / CSP / cookie plumbing for the iframe is its own pile of code.

A Penpot plugin runs natively inside Penpot — `penpot.*` is in scope, no
iframe wrapper, no MCP plugin, no credentials. The trade is a smaller chat
surface (plugin panel) and losing Tandem's workspace history / multi-adapter
abstractions.

## Decision

Time-box a 2-hour spike of a native Penpot plugin under `plugins/penpot/` that:

1. Talks directly to the user's OpenAI-compatible LLM via fetch.
2. Exposes one tool, `penpot_exec(code)`, that the LLM calls to read or
   modify the live file.
3. Persists LLM settings in plugin-scoped localStorage.
4. Uses no Tandem server code.

## Exit criteria

- ✅ Spike compiles and serves locally.
- ⏳ Loaded into Penpot via `Ctrl+Alt+P` and edits the canvas successfully
  with a real LLM (vLLM or OpenAI).
- ⏳ Decision: keep wrapper, drop wrapper, or run both.

## What stays in Tandem regardless

- Multi-adapter design (Penpot **and** Figma in one chat). Plugins are
  per-tool, so a single plugin won't drive Figma.
- Policy packs / approval gates / audit-style requirements (if any).
- The 2200+ Vue redesign workflow (design-tool MCP service-driven), if pursued.

## Reference

- [Plugin spike implementations table](../implementations/penpot-plugin.md)
- [Penpot plugin guide (mirror)](../reference/penpot-plugin-create-a-plugin.md)
