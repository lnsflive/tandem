# Tandem native plugins

Each subfolder is a self-contained plugin that runs **inside** a design tool
(no Tandem wrapper, no MCP plugin, no iframe shim). They share a layout —
sandbox bridge + chat UI iframe + direct OpenAI tool-calling — but each
ships its own manifest and build because plugin hosts diverge:

| Folder | Tool | Status | Spike doc |
|---|---|---|---|
| [`penpot/`](./penpot) | Penpot | ✅ built, ⏳ awaiting in-Penpot validation | [ADR 0001](../docs/decisions/0001-penpot-plugin-spike.md) |
| [`figma/`](./figma) | Figma | ✅ starter baseline committed; Tandemification deferred behind ADR 0001 | [ADR 0002](../docs/decisions/0002-figma-plugin-spike.md) |

## Why per-tool folders

Penpot loads plugins by **URL**, Figma by **file path**. Penpot has no
network restrictions; Figma requires `networkAccess.allowedDomains`. Their
sandbox globals (`penpot.*` vs `figma.*`), message envelopes
(`event.data` vs `event.data.pluginMessage`), and TS typing packages all
diverge. A single shared package would carry per-tool conditionals
everywhere; per-tool folders keep each plugin readable.

If the spikes both succeed and start to drift, the obvious next step is a
`plugins/shared/` package for the chat loop / settings UI / message
contracts, with each tool's folder doing only the host wiring.

## Layout (standard for any new plugin folder)

```
plugins/<tool>/
├── public/
│   ├── manifest.json        ← tool-specific manifest schema
│   └── icon.png
├── index.html               ← UI entry
├── src/
│   ├── plugin.ts (or code.ts)  ← sandbox; only file with the tool global
│   ├── ui.ts                ← chat orchestrator + bridge
│   ├── chat.ts              ← OpenAI tool-calling loop
│   ├── render.ts            ← UI rendering
│   └── ui.css
├── vite.config.ts
├── tsconfig.json
├── package.json
└── README.md
```

## Reference

- Penpot: [`../docs/reference/penpot-plugin-getting-started.md`](../docs/reference/penpot-plugin-getting-started.md), [`penpot-plugin-create-a-plugin.md`](../docs/reference/penpot-plugin-create-a-plugin.md)
- Figma: [`../docs/reference/figma-plugin-quickstart.md`](../docs/reference/figma-plugin-quickstart.md)
