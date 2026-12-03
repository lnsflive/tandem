# Figma Plugin — Quickstart (mirror)

Source: https://developers.figma.com/docs/plugins/plugin-quickstart-guide/
Fetched: 2026-06-15

## Tooling assumptions

- **Figma desktop app** (required — plugins load from local files)
- **VS Code** (recommended in the quickstart, but any editor works)
- Node + npm

## Plugin templates

The Figma desktop app's `Plugins → Development → New plugin` modal offers
three templates. Tandem's Figma spike targets **Custom UI**.

| Template | Layout | When to use |
|---|---|---|
| **Default** | `code.ts` sandbox + `ui.html` iframe + Parcel build | New plugin with chat / settings panel and no existing framework. |
| **Run once** | `code.ts` only — runs and exits | Quick scripts like "rename selected" or "export as PNG"; no iframe panel. |
| **Custom UI** | `code.ts` + `ui.html` shell, bring-your-own build | When you already use Vite/TS/etc. — Tandem's case. Mirrors the Penpot plugin layout. |

## Manifest

```json
{
  "name": "Tandem",
  "id": "your-plugin-id",
  "api": "1.0.0",
  "main": "code.js",
  "ui": "ui.html",
  "editorType": ["figma"],
  "networkAccess": {
    "allowedDomains": ["https://llm.example.com"]
  }
}
```

### Key fields

- `editorType`: array — `figma`, `figjam`, `dev`, `slides`. Tandem only
  needs `figma`.
- `networkAccess.allowedDomains`: **required** for any `fetch` from the
  plugin UI. The user's vLLM / OpenAI base URL must be listed here. Use
  `["*"]` only for development.
- `main`: compiled JS for the sandbox.
- `ui`: HTML file rendered in the plugin iframe panel.

## Loading

Unlike Penpot, Figma plugins are loaded by file path:

1. Figma desktop → `Plugins → Development → Import plugin from manifest…`
2. Pick `manifest.json` from the build output.
3. Plugin appears under `Plugins → Development → <Name>`.

Hot reload is built into Figma desktop (off by default; toggle in the
Plugins menu).

## Communication

Sandbox (`code.ts`) ↔ UI iframe via `postMessage`:

```ts
// code.ts (sandbox — has `figma`)
figma.showUI(__html__, { width: 380, height: 640 })
figma.ui.onmessage = (msg) => { /* msg.type, ... */ }
figma.ui.postMessage({ type: 'figma:context', payload: { ... } })
```

```html
<!-- ui.html (iframe — no `figma`) -->
<script>
  parent.postMessage({ pluginMessage: { type: 'figma:exec', code: '...' } }, '*')
  window.addEventListener('message', (e) => {
    const msg = e.data.pluginMessage
    // ...
  })
</script>
```

Note the `pluginMessage` envelope — Figma wraps every message, unlike
Penpot which uses `event.data` directly.

## Differences from Penpot

| Concern | Penpot | Figma |
|---|---|---|
| Loaded from | URL (manifest hosted on a static server) | Local file path |
| Network | Fetch unrestricted | Must list domains in `networkAccess.allowedDomains` |
| Message envelope | `event.data` | `event.data.pluginMessage` |
| Sandbox global | `penpot.*` | `figma.*` |
| Run mode | Always panel | Panel **or** run-once (no UI) |
| Hot reload | Plugin reloads on Penpot panel re-open | Built-in hot reload toggle |

## TypeScript types

```bash
npm install --save-dev @figma/plugin-typings
```

```json
// tsconfig.json
{
  "compilerOptions": {
    "typeRoots": ["./node_modules/@types", "./node_modules/@figma"]
  }
}
```
