/**
 * Global open/close state for the Settings overlay.
 *
 * Settings is shown as a slideover OVER the workspace (not a separate route)
 * so the embedded Penpot canvas iframe — and its live MCP plugin connection —
 * never unmounts. Tearing the iframe down (e.g. routing to /settings) drops the
 * MCP plugin, which is why "Test MCP" needs the canvas kept alive.
 */
export function useSettingsOverlay() {
  const isOpen = useState('tandem:settings-overlay', () => false)

  function open() {
    isOpen.value = true
  }

  function close() {
    isOpen.value = false
  }

  return { isOpen, open, close }
}
