# Implementations — Penpot plugin spike

Native Penpot plugin alternative to the Tandem Nuxt wrapper. See
[`decisions/0001-penpot-plugin-spike.md`](../decisions/0001-penpot-plugin-spike.md)
for context and exit criteria.

| Status | Feature | Where it lives | Notes |
|---|---|---|---|
| ✅ | Plugin scaffolding per official guide | `plugins/penpot/public/manifest.json`, `plugins/penpot/vite.config.ts`, `plugins/penpot/tsconfig.json`, `plugins/penpot/package.json` | Vite + vanilla TS; preview at `http://localhost:4173`. |
| ✅ | Sandbox bridge (`plugin.ts`) | `plugins/penpot/src/plugin.ts` | Opens UI iframe, snapshots context on selection/page/file change, executes `tandem:exec` requests against `penpot.*`. |
| ✅ | Chat UI (vanilla TS, no framework) | `plugins/penpot/index.html`, `plugins/penpot/src/ui.ts`, `plugins/penpot/src/ui.css`, `plugins/penpot/src/render.ts` | Settings panel (LLM URL/model/key) persisted in plugin localStorage. |
| ✅ | Direct OpenAI tool-calling loop | `plugins/penpot/src/chat.ts` | Single `penpot_exec` tool; up to 5 rounds; falls back to text reply. |
| ✅ | Reference docs mirrored | [`docs/reference/penpot-plugin-getting-started.md`](../reference/penpot-plugin-getting-started.md), [`penpot-plugin-create-a-plugin.md`](../reference/penpot-plugin-create-a-plugin.md), [`penpot-plugin-deployment.md`](../reference/penpot-plugin-deployment.md) | Snapshot of upstream guide so we can build/host offline. |
| ⏳ | Verified end-to-end in Penpot | Pending | Need to install in Penpot, point at vLLM, confirm canvas edit. |
| ❌ | Tokens shared with Tandem app | Pending | `scripts/build-tokens.mjs` could emit a second CSS file for `plugins/penpot/src/` (and `plugins/figma/src/` once that exists). Held until spike is validated. |
| ❌ | MCP relay (nuxt-ui, example-docs, design-tool MCP service) | Pending | Plugin currently only knows about `penpot_exec`. Adding extra MCPs would mean a relay service or per-MCP HTTP client. |
| ❌ | Streaming responses | Pending | Full responses only today. SSE wiring is straightforward to add. |
| ❌ | Conversation persistence | Pending | Refresh = clean slate. |

## Why this exists

Tandem's Nuxt app embeds Penpot in an iframe and runs a separate Penpot MCP
plugin in that iframe to reach the canvas. The plugin spike replaces the
whole stack with a Penpot plugin that **is** the surface — no wrapper, no
iframe shim, no MCP plugin, no auth bridge. If it proves out, ~80% of
Tandem's wrapper code becomes unneeded.

## Run

```bash
cd plugins/penpot
pnpm install --ignore-workspace
pnpm dev    # http://localhost:4173
```

In Penpot: `Ctrl/Cmd + Alt + P` → paste `http://localhost:4173/manifest.json`.
