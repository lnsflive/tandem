# Tandem — Penpot plugin (spike)

Minimal Penpot plugin that brings Tandem's chat into the Penpot UI directly,
without the Tandem Nuxt app. The plugin talks to your own OpenAI-compatible
LLM (vLLM, LM Studio, Ollama, OpenAI) and exposes a single tool —
`penpot_exec` — that runs JavaScript against the live Penpot Plugin API.

This is a **2-hour timebox spike** to validate whether Tandem's wrapper app
is still needed. See `../docs/decisions/0001-penpot-plugin-spike.md`.

## Why this exists

Tandem's Nuxt app embeds Penpot in an iframe, runs a Penpot MCP plugin in
that iframe, and proxies tool calls through its own server. A Penpot plugin
runs **inside** Penpot natively — no iframe wrapper, no MCP server, no
auth shim. If this proves out, most of Tandem's wrapper code is unneeded.

## Run locally

```bash
cd plugins/penpot
pnpm install --ignore-workspace
pnpm dev    # builds and serves at http://localhost:4173
```

Then in Penpot:

1. Open any file.
2. `Ctrl/Cmd + Alt + P` → Plugin Manager.
3. Paste `http://localhost:4173/manifest.json`.
4. Open the plugin from the toolbar.
5. Click ⚙ → fill in your LLM base URL + model id.
6. Chat: "create a 120x80 blue rectangle at x=400 y=300".

## Architecture

```
Penpot host
└─ plugin sandbox (penpot.* available)
   └─ src/plugin.ts       — receives `tandem:exec`, runs code, returns result
└─ plugin iframe UI
   └─ src/ui.ts           — chat UI, messages bridge
   └─ src/chat.ts         — direct OpenAI tool-calling loop
   └─ src/render.ts       — message + context rendering
```

The UI calls the LLM directly with a single tool definition. When the LLM
emits a `penpot_exec` tool call, the UI relays the JS body to the plugin
sandbox via `parent.postMessage`. The sandbox runs it against the live
`penpot` global and returns the result, which is fed back to the LLM as
the tool message. Tool-call rounds loop up to 5 times before forcing a
text reply.

## What's intentionally missing (for the spike)

- No Tandem-style approval gates — the plugin runs whatever the LLM emits.
- No multi-MCP routing (no nuxt-ui MCP, no design-tool MCP service, no design tokens).
- No streaming — full responses only. (Trivial to add via SSE later.)
- No conversation persistence — refresh = clean slate.
- No auth on the LLM endpoint beyond an optional Bearer token.

If the spike succeeds we add these back deliberately, picking only the bits
that earned their complexity in the Tandem wrapper.

## Reference

- [Penpot — Getting Started](../../docs/reference/penpot-plugin-getting-started.md)
- [Penpot — Create a Plugin](../../docs/reference/penpot-plugin-create-a-plugin.md)
- Official: https://help.penpot.app/plugins/
