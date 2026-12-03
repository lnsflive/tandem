# Implementations — Config & MCP

Project-root config files, MCP server registry, design tokens.

| Status | Feature | Where it lives | Notes |
|---|---|---|---|
| ✅ | `mcp.json` registry with `${ENV_VAR}` expansion | `server/utils/mcpConfig.ts`, `mcp.example.json` | Penpot, Nuxt, Nuxt UI enabled by default; Figma disabled until token set. |
| ✅ | `mcp.example.json` fallback when no local override | `server/utils/mcpConfig.ts` `loadMcpConfig` | Fresh clone works with no copy step. |
| ✅ | `tandem.tokens.json` design tokens (brand, colors, fonts, spacing, radius, ui aliases) | `server/utils/designTokens.ts`, `tandem.tokens.example.json` | Loaded into system prompt + Tailwind `@theme`. |
| ✅ | JSON Schema for tokens | `tandem.tokens.schema.json` | Editor autocomplete via `$schema`. |
| ✅ | Token presets (penpot, burgundy) | `tandem.tokens.presets/` | `pnpm tokens:preset <name>` overwrites local tokens with the preset. |
| ✅ | Tailwind v4 `@theme` generator | `scripts/build-tokens.mjs` | `pnpm tokens:build`, `pnpm tokens:init`, `pnpm tokens:preset <name>`. Writes between `TANDEM_TOKENS_BEGIN/END` markers in `app/assets/css/main.css`. |
| ✅ | `/api/design-tokens` endpoint | `server/api/design-tokens.get.ts` | Returns `{ tokens, presets, mcpServers }` for UI consumption. |
| ✅ | LLM gets `## Design tokens` summary | `server/utils/designTokens.ts` `summarizeTokensForPrompt`, `server/utils/systemPrompt.ts` | Brand color, scales, fonts, spacing, radius. |
| ✅ | MCP harness reads `mcp.json` first | `server/utils/mcp/harness.ts` `resolveMcpEndpoint` | Falls back to `.env` when `mcp.json` URL has unresolved placeholders. |
| ✅ | Plugin manifest templating | `scripts/build-plugin-manifest.mjs`, `plugins/{penpot,figma}/manifest.template.json` | `${brand.name}`, `${brand.description}` from tokens; `${llm.domain}` from `OPENAI_BASE_URL`. Runs as a `prebuild` step in each plugin's package.json. Generated manifests are gitignored. |
| ❌ | Settings UI to switch presets at runtime | n/a | `POST /api/design-tokens/preset` would shell `pnpm tokens:preset` — not built. |
| ❌ | DB-backed config (admin UI per-user overrides) | n/a | Discussed but parked. Only meaningful if the wrapper survives ADR 0001. |
| ❌ | Tokens shared with native plugins | n/a | `scripts/build-tokens.mjs` could emit a second CSS file for `plugins/penpot/src/` and `plugins/figma/src/`. Tracked in [`penpot-plugin.md`](./penpot-plugin.md). |

## Local config files (gitignored)

| File | Source | Purpose |
|---|---|---|
| `mcp.json` | copy of `mcp.example.json` | Per-developer MCP overrides + tokens. |
| `tandem.tokens.json` | copy of `tandem.tokens.example.json` | Per-developer brand tokens. |
| `.env` | copy of `.env.example` | Server config + secrets. |

## Tests

| Suite | File | Covers |
|---|---|---|
| `mcpConfig` | `tests/unit/mcpConfig.test.ts` | Env expansion, fallback to example, disabled-server filtering. |
| `designTokens` | `tests/unit/designTokens.test.ts` | Loads tokens, strips `$schema`/`_comment`, summarizes for LLM. |
