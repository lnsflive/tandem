# Penpot Plugin — Getting Started (mirror)

Source: https://help.penpot.app/plugins/getting-started/
Fetched: 2026-06-15

Plugins extend Penpot from outside the codebase. They're hosted independently
and loaded into Penpot by URL.

## How it works

- Plugins run in iframes inside Penpot.
- Communication uses `window.postMessage` and the `penpot.ui.*` helpers.
- Each plugin ships a `manifest.json` that points at `code` (compiled JS) and
  `icon` (image).

## Manifest

```json
{
  "name": "Your plugin name",
  "description": "Your plugin description",
  "version": 2,
  "code": "plugin.js",
  "icon": "icon.png",
  "permissions": [
    "content:read",
    "content:write",
    "library:read",
    "library:write",
    "user:read",
    "comment:read",
    "comment:write",
    "allow:downloads",
    "allow:localstorage"
  ]
}
```

`"version": 2` is required when `code` / `icon` use relative paths.

## Permissions

| Permission | Grants |
|---|---|
| `content:read` | View shapes, pages, properties |
| `content:write` | Create / update / delete shapes (implies `content:read`) |
| `user:read` | Active user, profile |
| `library:read` / `library:write` | Library assets |
| `comment:read` / `comment:write` | Comments and replies |
| `allow:downloads` | Download project files |
| `allow:localstorage` | Plugin-scoped local storage |

## Plugin file

- `plugin.ts` is the only place where the global `penpot` object exists.
- The plugin UI is a separate iframe; it cannot use `penpot` directly — it
  sends/receives messages.

## TypeScript types

```bash
npm install @penpot/plugin-types
```

Then in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "typeRoots": ["./node_modules/@types", "./node_modules/@penpot"],
    "types": ["plugin-types"]
  }
}
```
