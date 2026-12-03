# Implementations — Workspace & canvas

Workspace routing, embedded Penpot iframe, MCP plugin probe, direct canvas ops.

| Status | Feature | Where it lives | Notes |
|---|---|---|---|
| ✅ | `/workspace` route mirrors Penpot deep-link query | `app/pages/workspace.vue`, `app/utils/workspace.ts`, `app/utils/penpotUrl.ts` | `team-id` / `file-id` / `page-id` URL params, refresh-safe. |
| ✅ | Iframe ↔ store sync (cross-origin hash poll + route hydrate) | `app/composables/useWorkspaceStore.ts`, `app/components/ChatConversation.vue` | Tracks current file/page from inside the cross-origin Penpot iframe. |
| ✅ | Same-origin Penpot proxy at `/penpot` | `nuxt.config.ts`, `server/routes/penpot/[...path].ts`, `vite/penpot-ws-proxy.ts` | `TANDEM_PENPOT_PROXY=1` rewrites public URI + cookies; bridges WS upgrades. |
| ✅ | `useTandemChat` `@selected` / `/selected` aliases | `app/composables/useTandemChat.ts` | Expands selection summary into the prompt at submit. |
| ✅ | Penpot MCP plugin probe | `server/api/designTool/mcp-test.post.ts`, `server/utils/penpot/executePluginCode.ts` | Returns `pluginConnected`, `message` for UI status. |
| ✅ | Direct canvas-ops API (no LLM) | `server/api/designTool/canvas-ops/[op].post.ts`, `server/utils/penpot/canvasOps.ts` | `read-context`, `count-shapes`, `list-shapes`, `read-selection`, `setup-test-rectangle`, `square-selection`, `create-rectangle`, `create-triangle`, `set-selection-fill`, `create-beside-selection`, `delete-by-name-prefix`. |
| ✅ | Canvas-op catalog endpoint | `server/api/designTool/canvas-ops/index.get.ts` | Lists ops with params for UI / docs. |

## Tests

| Suite | File | Covers |
|---|---|---|
| Workspace route | `tests/e2e/workspace-route.spec.ts` | URL → context hydration. |
| Chat context | `tests/e2e/chat-context.spec.ts` | File name in chat header. |
| MCP chat | `tests/e2e/mcp-chat.spec.ts` | Credentials sent on chat requests. |
| Penpot iframe nav | `tests/e2e/penpot-iframe-nav.spec.ts` | No spammy reloads after iframe navigation. |
| Design edit via chat | `tests/e2e/design-edit-via-chat.spec.ts` | Workspace URL surfaces `execute_code` tool. |
| Live canvas ops | `tests/e2e/live/canvas-ops.spec.ts`, `tests/integration/canvas-ops.test.ts` | Real Penpot edits via canvas-ops endpoint. |
| Live chat edit selection | `tests/e2e/live/chat-edit-selection.spec.ts` | LLM edits selected shape end-to-end. |
