# Penpot Plugin — Create a Plugin (mirror)

Source: https://help.penpot.app/plugins/create-a-plugin/
Fetched: 2026-06-15

Step-by-step recipe for creating a plugin. Tandem's plugin spike under
`plugins/penpot/` follows this guide; treat this file as the canonical
reference if the official docs change.

## 1. Bootstrap

Pick a framework or use the official starter template. Vanilla TypeScript +
Vite is the lightest option and matches Tandem's plugin spike.

| Framework | Bootstrap |
|---|---|
| Vanilla TS + Vite | `npm create vite@latest plugin-name -- --template vanilla-ts` |
| React | `npm create vite@latest plugin-name -- --template react-ts` |
| Vue | `npm create vue@latest` |
| Angular | `ng new plugin-name` |
| Svelte | `npm create svelte@latest` |

## 2. Install Penpot libraries

```bash
npm install @penpot/plugin-styles @penpot/plugin-types
```

In your global CSS:

```css
@import "@penpot/plugin-styles/styles.css";
```

In `tsconfig.json`:

```json
{
  "compilerOptions": {
    "typeRoots": ["./node_modules/@types", "./node_modules/@penpot"],
    "types": ["plugin-types"]
  }
}
```

## 3. Create the plugin entry

`src/plugin.ts` (only file where `penpot` is defined):

```ts
penpot.ui.open("Plugin name", "", { width: 500, height: 600 })
```

Sizing is optional — defaults to 285×540.

## 4. Two-way communication

### From plugin → UI

```ts
penpot.ui.sendMessage(message)
```

### In the UI (iframe)

```js
window.addEventListener("message", (event) => {
  console.log(event.data)
})
```

### From UI → plugin

```js
parent.postMessage(responseMessage, targetOrigin) // targetOrigin '*' is fine for dev
```

## 5. Build for local serving

The build must produce `plugin.js` (and any assets) reachable at the same
origin as `manifest.json`. With Vite:

```ts
// vite.config.ts
export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        plugin: "src/plugin.ts",
        index: "./index.html"
      },
      output: {
        entryFileNames: "[name].js"
      }
    }
  },
  preview: { port: 4173 }
})
```

```json
// package.json
{
  "scripts": {
    "dev": "vite build --watch & vite preview",
    "build": "tsc && vite build"
  }
}
```

## 6. Manifest

Place in `public/` so Vite copies it into `dist/`:

```json
{
  "name": "Plugin name",
  "description": "Plugin description",
  "version": 2,
  "code": "plugin.js",
  "icon": "icon.png",
  "permissions": [
    "content:read",
    "content:write",
    "library:read",
    "user:read",
    "allow:localstorage"
  ]
}
```

`"version": 2` is required when `code` / `icon` are relative paths (resolved
from the manifest's location).

## 7. Load into Penpot

1. `pnpm dev` (or framework equivalent) — exposes plugin at `http://localhost:4173`.
2. In Penpot, `Ctrl/Cmd + Alt + P` opens the Plugin Manager.
3. Paste `http://localhost:4173/manifest.json`.
4. The plugin appears in the toolbar.

Both `manifest.json` and `plugin.js` must be reachable at the same origin.
For production, host on any static service that returns proper CORS headers.
