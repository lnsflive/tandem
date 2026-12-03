# Tandem — Figma plugin

Chat plugin for Figma desktop. **Do not import `manifest.template.json`** — that
file contains build placeholders (`${brand.name}`) and is not valid for Figma.

## Import this file in Figma

After building, import:

**`plugins/figma/manifest.json`**

(same flat layout as `plugins/test/manifest.json` — manifest beside `code.js` and `ui.html`)

## Build

```bash
# From repo root
pnpm plugin:figma:install
pnpm plugin:figma:build

# Or from this folder
npm install
npm run build
npm run dev   # rebuild on save
```

Then in **Figma desktop**: `Plugins → Development → Import plugin from manifest…`
→ pick **`plugins/figma/manifest.json`**.

## Files

| File | Role |
|---|---|
| `manifest.template.json` | Build input only — **never import in Figma** |
| `manifest.json` | Generated real manifest — **import this** |
| `code.js`, `ui.html`, `ui.js`, `ui.css` | Built output (staged next to manifest) |
| `src/code.ts` | Sandbox (`figma` global) |
| `src/ui.ts` | Chat UI + LLM tool loop |

## Package for distribution

To send the plugin to someone else, you only need **3 files** — `ui.js`/`ui.css`
are inlined into `ui.html`, so `src/`, `node_modules/`, and configs are not shipped:

```bash
pnpm plugin:figma:package
# -> plugins/figma/release/tandem-figma-plugin.zip  (~8 KB)
#    contains: manifest.json, code.js, ui.html
```

The recipient unzips it and runs **Plugins → Development → Import plugin from
manifest…** on the extracted `manifest.json`.

The package uses blank provider defaults unless `TANDEM_FIGMA_DEFAULTS_FILE`
explicitly selects a JSON file containing only `baseUrl` and `model`. Root `.env`
values and API keys are never embedded. See [private provisioning](../../docs/private-provisioning.md)
for preconfigured distributions and certificate trust.

## Settings

Open **Settings** (gear) in the plugin and set LLM base URL, model, and optional API key.
The manifest permits user-configured endpoints with `allowedDomains: ["*"]` and
an explanation, as supported by [Figma’s manifest specification](https://developers.figma.com/docs/plugins/manifest/#networkaccess-networkaccess).
Changing providers does not require a rebuild. TLS trust, CORS, and network reachability still apply.
Settings and window size persist through Figma's plugin storage. A URL ending in
`/models` is accepted and normalized to its OpenAI-compatible API base.

The composer remains available while the agent works; additional messages are
queued and run serially. Tool details are collapsed by default. Type `/help` for
local commands, and use **Stop** to cancel the active model request and clear the queue.

## Console noise in Figma DevTools

These messages come from **Figma desktop / Chrome**, not from Tandem code. They are safe to ignore if the chat panel loads:

| Message | Cause |
|---|---|
| `[Local fonts] using agent` | Figma font helper talking to your machine |
| `Unrecognized feature: 'local-network-access'` | Figma's plugin iframe uses a Chrome permission your build doesn't recognize yet |
| `Potential permissions policy violation: camera / microphone / …` | Figma's sandboxed iframe denies features we don't use |

They appear in `figma_app` / `vendor-core` stacks — we cannot remove them from plugin code.

If **LLM requests** fail (not just console noise), check the Settings URL, endpoint availability, CORS, and certificate trust. For localhost models, allow **Local network access** / **Apps on device** for Figma in Chrome site settings.

## Reference

- Working baseline: [`../test/`](../test/) (rectangle starter)
- Penpot sibling: [`../penpot/`](../penpot)
