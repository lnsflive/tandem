# Penpot Plugin — Deployment (mirror)

Source: https://help.penpot.app/plugins/deployment/
Fetched: 2026-06-15

How to host a Penpot plugin so it's reachable by URL. Tandem currently
serves `plugins/penpot/` from `localhost:4173` for development; production
deployment will use one of the patterns below.

## Build

```bash
npm run build   # or pnpm/yarn equivalent
```

Output ends up in `dist/` (or framework-specific subfolder like `apps/<name>/`
or `browser/`). Both `manifest.json` and `plugin.js` must be reachable at
the same origin from the resulting URL.

## CORS — required for all hosting

Penpot loads the plugin cross-origin from `https://design.penpot.app`, so
**every host must serve `Access-Control-Allow-Origin: *`** (or a more
restricted equivalent). Each platform below has its own configuration
file:

| Platform | File | Contents |
|---|---|---|
| Netlify | `_headers` (in `public/`) | `/*\n  Access-Control-Allow-Origin: *` |
| Cloudflare Pages | `_headers` (in `public/`) | same as Netlify |
| Surge | `CORS` (in `public/`) | `*` |

## Hosting options

### Netlify

- **Git connect:** Sign in (GitHub/GitLab/Bitbucket/Azure DevOps) → connect
  repo → Netlify auto-detects the framework and offers a default build.
- **Drag-and-drop:** Run `npm run build` → drop the build folder onto
  https://app.netlify.com/drop. Drop the **inner** folder (where
  `manifest.json` lives), not the wrapper `dist/`.

### Cloudflare Pages

- **Git connect:** Workers & Pages → Create → Page → Connect to Git → pick
  repo → configure build → deploy.
- **Direct upload:** Workers & Pages → Create → Page → Upload assets → drag
  the build folder.

### Surge

CLI tool with free `*.surge.sh` subdomains.

```bash
npm install --global surge
surge login          # or surge signup

echo '*' > public/CORS
npm run build

surge
# project: /path/to/dist
# domain : https://my-plugin.surge.sh
```

## Submitting to Penpot's catalog

Once your plugin is hosted at a stable URL and tested, you can submit it
to Penpot's plugin catalog so any user can install it from inside Penpot
without pasting a manifest URL. See https://penpot.app/penpothub/plugins
for the submission flow.
