# Tandem docs

Implementation tracker, reference mirrors, and architecture decisions.

| Folder | Purpose |
|---|---|
| `implementations/` | One file per shipped feature. Used to track progress and answer "is X done?" without grepping the codebase. |
| `decisions/` | Lightweight ADRs for non-trivial calls (architecture forks, scope cuts, library picks). |
| `reference/` | Mirrors of upstream docs (Penpot plugin guides, MCP protocol, etc.) so we have a stable copy when the live site changes. |

## Workflow

When you ship something:
1. Add a row to the right table in `implementations/<area>.md`, or create a new file if no table fits.
2. If the change forked architecture (e.g. plugin spike vs wrapper-only), add a short ADR under `decisions/`.
3. Cross-link from `README.md` and this index so changes are discoverable.

## Implementations index

- [`implementations/chat-and-agent.md`](./implementations/chat-and-agent.md)
- [`implementations/config-and-mcp.md`](./implementations/config-and-mcp.md)
- [`implementations/workspace-and-canvas.md`](./implementations/workspace-and-canvas.md)
- [`implementations/penpot-plugin.md`](./implementations/penpot-plugin.md) — in progress
- [`implementations/figma-plugin.md`](./implementations/figma-plugin.md) — standalone chat and Figma actions

## Decisions

- [`decisions/0001-penpot-plugin-spike.md`](./decisions/0001-penpot-plugin-spike.md) — wrapper vs native plugin (in progress)
- [`decisions/0002-figma-plugin-spike.md`](./decisions/0002-figma-plugin-spike.md) — original Figma spike, superseded by 0003
- [`decisions/0003-shared-source-private-provisioning.md`](./decisions/0003-shared-source-private-provisioning.md) — one application source with optional private deployment setup
- [Private provisioning](./private-provisioning.md) — distribute endpoint defaults and provision certificate trust

## Reference

### Penpot plugin docs (mirrored from help.penpot.app)

- [`reference/penpot-plugin-getting-started.md`](./reference/penpot-plugin-getting-started.md) — intro, prereqs, manifest, permissions
- [`reference/penpot-plugin-create-a-plugin.md`](./reference/penpot-plugin-create-a-plugin.md) — bootstrap, libraries, communication, build, manifest, load
- [`reference/penpot-plugin-deployment.md`](./reference/penpot-plugin-deployment.md) — Netlify / Cloudflare / Surge hosting + CORS

### Figma plugin docs (mirrored from figma.com/plugin-docs)

- [`reference/figma-plugin-quickstart.md`](./reference/figma-plugin-quickstart.md) — quickstart + Custom UI vs Default vs Run-once
- [`reference/figma-plugin-how-plugins-run.md`](./reference/figma-plugin-how-plugins-run.md) — sandbox vs iframe split, network access, lifecycle
- [`reference/figma-plugin-manifest.md`](./reference/figma-plugin-manifest.md) — full `manifest.json` schema with `networkAccess` patterns

## See also

- [`../README.md`](../README.md) — public Tandem overview.
- [`../plugins/`](../plugins) — native plugin spikes (one folder per design tool).
