# 0003 — Shared source and private provisioning

- **Status:** accepted
- **Date:** 2026-12-03
- **Amends:** [0002](0002-figma-plugin-spike.md)

Tandem now has a working standalone Figma chat plugin with direct model requests
and Figma Plugin API actions. The earlier plan to defer its implementation no
longer describes the current code.

Maintain one neutral application implementation for personal and organizational
use. Store deployment-specific endpoint defaults, public CA certificates, and setup
notes separately in private provisioning storage. The application branch can be
mirrored; a private provisioning branch is a separate ref, not part of an exact
public mirror. Preserve historical source while its publication review continues.

Figma builds use blank defaults unless `TANDEM_FIGMA_DEFAULTS_FILE` explicitly
selects a non-secret JSON configuration. API keys are never packaged. The manifest
allows user-selected endpoints without rebuilding. Certificate trust is handled by
the recipient’s operating system; bundling a certificate does not establish trust.
The optional Node companion also retains normal TLS verification.

This replaces separate application editions. Deployment setup may differ, but
features and fixes belong in the common application source.
