const LABELS: Record<string, string> = {
  design_overview: 'Inspect design file',
  design_api_info: 'Read design API docs',
  design_export_shape: 'Export shape',
  design_import_image: 'Import image',
  design_execute_code: 'Edit canvas (run code)'
}

export function tandemActionLabel(name: string): string {
  return LABELS[name] ?? name
}
