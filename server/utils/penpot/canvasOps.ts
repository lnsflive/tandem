import { READ_PENPOT_CANVAS_CONTEXT_CODE, normalizePenpotCanvasContext } from '../penpotCanvasContext'

export interface CanvasOpDefinition {
  id: string
  description: string
  /** JSON-schema-ish hint for API docs/tests. */
  params: Record<string, string>
  buildCode: (params: Record<string, unknown>) => string
  normalize?: (raw: unknown) => unknown
}

function num(params: Record<string, unknown>, key: string, fallback: number): number {
  const value = params[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function str(params: Record<string, unknown>, key: string, fallback: string): string {
  const value = params[key]
  return typeof value === 'string' && value.trim() ? value : fallback
}

export const CANVAS_OPS: Record<string, CanvasOpDefinition> = {
  'read-context': {
    id: 'read-context',
    description: 'Read current file, page, and selection from the connected plugin.',
    params: {},
    buildCode: () => READ_PENPOT_CANVAS_CONTEXT_CODE,
    normalize: raw => normalizePenpotCanvasContext(raw)
  },

  'count-shapes': {
    id: 'count-shapes',
    description: 'Count shapes on the current page root.',
    params: {},
    buildCode: () => `
const page = penpot.currentPage;
if (!page?.root) return { count: 0 };
function walk(shape) {
  let n = 1;
  if (shape.children) for (const c of shape.children) n += walk(c);
  return n;
}
return { count: walk(page.root), pageId: page.id, pageName: page.name };
`.trim()
  },

  'list-shapes': {
    id: 'list-shapes',
    description: 'List top-level shapes on the current page (id, type, name, bounds).',
    params: { depth: 'optional number — child depth (default 1)' },
    buildCode: (params) => {
      const depth = num(params, 'depth', 1)
      return `
const page = penpot.currentPage;
if (!page?.root) return { shapes: [] };
const maxDepth = ${depth};
function describe(shape, d) {
  const item = {
    id: shape.id,
    name: shape.name ?? null,
    type: shape.type ?? null,
    x: shape.x ?? null,
    y: shape.y ?? null,
    width: shape.width ?? null,
    height: shape.height ?? null
  };
  if (d >= maxDepth || !shape.children?.length) return [item];
  return [item, ...shape.children.flatMap(c => describe(c, d + 1))];
}
return { shapes: (page.root.children ?? []).flatMap(c => describe(c, 1)) };
`.trim()
    }
  },

  'read-selection': {
    id: 'read-selection',
    description: 'Read the current canvas selection bounds.',
    params: {},
    buildCode: () => `
const sel = penpot.selection ?? [];
return {
  count: sel.length,
  items: sel.map(s => ({
    id: s.id,
    name: s.name ?? null,
    type: s.type ?? null,
    width: s.width ?? null,
    height: s.height ?? null,
    x: s.x ?? null,
    y: s.y ?? null
  }))
};
`.trim()
  },

  'setup-test-rectangle': {
    id: 'setup-test-rectangle',
    description: 'Create or select a wide test rectangle for edit tests.',
    params: {},
    buildCode: () => `
const page = penpot.currentPage;
if (!page) throw new Error('No current Penpot page');
const findByName = (shape, name) => {
  if (shape.name === name) return shape;
  if (shape.children) {
    for (const c of shape.children) {
      const found = findByName(c, name);
      if (found) return found;
    }
  }
  return null;
};
let shape = findByName(page.root, 'tandem-test-rect');
if (!shape) {
  shape = penpot.createRectangle();
  shape.name = 'tandem-test-rect';
  shape.resize(160, 80);
  shape.x = 320;
  shape.y = 240;
}
penpot.selection = [shape];
return {
  id: shape.id,
  name: shape.name,
  width: shape.width,
  height: shape.height
};
`.trim()
  },

  'square-selection': {
    id: 'square-selection',
    description: 'Resize the selected shape to a square (max side length).',
    params: {},
    buildCode: () => `
const shape = penpot.selection[0];
if (!shape) throw new Error('Nothing selected');
const side = Math.max(shape.width ?? 0, shape.height ?? 0);
shape.resize(side, side);
return { id: shape.id, width: shape.width, height: shape.height, isSquare: true };
`.trim()
  },

  'create-rectangle': {
    id: 'create-rectangle',
    description: 'Create a filled rectangle on the current page.',
    params: {
      x: 'number (default 100)',
      y: 'number (default 100)',
      width: 'number (default 120)',
      height: 'number (default 80)',
      fill: 'hex color (default #2563eb)',
      name: 'string (default tandem-test-rect)'
    },
    buildCode: (params) => {
      const x = num(params, 'x', 100)
      const y = num(params, 'y', 100)
      const w = num(params, 'width', 120)
      const h = num(params, 'height', 80)
      const fill = str(params, 'fill', '#2563eb')
      const name = str(params, 'name', 'tandem-test-rect')
      return `
const page = penpot.currentPage;
if (!page) throw new Error('No current Penpot page');
const shape = penpot.createRectangle();
shape.name = ${JSON.stringify(name)};
shape.resize(${w}, ${h});
shape.x = ${x};
shape.y = ${y};
shape.fills = [{ fillColor: ${JSON.stringify(fill)}, fillOpacity: 1 }];
penpot.selection = [shape];
return { id: shape.id, name: shape.name, type: shape.type, x: shape.x, y: shape.y, width: shape.width, height: shape.height };
`.trim()
    }
  },

  'create-triangle': {
    id: 'create-triangle',
    description: 'Create a filled triangle path above the selected shape or at x/y.',
    params: {
      fill: 'hex color (default #ef4444)',
      size: 'number — edge length (default 80)',
      aboveSelection: 'boolean — place above selection (default true)'
    },
    buildCode: (params) => {
      const fill = str(params, 'fill', '#ef4444')
      const size = num(params, 'size', 80)
      const above = params.aboveSelection !== false
      return `
const page = penpot.currentPage;
if (!page) throw new Error('No current Penpot page');
let x = 200, y = 120;
const sel = penpot.selection[0];
if (${above} && sel) {
  x = sel.x + (sel.width - ${size}) / 2;
  y = sel.y - ${size} - 16;
} else if (sel) {
  x = sel.x;
  y = sel.y - ${size} - 16;
}
const h = ${size} * Math.sqrt(3) / 2;
const d = \`M \${${size} / 2} 0 L \${${size}} \${h} L 0 \${h} Z\`;
const path = penpot.createPath();
path.name = 'tandem-test-triangle';
path.x = x;
path.y = y;
if ('d' in path) {
  path.d = d;
} else {
  path.content = d;
}
path.fills = [{ fillColor: ${JSON.stringify(fill)}, fillOpacity: 1 }];
penpot.selection = [path];
return { id: path.id, name: path.name, type: path.type, x: path.x, y: path.y, width: path.width, height: path.height };
`.trim()
    }
  },

  'set-selection-fill': {
    id: 'set-selection-fill',
    description: 'Set fill color on the currently selected shape.',
    params: { fill: 'hex color (default #22c55e)' },
    buildCode: (params) => {
      const fill = str(params, 'fill', '#22c55e')
      return `
const shape = penpot.selection[0];
if (!shape) throw new Error('Nothing selected');
shape.fills = [{ fillColor: ${JSON.stringify(fill)}, fillOpacity: 1 }];
return { id: shape.id, name: shape.name, fill: ${JSON.stringify(fill)} };
`.trim()
    }
  },

  'create-beside-selection': {
    id: 'create-beside-selection',
    description: 'Create a rectangle beside the selection matching its size and fill.',
    params: {
      side: 'left | right (default right)',
      gap: 'number px between shapes (default 16)',
      fill: 'optional hex override; default copies selection fill or #2563eb',
      name: 'string (default tandem-beside-copy)'
    },
    buildCode: (params) => {
      const side = str(params, 'side', 'right')
      const gap = num(params, 'gap', 16)
      const fillOverride = typeof params.fill === 'string' ? params.fill : null
      const name = str(params, 'name', 'tandem-beside-copy')
      return `
const sel = penpot.selection[0];
if (!sel) throw new Error('Nothing selected');
const gap = ${gap};
const side = ${JSON.stringify(side)};
const w = sel.width ?? 120;
const h = sel.height ?? 80;
let x = sel.x ?? 0;
let y = sel.y ?? 0;
if (side === 'left') x = (sel.x ?? 0) - w - gap;
else x = (sel.x ?? 0) + w + gap;
const shape = penpot.createRectangle();
shape.name = ${JSON.stringify(name)};
shape.resize(w, h);
shape.x = x;
shape.y = y;
const overrideFill = ${fillOverride ? JSON.stringify(fillOverride) : 'null'};
if (overrideFill) {
  shape.fills = [{ fillColor: overrideFill, fillOpacity: 1 }];
} else if (sel.fills?.length) {
  shape.fills = sel.fills.map(f => ({ ...f }));
} else {
  shape.fills = [{ fillColor: '#2563eb', fillOpacity: 1 }];
}
penpot.selection = [shape];
return {
  id: shape.id,
  name: shape.name,
  x: shape.x,
  y: shape.y,
  width: shape.width,
  height: shape.height,
  beside: side,
  referenceId: sel.id
};
`.trim()
    }
  },

  'delete-by-name-prefix': {
    id: 'delete-by-name-prefix',
    description: 'Delete shapes whose names start with a prefix (cleanup helper).',
    params: { prefix: 'string (default tandem-test-)' },
    buildCode: (params) => {
      const prefix = str(params, 'prefix', 'tandem-test-')
      return `
const page = penpot.currentPage;
if (!page?.root) return { deleted: [] };
const prefix = ${JSON.stringify(prefix)};
const deleted = [];
function walk(shape) {
  if (shape.name?.startsWith(prefix)) {
    deleted.push({ id: shape.id, name: shape.name });
    shape.remove();
    return;
  }
  if (shape.children) for (const c of [...shape.children]) walk(c);
}
for (const c of [...(page.root.children ?? [])]) walk(c);
return { deleted, count: deleted.length };
`.trim()
    }
  }
}

export const CANVAS_OP_IDS = Object.keys(CANVAS_OPS)

export function getCanvasOp(opId: string): CanvasOpDefinition | null {
  return CANVAS_OPS[opId] ?? null
}

export function listCanvasOps() {
  return CANVAS_OP_IDS.map((id) => {
    const op = CANVAS_OPS[id]!
    return { id: op.id, description: op.description, params: op.params }
  })
}
