import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { build } from 'esbuild';
import cytoscape from 'cytoscape';
import * as view from 'tag-ontology/view';
import type { MindMapData } from '../src/mindmap.ts';

class Element {
  tagName: string;
  ownerDocument: FakeDocument;
  style: { transform: string; setProperty(k: string, v: string): void };
  children: Element[] = [];
  parent?: Element;
  classes = new Set<string>();
  attrs: Record<string, string> = {};
  text = '';
  hidden = false;
  disabled = false;
  removed = false;
  value = '';
  placeholder = '';
  events = new Map<string, (event?: { preventDefault(): void }) => void>();
  css: Record<string, string> = {};
  classList: {
    add: (...names: string[]) => void;
    remove: (...names: string[]) => void;
    toggle: (name: string, on?: boolean) => boolean;
    contains: (name: string) => boolean;
  };

  constructor(tagName: string, doc: FakeDocument) {
    this.tagName = tagName;
    this.ownerDocument = doc;
    this.style = {
      transform: '',
      setProperty: (k: string, v: string) => { this.css[k] = v; },
    };
    this.classList = {
      add: (...names: string[]) => { for (const n of names) if (n) this.classes.add(n); },
      remove: (...names: string[]) => { for (const n of names) this.classes.delete(n); },
      toggle: (name: string, on?: boolean) => {
        const next = on ?? !this.classes.has(name);
        if (next) this.classes.add(name); else this.classes.delete(name);
        return next;
      },
      contains: (name: string) => this.classes.has(name),
    };
  }

  get className(): string { return [...this.classes].join(' '); }
  set className(cls: string) {
    this.classes.clear();
    for (const part of cls.split(/\s+/)) if (part) this.classes.add(part);
  }
  get textContent(): string { return this.text; }
  set textContent(v: string) { this.text = v ?? ''; }
  get firstChild(): Element | null { return this.children[0] ?? null; }
  appendChild(child: Element) {
    child.remove();
    child.removed = false;
    child.parent = this;
    this.children.push(child);
    return child;
  }
  removeChild(child: Element) {
    this.children = this.children.filter(c => c !== child);
    child.parent = undefined;
    child.removed = true;
    return child;
  }
  remove() {
    if (this.parent) this.parent.children = this.parent.children.filter(child => child !== this);
    this.parent = undefined;
    this.removed = true;
  }
  setAttribute(key: string, value: string) {
    this.attrs[key] = value;
    if (key === 'placeholder') this.placeholder = value;
  }
  addEventListener(name: string, callback: (event?: { preventDefault(): void }) => void) {
    this.events.set(name, callback);
  }
  removeEventListener(name: string) {
    this.events.delete(name);
  }
  all(): Element[] { return [this, ...this.children.flatMap(child => child.all())]; }
}

class FakeDocument {
  createElement(tag: string): Element { return new Element(tag, this); }
  createElementNS(_ns: string, tag: string): Element { return new Element(tag, this); }
}

async function setup(color: (tag: string) => string | undefined = () => undefined) {
  let width = 0, height = 0, fits = 0, zoom = 1, disconnected = false, destroyed = false, resize = () => {};
  let pan = { x: 0, y: 0 }, min = 0.000001, moves = 0;
  const handlers = new Map<string, () => void>();
  let options: { minZoom: number; autoungrabify?: boolean } | undefined;
  const positions = new Map<string, { x: number; y: number }>();
  const node = (id: string) => ({
    id: () => id,
    empty: () => !positions.has(id),
    nonempty: () => positions.has(id),
    position(at?: { x: number; y: number }) { if (at) positions.set(id, at); return positions.get(id); },
    renderedPosition: () => positions.get(id),
    remove: () => positions.delete(id),
  });
  const graph = {
    on(events: string, callback: () => void) { for (const name of events.split(' ')) handlers.set(name, callback); },
    batch(callback: () => void) { callback(); },
    nodes: () => [...positions.keys()].map(node),
    getElementById: node,
    add(item: { data: { id: string }; position: { x: number; y: number } }) { positions.set(item.data.id, item.position); },
    width: () => width,
    height: () => height,
    resize() {},
    zoom(value?: { level: number }) { if (value) zoom = value.level; return zoom; },
    minZoom(value?: number) { if (value !== undefined) min = value; return min; },
    maxZoom: () => 2.5,
    elements: () => ({
      boundingBox() {
        const xs = [...positions.values()].map(p => p.x), ys = [...positions.values()].map(p => p.y);
        const x1 = Math.min(...xs) - 20, y1 = Math.min(...ys) - 10;
        return { x1, y1, w: Math.max(...xs) + 20 - x1, h: Math.max(...ys) + 10 - y1 };
      },
    }),
    viewport(value: { zoom: number; pan: { x: number; y: number } }) {
      fits++;
      zoom = Math.max(min, Math.min(2.5, value.zoom));
      pan = value.pan;
    },
    pan: (value?: { x: number; y: number }) => { if (value) { pan = value; handlers.get('pan')?.(); } return pan; },
    animate(_spec: unknown, opts?: { complete?: () => void }) { handlers.get('pan')?.(); opts?.complete?.(); },
    destroy() { destroyed = true; },
  };
  const context = createContext({
    console,
    setTimeout,
    clearTimeout,
    window: { setTimeout, clearTimeout },
    ResizeObserver: class {
      constructor(callback: () => void) { resize = callback; }
      observe() {}
      disconnect() { disconnected = true; }
    },
  });
  const cyModule = new SyntheticModule(['default'], function () {
    this.setExport('default', (opts: { minZoom: number; autoungrabify?: boolean }) => { options = opts; return graph; });
  }, { context });
  await cyModule.link(() => { throw new Error('Unexpected import'); });
  await cyModule.evaluate();

  const bundled = await build({
    entryPoints: [fileURLToPath(new URL('../src/mindmap.ts', import.meta.url))],
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    external: ['cytoscape', './search.ts', 'tag-ontology/view'],
  });
  const code = bundled.outputFiles[0]!.text;
  const search = new SyntheticModule(['TagSuggest'], function () {
    this.setExport('TagSuggest', class { close() {} });
  }, { context });
  await search.link(() => { throw new Error('Unexpected import'); });
  await search.evaluate();
  const viewModule = new SyntheticModule(Object.keys(view), function () {
    for (const [k, v] of Object.entries(view)) this.setExport(k, v);
  }, { context });
  await viewModule.link(() => { throw new Error('Unexpected import'); });
  await viewModule.evaluate();
  const module = new SourceTextModule(code, { context });
  await module.link(specifier => {
    if (specifier === 'cytoscape') return cyModule;
    if (specifier === './search.ts') return search;
    if (specifier === 'tag-ontology/view') return viewModule;
    throw new Error(`Unexpected static import: ${specifier}`);
  });
  await module.evaluate();

  const Constructor = (module.namespace as {
    MindMap: new(
      root: Element,
      select: (tag: string) => void,
      toggle: (tag: string) => void,
      start: { app: object; suggest(query: string): never[]; choose(tag?: string): void; color(tag: string): string | undefined; onMove?(): void },
    ) => { draw(data: MindMapData): void; fit(): void; focusOn(id: string): void; refreshLocale(): void; destroy(): void };
  }).MindMap;
  const doc = new FakeDocument();
  const root = new Element('div', doc), selected: string[] = [], toggled: string[] = [], chosen: (string | undefined)[] = [];
  const map = new Constructor(
    root,
    tag => selected.push(tag),
    tag => toggled.push(tag),
    { app: {}, suggest: () => [], choose: tag => chosen.push(tag), color, onMove: () => { moves++; } },
  );
  return {
    root, map, selected, toggled, chosen,
    options: () => options,
    zoom: () => zoom,
    fits: () => fits,
    pan: () => pan,
    moves: () => moves,
    viewport(x: number, y: number, scale: number) { pan = { x, y }; zoom = scale; resize(); },
    emit: (name: string) => handlers.get(name)!(),
    min: () => min,
    resize(w: number, h: number) { width = w; height = h; resize(); },
    disconnected: () => disconnected,
    disposed: () => disconnected && destroyed,
  };
}

const data: MindMapData = { root: 'root', nodes: [{ id: '#root', tag: 'root', name: 'Root', x: 0, y: 0, expandable: true, expanded: false }], edges: [] };

test('pan and zoom update only the layer transform instead of inherited CSS variables', async () => {
  const t = await setup(); t.resize(800, 600); t.map.draw(data); t.viewport(25, -40, 1.5);
  const layer = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-layer'))!;
  assert.equal(layer.style.transform, 'translate(25px, -40px) scale(1.5)');
  assert.equal(layer.css['--mindmap-pan-x'], undefined); t.map.destroy();
});

test('the layer is composited only while the view moves, then paints sharp again', async () => {
  const t = await setup(); t.resize(800, 600); t.map.draw(data);
  const layer = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-layer'))!;
  assert.equal(layer.classes.has('is-moving'), false);
  t.emit('zoom'); t.emit('pan');
  assert.equal(layer.classes.has('is-moving'), true);
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.equal(layer.classes.has('is-moving'), false);
  t.emit('resize');
  assert.equal(layer.classes.has('is-moving'), false); t.map.destroy();
});

test('a hidden mind map defers Fit until its pane has a size and permits fitting large maps', async () => {
  const t = await setup(); t.map.draw(data); t.map.fit();
  assert.equal(t.fits(), 0, 'zero-sized background tab must retain its pending fit');
  t.resize(800, 600); assert.equal(t.fits(), 1);
  assert.equal(t.zoom(), 1, 'a single starting node should not zoom so far in that its children begin off-screen');
  assert.ok(t.options()!.minZoom <= 0.001);
  t.map.destroy(); assert.ok(t.disposed());
});

test('zooming out stops at half the room Fit gives the map, Fit lands above it, and a closed branch moves nothing', async () => {
  const t = await setup(); t.resize(800, 600);
  assert.equal(t.min(), 0.000001, 'no limit before there is a map');
  t.map.draw(data);
  assert.equal(t.min(), 0.5, 'a small map stops at half of 100%');
  const wide: MindMapData = { root: 'root', nodes: [...data.nodes, { id: '#far', tag: 'far', name: 'Far', x: 4000, y: 0, expandable: false, expanded: false }], edges: [] };
  t.map.draw(wide);
  assert.equal(t.min(), 672 / 4040 / 2);
  t.map.fit(); assert.equal(t.zoom(), 672 / 4040);
  t.resize(400, 600);
  assert.equal(t.min(), 272 / 4040 / 2, 'a narrower pane lowers the limit');
  const tall: MindMapData = { root: 'root', nodes: [...data.nodes, { id: '#low', tag: 'low', name: 'Low', x: 0, y: 980, expandable: false, expanded: false }], edges: [] };
  t.resize(800, 300); t.map.draw(tall); t.map.fit();
  assert.equal(t.zoom(), 172 / 1000, 'Fit frames the map within the full viewport margins');
  assert.ok(t.min() <= t.zoom() / 2);
  t.viewport(5, 6, 0.001); t.map.draw(data);
  assert.equal(t.zoom(), 0.001); assert.equal(t.min(), 0.001); t.map.destroy();
});

test('Fit centers the map at the full viewport center', async () => {
  const t = await setup(); t.resize(800, 600); t.map.draw(data);
  t.map.fit();
  assert.equal(t.pan().x, 400); assert.equal(t.pan().y, 300);
  t.resize(500, 400); t.map.fit();
  assert.equal(t.pan().x, 250); assert.equal(t.pan().y, 200);
  t.map.destroy();
});

test('labels sit inside the gesture container and separate selection from branch buttons', async () => {
  const t = await setup(); t.resize(800, 600); t.map.draw(data);
  const stage = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-stage'))!;
  const layer = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-layer'))!;
  assert.equal(layer.parent, stage, 'wheel and pinch over a label must reach the pan/zoom container');
  const label = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-name'))!;
  const toggle = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-toggle'))!;
  label.events.get('click')!(); assert.deepEqual(t.selected, ['root']); assert.deepEqual(t.toggled, []);
  toggle.events.get('click')!(); assert.deepEqual(t.toggled, ['root']);
  assert.equal(toggle.attrs['aria-expanded'], 'false');
  assert.equal(label.attrs['aria-label'], 'Show #root details');
  t.map.destroy();
});

test('destroy disconnects observers, disposes cytoscape, and removes the root element', async () => {
  const t = await setup();
  t.map.destroy();
  assert.equal(t.disposed(), true);
  assert.ok(!t.root.all().some(el => el.classes.has('tag-ontology-mindmap')));
});

test('the initial mind map shows a starting-tag picker until a starting tag is chosen', async () => {
  const t = await setup();
  t.map.draw({ nodes: [], edges: [], roots: ['a', 'b'] });
  const start = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-start'))!;
  assert.equal(start.hidden, false);
  assert.ok(start.classes.has('tag-ontology-explorer-start'), 'reuse the explorer start screen styling');
  assert.ok(t.root.all().some(el => el.text === 'Root tags'));
  assert.ok(t.root.all().find(el => el.text === '#a')!.classes.has('tag'));
  t.root.all().find(el => el.text === '#a')!.events.get('click')!({ preventDefault() {} });
  assert.deepEqual(t.chosen, ['a']);
  t.map.draw(data);
  assert.equal(start.hidden, true);
  t.map.destroy();
});

test('the hidden positioning nodes cannot be dragged away from the HTML labels', async () => {
  const t = await setup();
  const cy = cytoscape({ headless: true, autoungrabify: t.options()!.autoungrabify, elements: [{ data: { id: 'root' } }] });
  assert.equal(cy.getElementById('root').grabbable(), false);
  cy.destroy(); t.map.destroy();
});

test('starting tags use custom colors only while enabled, including the continue tag', async () => {
  let custom = false;
  const t = await setup(tag => custom ? (tag === 'a' ? '#123456' : '#abcdef') : undefined);
  const picker = { nodes: [], edges: [], roots: ['a'], startFrom: 'b' };
  for (const enabled of [false, true, false]) {
    custom = enabled; t.map.draw(picker);
    const chips = t.root.all().filter(el => el.classes.has('tag'));
    assert.equal(chips.length, 2);
    assert.equal(chips.find(el => el.text === '#a')!.css['--tag-ontology-tags'], enabled ? '#123456' : undefined);
    assert.equal(chips.find(el => el.text === 'Continue from #b')!.css['--tag-ontology-tags'], enabled ? '#abcdef' : undefined);
  }
  t.map.destroy();
});

test('onMove notifies on user pan/zoom, fit, and non-selected anchor pan, not during focusOn or selected anchor hold', async () => {
  const t = await setup();
  t.resize(800, 600);
  t.map.draw({ ...data, selected: '#root' });
  assert.equal(t.moves(), 0);

  t.map.focusOn('#root');
  assert.equal(t.moves(), 0, 'focusOn animation suppresses onMove');

  t.map.draw({ ...data, selected: '#root', nodes: [
    { id: '#root', tag: 'root', name: 'Root', x: 50, y: 20, expandable: true, expanded: true },
    { id: '#other', tag: 'other', name: 'Other', x: 100, y: 40, expandable: true, expanded: false },
  ] });
  assert.equal(t.moves(), 0);

  t.map.draw({ ...data, selected: '#root', anchor: '#other', nodes: [
    { id: '#root', tag: 'root', name: 'Root', x: 50, y: 20, expandable: true, expanded: true },
    { id: '#other', tag: 'other', name: 'Other', x: 120, y: 60, expandable: true, expanded: true },
  ] });
  const before = t.moves();
  assert.equal(before, 1);

  t.emit('pan');
  assert.equal(t.moves(), before + 1);
  t.map.fit();
  assert.equal(t.moves(), before + 2);
  t.map.destroy();
});

test('mind map localizes start screen, card aria labels, and updates across refreshLocale', async () => {
  const t = await setup();
  t.resize(800, 600);
  try {
    t.map.draw({ ...data, root: undefined, roots: ['a'], startFrom: 'b' });
    view.setLocale('ko');
    t.map.refreshLocale();
    const start = t.root.all().find(el => el.classes.has('tag-ontology-mindmap-start'))!;
    assert.ok(start.all().some(el => el.text === '어디서 시작할까요?'));
    assert.ok(start.all().some(el => el.text === '#b에서 계속'));
    const input = start.all().find(el => el.placeholder === '태그 또는 별칭 검색')!;
    assert.equal(input.attrs['aria-label'], '시작 태그 선택');

    t.map.draw(data);
    t.map.draw({ ...data, selected: '#root', anchor: '#other' });
    const movesBefore = t.moves();
    view.setLocale('en');
    t.map.refreshLocale();
    assert.ok(t.root.all().some(el => el.attrs['aria-label'] === 'Show #root details'));
    view.setLocale('ko');
    t.map.refreshLocale();
    assert.equal(t.moves(), movesBefore, 'refreshLocale updates labels in place without triggering pan or onMove');
    assert.ok(t.root.all().some(el => el.attrs['aria-label'] === '#root 세부 정보 보기'));
    assert.ok(t.root.all().some(el => el.attrs['aria-label'] === '#root 펼치기'));
  } finally {
    view.setLocale('en');
    t.map.destroy();
  }
});
