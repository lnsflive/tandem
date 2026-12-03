# Distribute a configured Figma plugin

Build the same application source for every deployment. Keep organization-specific
endpoint defaults, public CA certificates, and setup notes in private storage. A
separate private provisioning branch or repository can hold those files while the
application branch remains shared. A Git mirror has identical refs; adding private
tracked files makes it a different branch rather than an exact mirror.

## Select non-secret defaults

A private `figma-defaults.json` contains only:

```json
{
  "baseUrl": "https://models.example.com/v1",
  "model": "your-model-id"
}
```

Use an absolute path to select it for a build or package:

```sh
TANDEM_FIGMA_DEFAULTS_FILE=/absolute/path/figma-defaults.json pnpm plugin:figma:package
```

Without this variable the plugin ships blank settings. Root `.env` values do not
set Figma distribution defaults. The selected file rejects additional fields and
URLs containing embedded credentials or query parameters. Never put an API key,
password, private key, or client certificate in a distribution config or archive.
Each recipient supplies their own API key in the plugin’s masked Settings input.
Existing saved settings take precedence over packaged defaults.

The standard plugin ZIP contains only `manifest.json`, `code.js`, and `ui.html`.
Distribute optional public CA certificates and setup instructions separately through
private storage. Do not add them to the application tree or the public release.

## Configure certificate trust

Figma’s plugin requests run in its browser environment. A PEM beside `ui.html`
does not make that certificate trusted. Provision an organization-approved public
CA through managed device policy or the operating system trust store, then restart
Figma. Verify its fingerprint through the organization’s trusted channel before
installation. This repository does not change system trust automatically.

For the optional Node companion, use the runtime’s supported CA configuration,
such as `NODE_EXTRA_CA_CERTS=/absolute/path/public-ca-bundle.pem`. That config does
not configure Figma or browser trust. Keep TLS verification enabled; never use
`NODE_TLS_REJECT_UNAUTHORIZED=0` or per-host certificate bypasses.

The provider must also be reachable from the recipient’s machine and permit the
plugin’s browser-origin CORS requests.

## Review a distributable source tree

Run `pnpm audit:source` to check tracked files for private config paths and embedded
PEM material. For an organization-specific review, set `TANDEM_PRIVATE_TERMS_FILE`
to a private newline-delimited list of forbidden names or domains. Matches report
only filenames. This checks the current tree, not historical commits, Git hosting
PR refs, release artifacts, screenshots, or credentials held outside Git. Review
those separately before changing repository visibility.
