import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { transform } from 'esbuild';
import { Ontology } from 'tag-ontology';
import * as view from 'tag-ontology/view';
import * as palettes from '../src/palettes.ts';
import type { MindMapData, MindMapStart } from '../src/mindmap.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/settings.ts';
import type { NativeData } from 'tag-ontology/view';
import * as coreModule from 'tag-ontology';
import { apply, type Change, type RawDictionary, type Usage } from 'tag-ontology';

class Element {
  tag = ''; children: Element[] = []; text = ''; hidden = false; open = false; value = ''; removed = false; attrs: Record<string, string> = {}; classes = new Set<string>();
  events = new Map<string, (event?: unknown) => void>();
  css: Record<string, string> = {}; disabled = false; checked = false; shown = true; isShown() { return this.shown; }
  scrollTop = 0; isConnected?: boolean; devicePixelRatio?: number;
  // The window the element is in, like Obsidian's Node.win.
  win?: Element;
  setText(text: string) { this.text = text; } focused = false; focus() { this.focused = true; }
  setCssProps(props: Record<string, string>) { Object.assign(this.css, props); }
  getBoundingClientRect() { return { left: 10, bottom: 20, width: 30 }; }
  querySelectorAll() { return []; } querySelector() { return null; }
  createDiv(options?: string | { text?: string; cls?: string }) { return this.createEl('div', typeof options === 'string' ? { cls: options } : options); }
  createSpan(options?: { text?: string; cls?: string }) { return this.createEl('span', options); }
  createEl(tag: string, options?: { text?: string; cls?: string; attr?: Record<string, string> }) {
    const child = new Element(); child.tag = tag; child.text = options?.text ?? ''; this.children.push(child);
    for (const cls of options?.cls?.split(' ') ?? []) if (cls) child.classes.add(cls);
    Object.assign(child.attrs, options?.attr ?? {});
    return child;
  }
  // Every listener for an event runs, as in the DOM.
  addEventListener(event: string, fn: (event?: unknown) => void) { const prev = this.events.get(event); this.events.set(event, prev ? e => { prev(e); fn(e); } : fn); }
  removeEventListener(event: string) { this.events.delete(event); }
  setAttribute(name: string, value: string) { this.attrs[name] = value; } removeAttribute(name: string) { delete this.attrs[name]; }
  contains(el: unknown) { return this.all().includes(el as Element); }
  addClass(cls: string) { this.classes.add(cls); } removeClass(cls: string) { this.classes.delete(cls); }
  toggleClass(cls: string, on: boolean) { if (on) this.classes.add(cls); else this.classes.delete(cls); }
  empty() { this.children = []; } remove() { this.removed = true; }
  all(): Element[] { return [this, ...this.children.flatMap(c => c.all())]; }
}
class File {}
type Controller = { readonly savedExpanded: string[]; attach(): void; refresh(redraw?: boolean): void; redraw2d(operation?: string): void; reweight2d(): void; repaint2d(): void; refreshLocale(): void; recolor(): void; renderPanel(): void; destroy(): void; mount(el: Element): void; unmount(el?: Element): void;
  graphMode(leaf: object): string; switchMode(leaf: object, mode: string): Promise<void>; activate(leaf: object | null): void;
  link(view: LinkedGraph): void; unlink(view: LinkedGraph): void; clickTag(tag: string, double: boolean, leaf?: object): void; expandAll(): void; collapseAll(): void;
  showNote(path: string): void; showGroup(tag: string, source?: ExplorerPanel): void; noteRenamed(from: string, to: string): void; explorer?: ExplorerPanel };
interface ExplorerPanel { groupNotes(tag: string): { path: string; mtime: number }[] | undefined; takeOut(tag: string, paths: string[]): void }
interface LinkedGraph { draw(operation: string): void; paint(): void; has(tag: string): boolean; focusOn(tag: string): void; renamed?(from: string, to: string): void }
// Stands in for the 3D view: it records what the sidebar state asks of it.
const linkedGraph = (has: (tag: string) => boolean = () => false) => {
  const calls: string[] = [];
  return { calls, has, draw(operation: string) { calls.push('draw:' + operation); }, paint() { calls.push('paint'); }, focusOn(tag: string) { calls.push('focus:' + tag); } };
};

const raw: RawDictionary = {
  cs: { description: '', broader: [] }, sec: { description: '', broader: [] },
  ml: { description: '', broader: ['cs'] }, dl: { description: '', broader: ['ml'] },
  crypto: { description: '', broader: ['cs', 'sec'] },
  overfitting: { description: '', broader: ['ml'], related: ['dl'] },
  loose: { description: '' },
};
const model = new Ontology(raw, []);
const settle = () => new Promise<void>(resolve => setImmediate(resolve));
const core = (): NativeData => ({ numLinks: 5, nodes: {
  'A.md': { type: '', links: { '#DL': true, 'B.md': true } },
  'B.md': { type: '', links: { '#crypto': true, '#loose': true, '#to-read': true } },
  'C.md': { type: '', links: {} },
  '#DL': { type: 'tag', links: {} }, '#crypto': { type: 'tag', links: {} },
  '#loose': { type: 'tag', links: {} }, '#to-read': { type: 'tag', links: {} },
} });

// Nodes and links record what getHighlightNode() returned while they were drawn: null draws normally, anything else fades
// whatever is not linked to it.
interface Link { source: { id: string }; target: { id: string }; line: { texture: unknown }; arrows?: boolean; seen?: unknown; render(): void }
interface Node { id: string; x: number; y: number; fx: number | null; fy: number | null; color: unknown; weight?: number; seen?: unknown; render?(): void }

// The tree layout is stubbed with every node in one row, 400 apart; it records the nodes it was told the tree can't place.
const inRow = (tags: string[]) => new Map(tags.map((tag, i) => [tag, { x: i * 400, y: 0 }]));
const layoutOutside: string[][] = [];
// The layout throws this many more times, standing in for anything that fails inside a render.
let layoutFails = 0;

class TestMindMap {
  el = new Element();
  data?: MindMapData; destroyed = false; fitted = 0; refreshed = 0; focused?: string;
  start: MindMapStart;
  select: (tag: string) => void; toggle: (tag: string) => void;
  constructor(_parent: unknown, select: (tag: string) => void, toggle: (tag: string) => void, start: MindMapStart) { this.start = start; this.select = select; this.toggle = toggle; mindmaps.push(this); }
  chooseRoot(tag?: string) { this.start.choose(tag); }
  draw(data: MindMapData) { this.data = data; }
  paint(selected?: string, bright?: ReadonlySet<string>) { if (this.data) { this.data.selected = selected; this.data.bright = bright; } }
  fit() { this.fitted++; }
  focusOn(id: string) { this.focused = id; }
  refreshLocale() { this.refreshed++; }
  destroy() { this.destroyed = true; }
}
const mindmaps: TestMindMap[] = [];

async function setup(settings: Partial<Settings> = {}, sendOnUpdate = true, firstRun = false, showTags = false, dictionaryFound: boolean | undefined | null = true) {
  const notices: string[] = [], sideCalls: object[] = [];
  class MenuItem {
    title = ''; checked = false; label = false; icon = ''; action = () => {};
    setTitle(title: string) { this.title = title; return this; }
    setChecked(checked: boolean) { this.checked = checked; return this; }
    setIsLabel(label: boolean) { this.label = label; return this; }
    setIcon(icon: string) { this.icon = icon; return this; }
    onClick(action: () => void) { this.action = action; return this; }
  }
  const menus: Menu[] = [];
  class Menu {
    items: MenuItem[] = []; position?: object; onClose = () => {};
    constructor() { menus.push(this); }
    addItem(callback: (item: MenuItem) => void) { const item = new MenuItem(); callback(item); this.items.push(item); return this; }
    addSeparator() { return this; }
    onHide(callback: () => void) { this.onClose = callback; }
    showAtPosition(position: object) { this.position = position; return this; }
    showAtMouseEvent() { return this; }
  }
  const canvases: Canvas[] = [];
  let canvasReady: Promise<void> = Promise.resolve();
  class Canvas {
    visible = false; unloaded = false; opened = 0; state = { zoom: 2, x: 123 };
    root: Element;
    constructor(root: Element) { this.root = root; canvases.push(this); }
    load() {} async open() { this.opened++; await canvasReady; }
    setVisible(visible: boolean) { this.visible = visible; }
    unload() { this.unloaded = true; }
  }
  // Stands in for Obsidian's Modal: open() draws it right away, and tests press its buttons.
  const modals: { titleEl: Element; contentEl: Element; closed: boolean }[] = [];
  class Modal {
    titleEl = new Element(); contentEl = new Element(); closed = false;
    onOpen() {} onClose() {}
    open() { modals.push(this); this.onOpen(); }
    close() { this.closed = true; this.onClose(); }
  }
  // Animation frames wait until a test advances the fake clock with tick().
  const frames = new Map<number, () => void>();
  let frameId = 0, clock = 0;
  // Timers run on the same clock when tick() passes their time.
  const timers = new Map<number, { at: number; fn: () => void }>();
  const tick = (ms: number) => {
    clock += ms; const due = [...frames.values()]; frames.clear(); for (const frame of due) frame();
    for (const [id, timer] of [...timers]) if (timer.at <= clock) { timers.delete(id); timer.fn(); }
  };
  const suggests: { input: Element; source: (query: string) => { tag: string }[]; onChoose: (tag: string) => void }[] = [];
  const errors: unknown[][] = [];
  const context = createContext({
    performance: { now: () => clock }, devicePixelRatio: 1, structuredClone, console: { error: (...args: unknown[]) => errors.push(args) },
    window: { requestAnimationFrame: (frame: () => void) => { frames.set(++frameId, frame); return frameId; }, cancelAnimationFrame: (id: number) => { frames.delete(id); },
      setTimeout: (fn: () => void, ms: number) => { timers.set(++frameId, { at: clock + ms, fn }); return frameId; }, clearTimeout: (id?: number) => { if (id !== undefined) timers.delete(id); } },
    document: { visibilityState: 'visible' }, createEl: () => ({ getContext: () => ({ fillRect() {} }) }),
  });
  const code = await transform(readFileSync(new URL('../src/native.ts', import.meta.url), 'utf8'), { loader: 'ts', target: 'es2022', format: 'esm' });
  const module = new SourceTextModule(code.code, { context });
  await module.link(async specifier => {
    if (specifier === './legend.ts' || specifier === './graph-modes.ts') {
      const code = await transform(readFileSync(new URL('../src/' + specifier.slice(2), import.meta.url), 'utf8'), { loader: 'ts', target: 'es2022', format: 'esm' });
      return new SourceTextModule(code.code, { context });
    }
    const exports: Record<string, unknown> = specifier === 'obsidian' ? { ItemView: class {}, Notice: class { constructor(message: string) { notices.push(message); } }, TFile: File, Modal, Menu,
        setIcon: (el: Element, id: string) => { el.attrs.icon = id; }, setTooltip: (el: Element, text: string, opts?: { placement?: string }) => { el.attrs.tooltip = el.attrs['aria-label'] = text; if (opts?.placement) el.attrs['data-tooltip-position'] = opts.placement; } }
      : specifier === './mindmap.ts' ? { MindMap: TestMindMap }
      : specifier === './graph3d.ts' ? { Graph3DCanvas: Canvas }
      : specifier === './explorer.ts' ? { ExplorerCanvas: Canvas }
      : specifier === './palettes.ts' ? { ...palettes }
      : specifier === 'tag-ontology/view' ? { ...view, treePositions: (tags: string[], _edges: unknown, _horizontal: boolean, outside: string[] = []) => { if (layoutFails > 0) { layoutFails--; throw new Error('layout failed'); } layoutOutside.push(outside); return inRow([...tags, ...outside]); } }
      : specifier === './search.ts' ? { TagSuggest: class { constructor(_app: unknown, input: Element, source: (query: string) => { tag: string }[], onChoose: (tag: string) => void) { suggests.push({ input, source, onChoose }); } } }
      : specifier === 'tag-ontology' ? { ...coreModule }
      : {};
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
    }, { context });
  });
  await module.evaluate();
  const NativeGraphs = (module.namespace as { NativeGraphs: new(owner: object) => Controller }).NativeGraphs;
  const forwarded: NativeData[] = [], engineClicks: unknown[][] = [];
  const renderSources = new Map<object, () => void>();
  const dashTexture = {}, solidTexture = { constructor: { from: () => dashTexture } };
  const renderer = {
    nodes: [] as Node[], links: [] as Link[],
    fShowArrow: true, worker: { messages: [] as unknown[], postMessage(message: unknown) { this.messages.push(message); } }, workerResults: null, sizes: {} as Record<string, number>, width: 800, height: 600, targetScale: 1, scale: 1, panX: 0, panY: 0,
    pans: [] as [number, number][],
    highlightNode: null as unknown, dragNode: null as unknown,
    getHighlightNode(): unknown { return this.dragNode || this.highlightNode; },
    changedCalls: 0, changed() { this.changedCalls++; }, resetPan() {}, setPan(x: number, y: number) { this.panX = x; this.panY = y; this.pans.push([x, y]); }, setScale(scale: number) { this.scale = scale; },
    onNodeClick(...args: unknown[]) { engineClicks.push(args); },
    setData(data: NativeData) {
      forwarded.push(data);
      this.nodes = Object.keys(data.nodes).map(id => {
        const node: Node = { id, x: 0, y: 0, fx: null, fy: null, color: data.nodes[id]!.color ?? null, render() { node.seen = renderer.getHighlightNode(); } };
        renderSources.set(node, node.render!);
        // Like the core graph, size comes from the node's weight; tests set it per id.
        (node as Node & { getSize(): number }).getSize = () => renderer.sizes[id] ?? 12;
        return node;
      });
      this.links = Object.entries(data.nodes).flatMap(([source, node]) => Object.keys(node.links).map(target => {
        const link: Link = { source: { id: source }, target: { id: target }, line: { texture: solidTexture },
          render() { link.arrows = renderer.fShowArrow; link.seen = renderer.getHighlightNode(); } };
        renderSources.set(link, link.render);
        return link;
      }));
    },
  };
  const original = { setData: renderer.setData, onNodeClick: renderer.onNodeClick, getHighlightNode: renderer.getHighlightNode };
  const contentEl = new Element(), win = new Element(); contentEl.win = win;
  const graphOptions = { showTags, showOrphans: true }, optionWrites: object[] = [];
  const dataEngine = {
    getOptions: () => ({ ...graphOptions }),
    setOptions(options: typeof graphOptions) { Object.assign(graphOptions, options); optionWrites.push(options); },
    onOptionsChange() {},
  };
  const graphView = { renderer, contentEl, dataEngine, getViewType: () => 'graph', update() { if (sendOnUpdate) renderer.setData(core()); } }, leaf = { view: graphView }, leaves: object[] = [leaf];
  const owner = {
    get native() { return controller; },
    model: model as Ontology | undefined, settings: { ...DEFAULT_SETTINGS, integrateCoreGraph: true, ...settings }, saves: 0, firstRun,
    useCoreGraph() { return owner.settings.integrateCoreGraph; },
    async saveState() { owner.saves++; }, async saveSettings() {},
    paletteEdits: [] as [number, string][], async setPaletteColor(depth: number, color: string) {
      owner.paletteEdits.push([depth, color]);
      const colors = [...owner.settings.hierarchyPalette]; colors[depth] = color;
      Object.assign(owner.settings, view.editPalette(owner.settings, colors)); controller.refresh();
    },
    paletteChoices: [] as string[], paletteDialogs: 0,
    async choosePalette(key: string) { owner.paletteChoices.push(key); Object.assign(owner.settings, view.choosePalette(owner.settings, key)); controller.refresh(); },
    promptSavePalette() { owner.paletteDialogs++; },
    opened: [] as string[], async openView(graph = '2d') { owner.opened.push(graph); },
    // The plugin reads the accent color from the theme; an empty tag color follows it.
    accent: '#8b6cef', tagColor() { return owner.settings.tagColor || owner.accent; },
    usage: undefined as Usage | undefined, checkUsage() { return owner.usage; },
    // Saving applies the change to the raw dictionary; reloading rebuilds the model from it, as the plugin does from the file.
    raw, changes: [] as Change[], reloads: 0, dictionaryPath: settings.dictionaryPath ?? DEFAULT_SETTINGS.dictionaryPath,
    dictionaryFound: dictionaryFound === null ? undefined : dictionaryFound, created: 0, error: undefined as string | undefined,
    async createDictionary() { owner.created++; return true; },
    async saveChange(change: Change, _base?: RawDictionary): Promise<boolean> { owner.changes.push(change); owner.raw = apply(owner.raw, change); return true; },
    async reload() { owner.reloads++; owner.model = new Ontology(owner.raw, []); controller.refresh(false); },
    app: { workspace: {
      getActiveViewOfType: () => undefined,
      getLeavesOfType: () => leaves,
      ensureSideLeaf: (type: string, side: string, options: object) => { sideCalls.push({ type, side, ...options }); return Promise.resolve(); },
    }, vault: { getAbstractFileByPath: (path: string) => path === owner.dictionaryPath && owner.dictionaryFound ? new File() : null } },
  };
  const controller = new NativeGraphs(owner);
  // Obsidian restores the sidebar view on startup, so tests start with it mounted.
  const sidebar = new Element();
  controller.mount(sidebar);
  const all = () => [...contentEl.all(), ...sidebar.all()];
  const ids = () => Object.keys(forwarded.at(-1)!.nodes).sort();
  const click = (label: string) => all().find(el => el.text === label || el.attrs['aria-label'] === label)!.events.get('click')!({ preventDefault() {} });
  const layoutButtons = () => contentEl.all().filter(el => el.attrs['aria-label']?.startsWith('Layout: '));
  const layout = (name: string) => click(`Layout: ${name}`);
  const search = (query: string) => {
    const input = sidebar.all().find(el => el.events.has('keydown'))!;
    input.value = query; input.events.get('keydown')!({ key: 'Enter' });
  };
  const addTab = () => {
    const tab = { ...renderer, nodes: [] as typeof renderer.nodes, links: [] as Link[], setData(data: NativeData) { this.nodes = Object.keys(data.nodes).map(id => ({ id, x: 0, y: 0, fx: null, fy: null, color: null })); } };
    const tabEl = new Element(); tabEl.win = win;
    leaves.push({ view: { renderer: tab, contentEl: tabEl, getViewType: () => 'graph', update() { tab.setData(core()); } } });
    return tabEl;
  };
  return { controller, renderer, renderSources, original, contentEl, win, sidebar, all, owner, forwarded, engineClicks, notices, ids, click, layout, layoutButtons, search, errors, dashTexture, addTab, graphOptions, optionWrites, suggests, sideCalls, leaves, tick, modals, menus, canvases, delayCanvas: (ready: Promise<void>) => { canvasReady = ready; } };
}

test('layers the core data and restores the renderer on destroy', async () => {
  const t = await setup();
  t.controller.attach();
  assert.ok(t.ids().includes('#cs')); assert.ok(!t.ids().includes('#DL'));
  t.controller.destroy();
  assert.equal(t.renderer.setData, t.original.setData);
  assert.equal(t.renderer.onNodeClick, t.original.onNodeClick);
  assert.ok(t.contentEl.children.every(c => c.removed));
});

test('hierarchy links always show arrows, related links are dashed, other links keep the user setting', async () => {
  const t = await setup({ expanded: ['cs', 'ml'] });
  t.renderer.fShowArrow = false;
  t.controller.attach();
  t.renderer.setData({ ...core(), nodes: { ...core().nodes, 'D.md': { type: '', links: { '#overfitting': true } }, '#overfitting': { type: 'tag', links: {} } } });
  const find = (source: string, target: string) => t.renderer.links.find(l => l.source.id === source && l.target.id === target)!;
  for (const link of t.renderer.links) link.render();
  assert.equal(find('#ml', '#DL').arrows, true);
  assert.equal(find('#DL', '#overfitting').arrows, false);
  assert.equal(find('#DL', '#overfitting').line.texture, t.dashTexture);
  assert.equal(find('A.md', 'B.md').arrows, false);
  t.renderer.fShowArrow = true; find('A.md', 'B.md').render();
  assert.equal(find('A.md', 'B.md').arrows, true);
  // Zoomed out far enough that the core graph fades arrows to almost nothing, hierarchy links skip drawing them.
  t.renderer.fShowArrow = false; t.renderer.scale = 0.33; find('#ml', '#DL').render();
  assert.equal(find('#ml', '#DL').arrows, false);
});

// A click on a graph node, as the core graph reports it. Named apart from the harness's click(), which presses DOM buttons.
const nodeClick = (t: { renderer: { onNodeClick: unknown } }, id: string) => (t.renderer.onNodeClick as (...args: unknown[]) => void)({}, id, 'tag');
// A double click as the browser reports it: a first press, the core graph's node click, a second click, then dblclick on
// the tab, whatever node the second click lands on.
const nodeDouble = (t: { renderer: { onNodeClick: unknown }; contentEl: Element }, id: string) => {
  t.contentEl.events.get('mousedown')!({ detail: 1 }); nodeClick(t, id);
  t.contentEl.events.get('mousedown')!({ detail: 2 }); t.contentEl.events.get('dblclick')!({});
};

test('a single click on a tag node waits for a possible second click, then centers it', async () => {
  const t = await setup(); t.controller.attach();
  // The first fit runs for two seconds; let it finish so it doesn't set the zoom.
  t.tick(2500); t.renderer.sizes = { '#cs': 8 }; t.renderer.scale = t.renderer.targetScale = 0.2;
  nodeClick(t, '#cs'); t.tick(200);
  assert.equal(t.renderer.scale, 0.2);
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'cs'), 'the selection shows at once');
  t.tick(100); t.tick(400);
  assert.equal(t.renderer.scale, 2);
});

test('a tag clicked in a graph tab without a 2D session still brings the sidebar forward', async () => {
  const t = await setup(); t.controller.attach();
  const calls = t.sideCalls.length;
  (t.controller.clickTag as (...args: unknown[]) => void)('cs', false, {});
  assert.ok(t.sideCalls.length > calls);
});

test('scrolling before a single click starts its move cancels the move', async () => {
  const t = await setup(); t.controller.attach();
  t.tick(2500); t.renderer.sizes = { '#cs': 8 }; t.renderer.scale = t.renderer.targetScale = 0.2;
  nodeClick(t, '#cs'); t.tick(100);
  t.contentEl.events.get('wheel')!({});
  t.tick(300); t.tick(400);
  assert.equal(t.renderer.scale, 0.2);
});

test('detaching a graph removes its double-click listeners', async () => {
  const t = await setup(); t.controller.attach();
  assert.ok(t.contentEl.events.has('dblclick') && t.contentEl.events.has('mousedown'));
  t.controller.destroy();
  assert.ok(!t.contentEl.events.has('dblclick')); assert.ok(!t.contentEl.events.has('mousedown'));
});

test('a double click moves at once and the single-click move never runs', async () => {
  const t = await setup(); t.controller.attach();
  t.tick(2500); t.renderer.sizes = { '#cs': 8 }; t.renderer.scale = t.renderer.targetScale = 0.2;
  nodeDouble(t, '#cs'); t.tick(16);
  assert.ok(t.renderer.scale > 0.2); assert.ok(t.owner.settings.expanded.includes('cs'));
});

test('a click selects a dictionary tag without expanding it', async () => {
  const t = await setup(); t.controller.attach();
  nodeClick(t, '#cs'); t.tick(400);
  assert.ok(!t.ids().includes('#ml')); assert.deepEqual([...t.owner.settings.expanded], []); assert.equal(t.owner.saves, 0);
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'cs'));
});

test('a double click expands or collapses the tag like the panel button and keeps what is expanded below it', async () => {
  const t = await setup({ expanded: ['ml'] }); t.controller.attach();
  nodeDouble(t, '#cs');
  assert.ok(t.ids().includes('#DL')); assert.deepEqual([...t.owner.settings.expanded].sort(), ['cs', 'ml']); assert.equal(t.owner.saves, 1);
  t.tick(400); nodeDouble(t, '#cs');
  assert.ok(!t.ids().includes('#ml')); assert.deepEqual([...t.owner.settings.expanded], ['ml']); assert.equal(t.owner.saves, 2);
  t.tick(400); nodeDouble(t, '#cs');
  assert.ok(t.ids().includes('#DL'), 'ml comes back expanded');
});

test('a double click whose second click misses the moved node still expands the tag', async () => {
  const t = await setup(); t.controller.attach();
  t.contentEl.events.get('mousedown')!({ detail: 1 }); nodeClick(t, '#cs');
  // The camera moved, so the second click lands on empty canvas: no node click, only the browser's dblclick.
  t.contentEl.events.get('mousedown')!({ detail: 2 }); t.contentEl.events.get('dblclick')!({});
  assert.ok(t.owner.settings.expanded.includes('cs'));
});

test('a double click keeps moving the tag to the middle after the second press stopped the first move', async () => {
  const t = await setup(); t.controller.attach(); t.tick(2500);
  t.renderer.sizes = { '#cs': 8 }; t.renderer.scale = t.renderer.targetScale = 0.2;
  t.contentEl.events.get('mousedown')!({ detail: 1 }); nodeClick(t, '#cs'); t.tick(16);
  // The second press stops the camera move, as any press does.
  t.contentEl.events.get('pointerdown')!({});
  t.contentEl.events.get('mousedown')!({ detail: 2 }); t.contentEl.events.get('dblclick')!({});
  t.tick(400);
  assert.ok(t.owner.settings.expanded.includes('cs')); assert.equal(t.renderer.scale, 2);
});

test("a double click whose second press lands on another node expands the first tag and keeps it selected", async () => {
  const t = await setup(); t.controller.attach();
  t.contentEl.events.get('mousedown')!({ detail: 1 }); nodeClick(t, '#cs');
  // The camera moved, so the second press hits #sec instead.
  t.contentEl.events.get('mousedown')!({ detail: 2 }); nodeClick(t, '#sec'); t.contentEl.events.get('dblclick')!({});
  assert.ok(t.owner.settings.expanded.includes('cs')); assert.ok(!t.owner.settings.expanded.includes('sec'));
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'cs'));
});

test('a double click on empty canvas expands nothing, even right after a tag click', async () => {
  const t = await setup(); t.controller.attach();
  t.contentEl.events.get('mousedown')!({ detail: 1 }); nodeClick(t, '#cs');
  t.tick(600);
  t.contentEl.events.get('mousedown')!({ detail: 1 }); t.contentEl.events.get('mousedown')!({ detail: 2 }); t.contentEl.events.get('dblclick')!({});
  assert.ok(!t.owner.settings.expanded.includes('cs'));
});

test('quick clicks on two different tags are two selections', async () => {
  const t = await setup({ expanded: ['cs'] }); t.controller.attach();
  nodeClick(t, '#cs'); nodeClick(t, '#ml');
  assert.deepEqual([...t.owner.settings.expanded], ['cs']);
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'ml'));
});

test('other nodes keep the core click behavior', async () => {
  const t = await setup();
  t.controller.attach();
  const event = {};
  (t.renderer.onNodeClick as (...args: unknown[]) => void)(event, '#to-read', 'tag');
  (t.renderer.onNodeClick as (...args: unknown[]) => void)(event, 'A.md', '');
  assert.deepEqual(t.engineClicks, [[event, '#to-read', 'tag'], [event, 'A.md', '']]);
});

test('tree layout keeps the user zoom across native updates and refits only when the layout changes', async () => {
  const t = await setup({ layout: 'tree', expanded: ['cs'] });
  t.controller.attach();
  const fitted = t.renderer.scale;
  t.renderer.targetScale = t.renderer.scale = 5;
  t.renderer.setData(core());
  assert.equal(t.renderer.scale, 5, 'a native graph update must not reset the zoom');
  t.controller.refresh();
  assert.equal(t.renderer.scale, 5, 'a metadata refresh must not reset the zoom');
  await t.controller.switchMode(t.leaves[0], 'tree-horizontal');
  assert.equal(t.renderer.scale, fitted, 'switching layout refits the new positions');
  const shown = t.layoutButtons().filter(el => el.classes.has('is-active'));
  assert.deepEqual(shown.map(el => el.attrs['aria-label']), ['Layout: Horizontal tree'], 'the toolbar shows a layout changed in settings');
  assert.equal(shown[0]!.attrs['aria-pressed'], 'true');
});

test('unchanged static graph shapes reuse layout positions across metadata refreshes', async () => {
  const t = await setup({ layout: 'tree' }); t.controller.attach();
  const calls = layoutOutside.length;
  t.controller.refresh(); t.controller.refresh();
  assert.equal(layoutOutside.length, calls);
  t.controller.expandAll(); assert.equal(layoutOutside.length, calls + 1);
});

test('native drawing is deferred while embedded modes are active and flushed on return', async () => {
  const t = await setup(); t.controller.attach();
  await t.controller.switchMode(t.leaves[0], 'explorer');
  const draws = t.forwarded.length;
  t.controller.refresh(); t.controller.refresh();
  assert.equal(t.forwarded.length, draws);
  await t.controller.switchMode(t.leaves[0], 'force');
  assert.equal(t.forwarded.length, draws + 1);
});

test('notes and related toggles start from settings and persist', async () => {
  const t = await setup({ showNotes: false });
  t.controller.attach();
  assert.ok(Object.values(t.forwarded.at(-1)!.nodes).every(n => n.type === 'tag'));
  t.click('Notes: hidden');
  assert.ok(t.ids().includes('A.md')); assert.equal(t.owner.settings.showNotes, true);
  t.click('Related: shown');
  assert.equal(t.owner.settings.showRelated, false); assert.equal(t.owner.saves, 2);
});

test('refresh prunes expanded tags that left the dictionary', async () => {
  const t = await setup({ expanded: ['gone', 'cs'] });
  t.controller.attach();
  t.controller.refresh();
  assert.deepEqual([...t.owner.settings.expanded], ['cs']); assert.ok(t.owner.saves >= 1);
});

test('searching a tag expands it and its ancestors', async () => {
  const t = await setup();
  t.controller.attach();
  t.suggests[0]!.onChoose('dl');
  assert.deepEqual([...t.owner.settings.expanded].sort(), ['cs', 'dl', 'ml']);
  assert.ok(t.ids().includes('#DL'));
});

test('searching a tag outside the current graph opens the panel with a notice', async () => {
  const t = await setup();
  t.controller.attach();
  const before = t.ids();
  t.suggests[0]!.onChoose('overfitting');
  assert.deepEqual(t.notices, ['Not in the current graph.']);
  assert.deepEqual(t.ids(), before); assert.equal(t.owner.saves, 0);
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'overfitting'));
});

test('a linked graph redraws on every update and refresh, note edits included', async () => {
  const t = await setup();
  t.controller.attach();
  const view = linkedGraph();
  t.controller.link(view);
  t.click('Expand all'); t.controller.refresh(false);
  assert.deepEqual(view.calls.filter(call => call.startsWith('draw:')), ['draw:expand-all', 'draw:refresh']);
});

test('a linked graph repaints when the selection changes', async () => {
  const t = await setup();
  t.controller.attach();
  const view = linkedGraph();
  t.controller.link(view);
  nodeClick(t, '#cs');
  assert.ok(view.calls.includes('paint'));
});

test('reveal reaches a tag only a linked graph has, and brings it into view', async () => {
  const t = await setup();
  t.controller.attach();
  const view = linkedGraph(tag => tag === 'overfitting');
  t.controller.link(view);
  t.suggests[0]!.onChoose('overfitting');
  assert.deepEqual(t.notices, []);
  assert.deepEqual([...t.owner.settings.expanded].sort(), ['cs', 'ml', 'overfitting']);
  assert.ok(view.calls.includes('focus:overfitting'));
});

test('reveal still says "Not in the current graph." when no graph has the tag, linked ones included', async () => {
  const t = await setup();
  t.controller.attach();
  t.controller.link(linkedGraph());
  t.suggests[0]!.onChoose('overfitting');
  assert.deepEqual(t.notices, ['Not in the current graph.']);
});

test('clickTag selects and toggles a tag without a core graph', async () => {
  const t = await setup();
  t.controller.clickTag('cs', false);
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'cs'));
  assert.deepEqual([...t.owner.settings.expanded], []);
  t.controller.clickTag('cs', true);
  assert.deepEqual([...t.owner.settings.expanded], ['cs']);
});

test('Expand all and Collapse all wait for a dictionary, so a 3D toolbar shown before one loads keeps the saved expansion', async () => {
  const t = await setup({ expanded: ['cs'] });
  t.owner.model = undefined;
  t.controller.expandAll(); t.controller.collapseAll();
  assert.deepEqual([...t.owner.settings.expanded], ['cs']); assert.equal(t.owner.saves, 0);
});

test('a linked graph that throws while drawing is logged and leaves the sidebar and the other graphs drawn', async () => {
  const t = await setup();
  t.controller.attach();
  t.controller.clickTag('cs', false);
  const broken = { ...linkedGraph(), draw() { throw new Error('boom'); } }, view = linkedGraph();
  t.controller.link(broken); t.controller.link(view);
  t.click('Expand all');
  assert.ok(view.calls.includes('draw:expand-all'));
  assert.ok(t.all().some(el => el.attrs['aria-label'] === 'Collapse in graph'), 'the sidebar shows cs expanded');
  assert.equal(String((t.errors[0]?.[1] as Error | undefined)?.message), 'boom');
});

test('an unlinked graph gets nothing', async () => {
  const t = await setup();
  t.controller.attach();
  const view = linkedGraph();
  t.controller.link(view); t.controller.unlink(view);
  t.click('Expand all'); nodeClick(t, '#cs');
  assert.deepEqual(view.calls, []);
});

test('rendering before any core data does nothing', async () => {
  const t = await setup({}, false);
  t.controller.attach();
  assert.equal(t.forwarded.length, 0);
  t.renderer.setData(core());
  assert.ok(t.ids().includes('#cs'));
});
test('a graph tab restored in the background attaches once Obsidian loads it', async () => {
  const t = await setup();
  const leaf = t.leaves[0] as { view: object; isDeferred?: boolean }, loaded = leaf.view;
  // Obsidian restores a background tab as a placeholder: it reports the graph type but has no renderer yet.
  leaf.view = { contentEl: new Element() }; leaf.isDeferred = true;
  t.controller.attach();
  assert.deepEqual(t.notices, []);
  leaf.view = loaded; leaf.isDeferred = false;
  t.controller.attach();
  assert.ok(t.ids().includes('#cs'));
});

test('without tag nodes from the core graph the status explains how to show the hierarchy', async () => {
  const t = await setup();
  t.controller.attach();
  t.renderer.setData({ numLinks: 0, nodes: { 'A.md': { type: '', links: {} } } });
  const status = t.contentEl.all().find(el => el.attrs.role === 'status')! as unknown as { textContent: string };
  assert.equal(status.textContent, 'Turn on Tags in the graph filters to show the dictionary hierarchy.');
});

test('search reveals a tag whose expanded ancestor sits under a collapsed one', async () => {
  const t = await setup({ expanded: ['ml'] });
  t.controller.attach();
  t.suggests[0]!.onChoose('dl');
  assert.deepEqual([...t.owner.settings.expanded].sort(), ['cs', 'dl', 'ml']);
  assert.ok(t.ids().includes('#DL'));
});

test('the panel button reads the live expansion after Expand all', async () => {
  const t = await setup();
  t.controller.attach();
  nodeDouble(t, '#cs');
  t.click('Collapse in graph');
  t.click('Expand all');
  assert.ok(t.all().some(el => el.attrs['aria-label'] === 'Collapse in graph'), 'the label follows Expand all');
  t.click('Collapse in graph');
  assert.equal(t.owner.settings.expanded.length, model.entries.size - 1, 'only cs collapses');
});

test('notes toggles stay in sync across graph tabs', async () => {
  const t = await setup();
  const second = t.addTab();
  t.controller.attach();
  t.click('Notes: shown');
  const other = second.all().find(el => el.attrs.icon === 'file-text')!;
  assert.equal(other.attrs['aria-pressed'], 'false'); assert.equal(other.attrs['aria-label'], 'Notes: hidden');
  other.events.get('click')!();
  assert.equal(t.owner.settings.showNotes, true, 'one click in the other tab turns notes back on');
});

test('a fresh install turns on the core Tags filter once', async () => {
  const t = await setup({}, true, true, false);
  t.controller.attach();
  assert.equal(t.graphOptions.showTags, true);
  assert.equal(t.owner.firstRun, false); assert.equal(t.owner.saves, 1);
  t.graphOptions.showTags = false; t.controller.refresh();
  assert.equal(t.graphOptions.showTags, false, 'later choices are left alone');
});

test('an existing install never touches the core Tags filter', async () => {
  const t = await setup({}, true, false, false);
  t.controller.attach();
  assert.equal(t.graphOptions.showTags, false); assert.equal(t.optionWrites.length, 0);
});

test('choosing a suggestion reveals the tag', async () => {
  const t = await setup();
  t.controller.attach();
  t.suggests[0]!.onChoose('dl');
  assert.deepEqual([...t.owner.settings.expanded].sort(), ['cs', 'dl', 'ml']);
  assert.ok(t.ids().includes('#DL'));
});

test('revealing a tag zooms in further for a smaller node but never zooms out', async () => {
  const t = await setup(); t.controller.attach();
  t.renderer.sizes = { '#DL': 8, '#ml': 10 };
  t.renderer.scale = t.renderer.targetScale = 0.2;
  t.suggests[0]!.onChoose('dl'); t.tick(400);
  assert.equal(t.renderer.scale, 2);
  t.renderer.scale = t.renderer.targetScale = 0.2;
  t.suggests[0]!.onChoose('ml'); t.tick(400);
  assert.equal(t.renderer.scale, 1.6);
  t.renderer.scale = t.renderer.targetScale = 3;
  t.suggests[0]!.onChoose('ml'); t.tick(400);
  assert.equal(t.renderer.scale, 3);
});

test('the reveal glides from the zoom on screen, not an older target left by a pinch', async () => {
  const t = await setup(); t.controller.attach();
  t.renderer.sizes = { '#DL': 8 };
  // A pinch leaves targetScale behind; the zoom on screen is 3.
  t.renderer.scale = 3; t.renderer.targetScale = 0.5;
  t.suggests[0]!.onChoose('dl');
  const scales: number[] = [];
  for (let i = 0; i < 30; i++) { t.tick(16); scales.push(t.renderer.scale); }
  assert.ok(scales.every(scale => scale >= 3), String(scales));
});

test('the reveal eases in over several frames instead of jumping', async () => {
  const t = await setup(); t.controller.attach(); t.tick(2500);
  t.renderer.sizes = { '#DL': 8 }; t.renderer.scale = t.renderer.targetScale = 0.5;
  t.suggests[0]!.onChoose('dl');
  const scales: number[] = [];
  for (let i = 0; i < 30; i++) { t.tick(16); scales.push(t.renderer.scale); }
  assert.ok(scales[0]! > 0.5 && scales[0]! < 1.2, String(scales));
  assert.ok(scales.every((scale, i) => i === 0 || scale >= scales[i - 1]!), String(scales));
  assert.equal(scales.at(-1), 2);
});

test('the reveal zoom follows a node that shrinks once it is expanded', async () => {
  const t = await setup(); t.controller.attach();
  t.renderer.sizes = { '#cs': 16 };
  t.renderer.scale = t.renderer.targetScale = 0.2;
  t.suggests[0]!.onChoose('cs'); t.tick(400);
  assert.equal(t.renderer.scale, 1);
  t.renderer.sizes = { '#cs': 8 }; t.tick(16);
  assert.equal(t.renderer.scale, 2);
});

test('the suggestion source is the model', async () => {
  const t = await setup();
  t.controller.attach();
  assert.deepEqual(t.suggests[0]!.source('d'), model.suggest('d'));
});

test('Enter with no matches shows a notice', async () => {
  const t = await setup();
  t.controller.attach();
  t.search('zzz');
  assert.deepEqual(t.notices, ['No matching dictionary tag.']);
});

test('toolbar uses the agreed icons and tooltips', async () => {
  const t = await setup();
  t.controller.attach();
  const icons = (cls: string) => t.contentEl.all().find(el => el.classes.has(cls))!.all().filter(el => el.attrs.icon);
  // The view actions sit in their own row at the bottom; the rest stays in the toolbar column.
  assert.deepEqual(icons('tag-ontology-actions').map(el => el.attrs.icon), ['chevrons-down-up', 'chevrons-up-down', 'scan', 'home']);
  assert.deepEqual(icons('tag-ontology-actions').map(el => el.attrs.tooltip), ['Collapse all', 'Expand all', 'Fit', 'Change starting tag']);
  assert.deepEqual(icons('tag-ontology-tools').map(el => el.attrs.icon), ['file-text', 'link', 'book-open-check', 'share-2', 'brain-circuit', 'network', 'list-tree', 'box', 'waypoints']);
  assert.deepEqual(icons('tag-ontology-tools').map(el => el.attrs.tooltip), ['Notes: shown', 'Related: shown', 'Dictionary check', 'Layout: Force', 'Layout: Mind map', 'Layout: Vertical tree', 'Layout: Horizontal tree', 'Layout: 3D', 'Layout: Ontology explorer']);
});

test('the 3D mode reuses the graph tab and unloads when disabled', async () => {
  const t = await setup(); t.controller.attach();
  const button = t.layoutButtons().find(el => el.attrs['aria-label'] === 'Layout: 3D')!;
  t.click('Layout: 3D'); await settle();
  assert.deepEqual(t.owner.opened, []);
  assert.equal(t.canvases.length, 1); assert.equal(t.canvases[0].visible, true);
  t.owner.settings.enable3d = false; t.controller.refresh();
  assert.equal(button.hidden, true); assert.equal(t.canvases[0].unloaded, true);
  assert.equal(t.controller.graphMode(t.leaves[0]), 'force');
  t.owner.settings.enable3d = true; t.controller.refresh();
  assert.equal(button.hidden, false);
});

test('turning a tree mode off hides its button and moves a tab in it back to force', async () => {
  const t = await setup(); t.controller.attach();
  const button = t.layoutButtons().find(el => el.attrs['aria-label'] === 'Layout: Vertical tree')!;
  t.click('Layout: Vertical tree'); await settle();
  assert.equal(t.controller.graphMode(t.leaves[0]), 'tree');
  // Another tab picked the mind map last, so the shared layout is mind map; this tab still goes to force.
  t.owner.settings.enableTree = false; t.owner.settings.layout = 'mindmap'; t.controller.refresh();
  assert.equal(button.hidden, true); assert.equal(t.controller.graphMode(t.leaves[0]), 'force');
  t.click('Layout: Vertical tree'); await settle();
  assert.equal(t.controller.graphMode(t.leaves[0]), 'force');
  t.owner.settings.enableTree = true; t.controller.refresh();
  assert.equal(button.hidden, false);
});

test('all layout buttons stay visible in order and switch directly with the active layout marked', async () => {
  const t = await setup();
  t.controller.attach();
  const shown = () => t.layoutButtons().filter(el => !el.hidden).map(el => el.attrs['aria-label']);
  const order = ['Layout: Force', 'Layout: Mind map', 'Layout: Vertical tree', 'Layout: Horizontal tree', 'Layout: 3D', 'Layout: Ontology explorer'];
  const active = () => t.layoutButtons().filter(el => el.classes.has('is-active')).map(el => el.attrs['aria-label']);
  assert.deepEqual(shown(), order);
  const sent = t.forwarded.length;
  t.click('Layout: Force');
  assert.equal(t.forwarded.length, sent);
  t.layout('Vertical tree');
  assert.equal(t.owner.settings.layout, 'tree');
  assert.deepEqual(active(), ['Layout: Vertical tree']);
  assert.deepEqual(shown(), order);
  t.layout('Horizontal tree');
  assert.equal(t.owner.settings.layout, 'tree-horizontal');
  assert.deepEqual(shown(), order);
  assert.deepEqual(active(), ['Layout: Horizontal tree']);
});

test('the explorer follows 3D without a separator and keeps its own enabled setting', async () => {
  const t = await setup();
  t.controller.attach();
  const tools = t.contentEl.all().find(el => el.classes.has('tag-ontology-tools'))!;
  const [three, explorer] = tools.all().filter(el => el.attrs['aria-label'] === 'Layout: 3D' || el.attrs['aria-label'] === 'Layout: Ontology explorer');
  assert.equal(three.attrs['aria-label'], 'Layout: 3D');
  assert.equal(explorer.attrs['aria-label'], 'Layout: Ontology explorer');
  assert.equal(explorer.hidden, false);
  t.click('Layout: Ontology explorer'); await settle();
  assert.deepEqual(t.owner.opened, []);
  assert.equal(t.canvases.length, 1);
  t.owner.settings.enableExplorer = false; t.controller.refresh();
  assert.equal(explorer.hidden, true);
  assert.equal(three.hidden, false);
  t.owner.settings.enableExplorer = true; t.controller.refresh();
  assert.equal(explorer.hidden, false);
});

test('tree hides notes without changing the saved setting', async () => {
  const t = await setup({ layout: 'tree', showNotes: true });
  t.controller.attach();
  assert.ok(Object.values(t.forwarded.at(-1)!.nodes).every(n => n.type === 'tag'));
  assert.equal(t.owner.settings.showNotes, true);
  await t.controller.switchMode(t.leaves[0], 'force');
  assert.ok(t.ids().includes('A.md'), 'Force shows notes again');
});

test('embedded modes reuse their canvases and preserve the underlying map and zoom', async () => {
  const t = await setup({ layout: 'mindmap' }); t.controller.attach();
  const leaf = t.leaves[0], map = mindmaps.at(-1)!;
  map.chooseRoot('cs'); map.toggle('cs');
  t.renderer.scale = t.renderer.targetScale = 3;
  await t.controller.switchMode(leaf, 'explorer');
  const explorer = t.canvases[0]; explorer.state.x = 456;
  assert.equal(map.el.hidden, true, 'hides mind map container while embedded explorer is active');
  await t.controller.switchMode(leaf, '3d');
  const three = t.canvases[1]; three.state.zoom = 4;
  assert.equal(explorer.visible, false); assert.equal(three.visible, true);
  assert.equal(map.el.hidden, true, 'keeps mind map container hidden while 3D is active');
  await t.controller.switchMode(leaf, 'explorer');
  assert.equal(t.canvases.length, 2); assert.equal(explorer.opened, 1);
  assert.equal(explorer.state.x, 456); assert.equal(three.visible, false);
  await t.controller.switchMode(leaf, 'mindmap');
  assert.equal(map.el.hidden, false, 'restores mind map container on return');
  assert.equal(t.renderer.scale, 3); assert.equal(map.data!.root, 'cs');
  assert.ok(map.data!.nodes.some(node => node.tag === 'ml'));
  assert.equal(explorer.visible, false); assert.equal(t.contentEl.classes.has('has-embedded-graph'), false);
  await t.controller.switchMode(leaf, '3d');
  assert.equal(map.el.hidden, true);
  await t.controller.switchMode(leaf, 'force');
  assert.equal(map.el.hidden, true, 'keeps mind map hidden when switching from 3D directly to Force');
  t.controller.destroy();
  assert.ok(t.canvases.every(canvas => canvas.unloaded && canvas.root.removed));
});

test('a late mode load cannot replace the latest mode or resurrect a closed tab', async () => {
  const t = await setup(); t.controller.attach();
  let finish!: () => void;
  t.delayCanvas(new Promise<void>(resolve => { finish = resolve; }));
  const pending = t.controller.switchMode(t.leaves[0], '3d');
  await t.controller.switchMode(t.leaves[0], 'force');
  finish(); await pending;
  assert.equal(t.controller.graphMode(t.leaves[0]), 'force');
  assert.equal(t.canvases[0].visible, false);
  assert.ok(t.renderer.worker.messages.some(message => (message as { run?: boolean }).run === true));
  let close!: () => void;
  t.delayCanvas(new Promise<void>(resolve => { close = resolve; }));
  const closing = t.controller.switchMode(t.leaves[0], 'explorer');
  t.controller.destroy(); close(); await closing;
  assert.ok(t.canvases.every(canvas => canvas.unloaded));
  assert.equal(t.contentEl.classes.has('has-embedded-graph'), false);
});

test('a failed canvas load returns to the native graph and can be retried', async () => {
  const t = await setup(); t.controller.attach();
  t.delayCanvas(Promise.reject(new Error('load failed')));
  await t.controller.switchMode(t.leaves[0], '3d');
  assert.equal(t.controller.graphMode(t.leaves[0]), 'force');
  assert.equal(t.canvases[0].unloaded, true);
  assert.match(t.notices[0], /load failed/);
  t.delayCanvas(Promise.resolve());
  await t.controller.switchMode(t.leaves[0], '3d');
  assert.equal(t.canvases.length, 2); assert.equal(t.canvases[1].visible, true);
});

test('mode context menus offer an explicit new tab without changing the current mode', async () => {
  const t = await setup(); t.controller.attach();
  const button = t.layoutButtons().find(el => el.attrs['aria-label'] === 'Layout: Ontology explorer')!;
  button.events.get('contextmenu')!({ preventDefault() {} });
  assert.equal(t.menus.at(-1)!.items[0].title, 'Open in new tab');
  t.menus.at(-1)!.items[0].action();
  assert.deepEqual(t.owner.opened, ['explorer']);
  assert.equal(t.controller.graphMode(t.leaves[0]), 'force');
});

test('tree pins every node and hands the tags outside the hierarchy to the layout for its corner', async () => {
  const t = await setup({ layout: 'tree' });
  t.controller.attach();
  assert.ok(t.renderer.nodes.every(n => n.fx === n.x && n.fy === n.y));
  assert.deepEqual([...layoutOutside.at(-1)!].sort(), ['#loose', '#to-read']);
});

test('in a tree, a node released after a drag springs back to its place, even outside the graph pane', async () => {
  const t = await setup({ layout: 'tree' });
  t.controller.attach();
  const node = t.renderer.nodes.find(n => n.id === '#cs')!, home = [node.x, node.y];
  // The drag starts with a press on the graph. The core graph unpins the node under the pointer on release, after its
  // simulation ran for the drag; it listens on the window, so the release can be anywhere, such as over the sidebar.
  t.contentEl.events.get('pointerdown')!({ type: 'pointerdown' });
  node.x += 300; node.y += 100; node.fx = null; node.fy = null;
  t.win.events.get('pointerup')?.();
  t.tick(100);
  assert.ok(node.fx === node.x && Math.abs(node.x - home[0]) < 300, 'pinned on its way back');
  t.tick(1000);
  assert.deepEqual([node.x, node.y, node.fx, node.fy], [home[0], home[1], home[0], home[1]]);
  // Force leaves the core behavior alone.
  t.layout('Force');
  t.contentEl.events.get('pointerdown')!({ type: 'pointerdown' }); node.fx = null; t.win.events.get('pointerup')?.();
  assert.equal(node.fx, null);
});

test('a tree node springs back after its tab moved to another window', async () => {
  const t = await setup({ layout: 'tree' });
  t.controller.attach();
  // Obsidian keeps the leaf and the view when a tab moves to a popout window, so nothing attaches again.
  const popout = new Element(); t.contentEl.win = popout;
  const node = t.renderer.nodes.find(n => n.id === '#cs')!, home = [node.x, node.y];
  t.contentEl.events.get('pointerdown')!({ type: 'pointerdown' });
  node.x += 300; node.fx = null; node.fy = null;
  popout.events.get('pointerup')?.();
  t.tick(1000);
  assert.deepEqual([node.x, node.y, node.fx, node.fy], [home[0], home[1], home[0], home[1]]);
});

test('force reheats the simulation only when it takes over the layout, not on every update', async () => {
  const t = await setup();
  t.controller.attach();
  const reheats = () => t.renderer.worker.messages.filter(m => 'alpha' in (m as object)).length;
  assert.equal(reheats(), 1, 'the first render starts the simulation');
  // The core graph re-sends its data on every file open and metadata change, and reheats by itself when nodes or links change.
  t.renderer.setData(core()); t.controller.refresh();
  assert.equal(reheats(), 1, 'a settled graph stays still');
  t.layout('Vertical tree'); t.layout('Force');
  assert.equal(reheats(), 2, 'leaving a tree releases its pinned nodes and reheats');
});

// The core graph keeps a node's object, and with it the node's position, for as long as the node stays in the data.
const keepNodes = (renderer: Awaited<ReturnType<typeof setup>>['renderer']) => {
  const set = renderer.setData;
  renderer.setData = function (data: NativeData) {
    const old = new Map(this.nodes.map(n => [n.id, n]));
    set.call(this, data); this.nodes = this.nodes.map(n => old.get(n.id) ?? n);
  };
};

test('in a tree, a native update that moves nothing asks for no redraw', async () => {
  const t = await setup({ layout: 'tree', expanded: ['cs'] });
  keepNodes(t.renderer);
  t.controller.attach();
  let wakes = 0; t.renderer.changed = () => { wakes++; };
  t.renderer.setData(core());
  assert.equal(wakes, 0);
  nodeDouble(t, '#ml');
  assert.ok(wakes > 0, 'expanding places the new nodes and redraws');
});

test('in a tree, the reheat the core graph sends with new nodes never reaches the simulation', async () => {
  const t = await setup({ layout: 'tree' });
  const set = t.renderer.setData;
  // Like the core graph, the stub hands the worker the nodes and links with a reheat.
  t.renderer.setData = function (data: NativeData) { set.call(this, data); this.worker.postMessage({ nodes: {}, links: [], alpha: 0.3, run: true }); };
  t.controller.attach();
  const messages = t.renderer.worker.messages as Record<string, unknown>[];
  assert.ok(messages.every(m => !('alpha' in m) && !('run' in m)), 'nothing restarts the simulation');
  assert.ok(messages.some(m => 'nodes' in m && 'links' in m), 'the worker still gets the nodes and links');
  t.layout('Force');
  assert.ok(messages.slice(-2).every(m => 'alpha' in m), 'Force keeps the core reheat and adds its own');
});

test('Fit works on a graph too big to spread into one call', async () => {
  const t = await setup();
  t.controller.attach();
  // Spreading about 125,000 numbers into one Math.min call overflows the stack.
  t.renderer.nodes = Array.from({ length: 130000 }, (_, i) => ({ id: String(i), x: i % 1000, y: Math.floor(i / 1000), fx: null, fy: null, color: null }));
  assert.doesNotThrow(() => t.click('Fit'));
  assert.equal(t.renderer.scale, Math.min(1.4, 800 / (999 + 220), 600 / (129 + 220)));
});

// A render that fails can leave the renderer half updated, so the tab goes back to the core graph whatever started it.
for (const [name, trigger] of [
  ['a native update', t => t.renderer.setData(core())],
  ['a toolbar button', t => t.click('Expand all')],
  ['a double click on a tag', t => nodeDouble(t, '#cs')],
  ['a refresh', t => t.controller.refresh()],
] as [string, (t: Awaited<ReturnType<typeof setup>>) => void][]) {
  test(`${name} that fails to render gives the tab back to the core graph with nothing left pinned`, async () => {
    const t = await setup({ layout: 'tree' });
    keepNodes(t.renderer);
    const coreSetData = t.renderer.setData;
    t.controller.attach();
    t.owner.model = new Ontology({ ...raw, cs: { description: '', broader: ['sec'] } }, []);
    layoutFails = 1;
    try { assert.doesNotThrow(() => trigger(t)); } finally { layoutFails = 0; }
    assert.equal(t.renderer.setData, coreSetData);
    assert.ok(t.ids().includes('#DL'), 'the core data goes to the renderer as it is');
    assert.ok(t.renderer.nodes.every(n => n.fx === null && n.fy === null), 'no node stays where the tree pinned it');
    assert.deepEqual(t.notices, ['Detached the tag ontology from the graph: Error: layout failed']);
    t.controller.attach();
    assert.equal(t.renderer.setData, coreSetData, 'the tab stays with the core graph');
  });
}

test('a render that fails in one graph tab detaches only that tab, and the others keep drawing', async () => {
  const t = await setup({ layout: 'tree' });
  const tab = t.addTab(), other = (t.leaves[1] as { view: { renderer: { nodes: { id: string }[] } } }).view.renderer;
  t.controller.attach();
  t.owner.settings.expanded = ['cs'];
  layoutFails = 1;
  try { assert.doesNotThrow(() => t.controller.refresh()); } finally { layoutFails = 0; }
  assert.ok(!t.contentEl.classes.has('tag-ontology-native'));
  assert.ok(tab.classes.has('tag-ontology-native'));
  assert.ok(other.nodes.some(n => n.id === '#ml'), 'the other tab draws the expanded tag');
  assert.equal(t.notices.length, 1);
});

test('the notes button is disabled in tree', async () => {
  const t = await setup({ layout: 'tree', showNotes: true });
  t.controller.attach();
  const notes = t.contentEl.all().find(el => el.attrs.icon === 'file-text')!;
  assert.equal(notes.attrs['aria-disabled'], 'true');
  assert.equal(notes.attrs.tooltip, 'Notes are hidden in tree layouts');
  notes.events.get('click')!();
  assert.equal(t.owner.settings.showNotes, true); assert.equal(t.owner.saves, 0);
});

test('Enter on a matching query reveals the first suggestion when the popover is closed', async () => {
  const t = await setup();
  t.controller.attach();
  t.search('dl');
  assert.deepEqual([...t.owner.settings.expanded].sort(), ['cs', 'dl', 'ml']);
  assert.deepEqual(t.notices, []);
});

test('Enter while an IME composition is active does not select a tag', async () => {
  const t = await setup();
  t.controller.attach();
  const input = t.sidebar.all().find(el => el.events.has('keydown'))!;
  input.value = 'dl'; input.events.get('keydown')!({ key: 'Enter', isComposing: true });
  assert.deepEqual([...t.owner.settings.expanded], []);
  assert.equal(input.value, 'dl');
});

test('revealing a tag that left the dictionary shows a notice instead of throwing', async () => {
  const t = await setup();
  t.controller.attach();
  t.click('Dictionary check');
  t.owner.model = new Ontology({ cs: { description: '', broader: [] } }, []);
  t.controller.refresh();
  assert.doesNotThrow(() => t.suggests[0]!.onChoose('dl'));
  assert.deepEqual(t.notices, ['That tag is no longer in the dictionary.']);
  assert.ok(!t.sidebar.all().some(el => el.text === '#overfitting'), 'the dictionary check is redrawn from the reloaded dictionary');
});

test('the dictionary check shows similar names, alias spellings and broader tags next to narrower ones', async () => {
  const t = await setup();
  t.controller.attach();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['mls'] }]);
  t.owner.usage = {
    scanned: 3,
    unregistered: [{ tag: 'mls', notes: ['A.md'], similar: ['ml'] }],
    nonCanonical: [{ path: 'B.md', tag: 'ML', canonical: 'ml' }],
    unused: [],
    redundant: [{ path: 'C.md', tag: 'ml', narrower: ['dl'] }],
  };
  t.click('Dictionary check');
  const texts = t.sidebar.all().map(el => el.text);
  for (const text of ['Similar: #ml', 'Written as an alias or in another case (1)', '#ML → #ml · 1 note', 'Broader tag next to a narrower tag (1)', '#ml · 1 note']) {
    assert.ok(texts.includes(text), text);
  }
  const closed = t.sidebar.all().filter(el => el.tag === 'details' && !(el as unknown as { open?: boolean }).open);
  assert.deepEqual(closed.map(el => el.children[0]!.text), [], 'every section of the check starts open');
});

test('the dictionary check draws no extra sections without findings', async () => {
  const t = await setup();
  t.controller.attach();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['mls'] }]);
  t.click('Dictionary check');
  const texts = t.sidebar.all().map(el => el.text);
  assert.ok(texts.some(text => text.startsWith('Not in dictionary')));
  assert.ok(!texts.some(text => text.startsWith('Similar:') || text.startsWith('Written as an alias') || text.startsWith('Broader tag next to')));
});

const tagLinks = (el: Element) => el.all().filter(child => child.classes.has('tag')).map(child => child.text);

test('a sidebar mounted before the first dictionary load does not claim the dictionary is missing', async () => {
  const t = await setup({}, true, false, false, null);
  assert.notEqual(heading(t), 'Tag dictionary not found');
  assert.equal(navButton(t, 'New tag').disabled, false);
});

test('the sidebar lists the root tags, then every tag in order under its first letter, until a tag is chosen', async () => {
  const t = await setup();
  const all = [...model.entries.keys()].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(tagLinks(t.sidebar), [...model.roots, ...all].map(tag => '#' + tag));
  const letters = t.sidebar.all().filter(el => el.classes.has('tag-ontology-all-letter')).map(el => el.text);
  assert.deepEqual(letters, [...new Set(all.map(tag => tag[0].toUpperCase()))]);
});

test('an empty tag name in the dictionary does not break the all-tags list', async () => {
  const t = await setup();
  t.owner.model = new Ontology({ '': { description: '' }, cs: { description: '', broader: [] } }, []);
  assert.doesNotThrow(() => t.controller.refresh());
  assert.deepEqual(tagLinks(t.sidebar).slice(-2), ['#', '#cs']);
});

test('the tag list style setting shows every tag list as chips or one tag per line', async () => {
  // As a list, each tag sits in its own item of a bulleted list, like the note lists.
  const rows = (t: Awaited<ReturnType<typeof setup>>) => t.sidebar.all().filter(el => el.tag === 'li' && el.children[0]?.classes.has('tag')).length;
  const chips = await setup();
  assert.equal(rows(chips), 0);
  const list = await setup({ tagListStyle: 'list' });
  assert.equal(rows(list), tagLinks(list.sidebar).length);
  assert.deepEqual(tagLinks(list.sidebar), tagLinks(chips.sidebar));
});

test('attaching to a graph never creates the sidebar tab on its own', async () => {
  // After a plugin reload Obsidian restores the tab late; creating one here would duplicate it.
  const t = await setup();
  t.controller.attach();
  assert.deepEqual(t.sideCalls, []);
});

test('clicking a tag shows it in the sidebar and brings the sidebar forward', async () => {
  const t = await setup();
  t.controller.attach();
  (t.renderer.onNodeClick as (...args: unknown[]) => void)({}, '#cs', 'tag');
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'cs'));
  assert.deepEqual(t.sideCalls.at(-1), { type: 'tag-ontology-panel', side: 'left', reveal: true });
});

test('related tags in the panel are tag links with #', async () => {
  const t = await setup({ expanded: ['cs'] });
  t.controller.attach();
  (t.renderer.onNodeClick as (...args: unknown[]) => void)({}, '#ml', 'tag');
  assert.deepEqual(tagLinks(t.sidebar), ['#cs', '#dl', '#overfitting']);
});

test('the panel has no Close button and a rule between relations and notes', async () => {
  const t = await setup();
  t.controller.attach();
  (t.renderer.onNodeClick as (...args: unknown[]) => void)({}, '#cs', 'tag');
  assert.ok(!t.all().some(el => el.text === 'Close'));
  const kinds = t.sidebar.all().map(el => el.tag);
  assert.ok(kinds.lastIndexOf('details') > kinds.indexOf('hr') && kinds.indexOf('hr') > kinds.indexOf('summary'));
});

test('the sidebar search expands a tag without an open graph', async () => {
  const t = await setup();
  t.leaves.length = 0;
  t.controller.attach();
  t.search('dl');
  assert.deepEqual([...t.owner.settings.expanded].sort(), ['cs', 'dl', 'ml']);
  assert.deepEqual(t.notices, []);
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'dl'));
});

test('every list in a tag view starts open, notes including descendants too', async () => {
  const t = await setup();
  const relations = () => t.sidebar.all().filter(el => el.tag === 'details');
  const seen: string[] = [];
  for (const tag of ['ml', 'overfitting']) {
    t.suggests[0]!.onChoose(tag);
    for (const list of relations()) {
      assert.equal((list as unknown as { open?: boolean }).open, true, `${tag}: ${list.children[0]!.text}`);
      seen.push(list.children[0]!.text.split(' ')[0]!);
    }
  }
  assert.deepEqual([...new Set(seen)].sort(), ['Children', 'Including', 'Parents', 'Related', 'Tagged']);
});

test('choosing a tag in the sidebar centers it in the open graph', async () => {
  const t = await setup({ layout: 'tree' });
  t.controller.attach();
  t.suggests[0]!.onChoose('dl'); t.tick(400);
  const node = t.renderer.nodes.find(n => n.id === '#DL')!;
  assert.deepEqual(t.renderer.pans.at(-1), [400 - node.x * t.renderer.scale, 300 - node.y * t.renderer.scale]);
});

test('custom colors give every tag node the tag color and turning them off gives the core colors back', async () => {
  const t = await setup({ customColors: true, tagColor: '#12ab3c' });
  t.controller.attach();
  const colors = () => Object.values(t.forwarded.at(-1)!.nodes).filter(n => n.type === 'tag').map(n => n.color as { a: number; rgb: number });
  assert.ok(colors().every(c => c.rgb === 0x12ab3c && c.a === 1));
  t.owner.settings.customColors = false; t.controller.refresh();
  assert.ok(Object.values(t.forwarded.at(-1)!.nodes).every(n => n.color === undefined));
});

const TAG = 0x8b6cef;
const rgbOf = (t: { renderer: { nodes: { id: string; color: unknown }[] } }, id: string) => (t.renderer.nodes.find(n => n.id === id)!.color as { rgb: number } | null)?.rgb;

test('a native update that changes nothing leaves the renderer asleep', async () => {
  const t = await setup({ customColors: true, expanded: ['cs', 'ml'] });
  t.controller.attach();
  nodeClick(t, '#cs');
  let wakes = 0; t.renderer.changed = () => { wakes++; };
  // The core graph redraws for every node whose color is a different object from the one it has.
  t.renderer.setData(core());
  const [before, after] = t.forwarded.slice(-2).map(data => data.nodes);
  assert.equal(after!['#sec']!.color, before!['#sec']!.color, 'the tag color is the same object');
  assert.equal(wakes, 0);
});

test('a tag color left to the accent repaints when the accent changes', async () => {
  const t = await setup({ customColors: true });
  t.controller.attach();
  assert.equal(rgbOf(t, '#cs'), TAG);
  t.owner.accent = '#112233'; t.controller.refresh();
  assert.equal(rgbOf(t, '#cs'), 0x112233);
  t.owner.settings.tagColor = '#12ab3c'; t.controller.refresh();
  assert.equal(rgbOf(t, '#cs'), 0x12ab3c, 'a picked color stays');
});

test('a dictionary edit that only turns a parent link into a related link still redraws it', async () => {
  const t = await setup({ expanded: ['cs'] });
  t.controller.attach();
  let wakes = 0; t.renderer.changed = () => { wakes++; };
  // ml stays in the graph as a root tag, so the core graph gets the same nodes and links and redraws nothing by itself.
  t.owner.model = new Ontology({ ...raw, ml: { description: '', broader: [], related: ['cs'] } }, []);
  t.controller.refresh();
  const link = t.renderer.links.find(l => l.source.id === '#cs' && l.target.id === '#ml')!;
  link.render();
  assert.equal(link.line.texture, t.dashTexture);
  assert.equal(wakes, 1, 'the link is redrawn in its new style');
});

test('with custom colors the sidebar tags take the tag color, and the sidebar title too unless that is switched off', async () => {
  const t = await setup({ customColors: true });
  const title = () => t.sidebar.all().find(el => el.tag === 'h3')!;
  const panel = t.sidebar.all().find(el => el.classes.has('tag-ontology-panel'))!;
  t.suggests[0]!.onChoose('cs');
  assert.ok(title().classes.has('tag-ontology-accent')); assert.equal(panel.css['--tag-ontology-color'], '#8b6cef');
  // The #tag links and chips in the sidebar use Obsidian's tag style; this class points its colors at the tag color.
  assert.ok(panel.classes.has('tag-ontology-tinted'));
  t.owner.accent = '#112233'; t.controller.refresh();
  assert.equal(panel.css['--tag-ontology-color'], '#112233', 'it follows the accent with the graph');
  t.owner.settings.titleAccent = false; t.controller.refresh();
  assert.ok(!title().classes.has('tag-ontology-accent'));
  assert.ok(panel.classes.has('tag-ontology-tinted'), 'the tags keep matching the graph');
  Object.assign(t.owner.settings, { titleAccent: true, customColors: false }); t.controller.refresh();
  assert.ok(!title().classes.has('tag-ontology-accent')); assert.ok(!panel.classes.has('tag-ontology-tinted'));
});

test('Force leaves native node and note-link renderers untouched until Focus has a selection', async () => {
  const t = await setup({ focusMode: 'branch+notes', expanded: ['cs', 'ml'] }); t.controller.attach();
  const unchanged = () => {
    for (const node of t.renderer.nodes) assert.equal(node.render, t.renderSources.get(node));
    const note = t.renderer.links.find(l => l.source.id === 'A.md' && l.target.id === 'B.md')!;
    assert.equal(note.render, t.renderSources.get(note));
  };
  unchanged();
  nodeClick(t, '#cs');
  assert.ok(t.renderer.nodes.every(node => node.render !== t.renderSources.get(node)), 'selection enables Focus drawing');
  t.click('Home');
  unchanged();
});

test('focus fades everything but the selected tag, the tags next to it and the chosen branch', async () => {
  const t = await setup({ focusMode: 'branch+notes', expanded: ['cs', 'ml'] }); t.controller.attach();
  const node = (id: string) => t.renderer.nodes.find(n => n.id === id)!;
  // The selected tag draws as hovered (it sees itself); the rest of what stays bright sees nothing highlighted.
  const bright = () => { for (const n of t.renderer.nodes) n.render!(); return t.renderer.nodes.filter(n => n.seen === null || n.seen === n).map(n => n.id).sort(); };
  nodeClick(t, '#cs');
  assert.deepEqual(bright(), ['#DL', '#crypto', '#cs', '#ml', 'A.md', 'B.md']);
  assert.equal(node('#cs').seen, node('#cs'), 'the selected tag looks hovered');
  const link = (s: string, d: string) => { const l = t.renderer.links.find(l => l.source.id === s && l.target.id === d)!; l.render(); return l.seen; };
  assert.equal(link('#cs', '#ml'), node('#cs'), 'its own links draw as hovered');
  assert.equal((link('#ml', '#DL') as { id?: string } | null)?.id, '#ml', 'another link inside the bright set also draws accented');
  assert.notEqual(link('B.md', '#loose'), null, 'a link leaving it fades');
  t.owner.settings.focusMode = 'branch'; t.controller.refresh();
  assert.deepEqual(bright(), ['#DL', '#crypto', '#cs', '#ml']);
  t.owner.settings.focusMode = 'neighbors'; t.controller.refresh();
  nodeClick(t, '#ml'); t.tick(400);
  assert.deepEqual(bright(), ['#DL', '#cs', '#ml'], 'the tags next to it: its parent and its children');
  t.owner.settings.focusMode = 'branch+notes'; t.controller.refresh();
  nodeClick(t, '#cs'); t.tick(400);
  t.renderer.dragNode = t.renderer.nodes.find(n => n.id === '#sec');
  t.renderer.nodes.find(n => n.id === '#cs')!.render!();
  assert.equal(t.renderer.nodes.find(n => n.id === '#cs')!.seen, t.renderer.dragNode, 'dragging or hovering wins');
  t.renderer.dragNode = null;
  t.owner.settings.focusMode = 'off'; t.controller.refresh();
  assert.equal(bright().length, t.renderer.nodes.length);
  t.controller.destroy();
  assert.equal(t.renderer.getHighlightNode, t.original.getHighlightNode);
});

test('focus on a tag collapsed out of sight fades nothing', async () => {
  const t = await setup({ focusMode: 'branch+notes', expanded: ['cs'] }); t.controller.attach();
  nodeClick(t, '#ml');
  t.click('Collapse all');
  for (const n of t.renderer.nodes) n.render!();
  assert.ok(t.renderer.nodes.every(n => n.seen === null));
});

test('a note-only refresh updates the panel without redrawing the graph', async () => {
  const t = await setup();
  t.controller.attach();
  t.suggests[0]!.onChoose('cs');
  const sent = t.forwarded.length;
  t.owner.model = new Ontology({ cs: { description: 'reloaded', broader: [] } }, []);
  t.controller.refresh(false);
  assert.equal(t.forwarded.length, sent, 'the core graph re-sends its own data for note edits');
  assert.ok(t.sidebar.all().some(el => el.text === 'reloaded'));
});

const heading = (t: { sidebar: Element }) => t.sidebar.all().find(el => el.tag === 'h3' || el.tag === 'h4')!.text;
const navButton = (t: { sidebar: Element }, label: string) => t.sidebar.all().find(el => el.attrs['aria-label'] === label)!;
const expandButton = (t: { sidebar: Element }) => t.sidebar.all().find(el => el.classes.has('tag-ontology-expand'))!;

test('back, forward and home move through the tags shown and disable at the ends', async () => {
  const t = await setup();
  assert.equal(navButton(t, 'Back').attrs['aria-disabled'], 'true'); assert.equal(navButton(t, 'Forward').attrs['aria-disabled'], 'true');
  t.click('#cs'); t.click('#ml');
  assert.equal(heading(t), 'ml');
  t.click('Back');
  assert.equal(heading(t), 'cs'); assert.equal(navButton(t, 'Forward').attrs['aria-disabled'], 'false');
  t.click('Forward');
  assert.equal(heading(t), 'ml'); assert.equal(navButton(t, 'Forward').attrs['aria-disabled'], 'true');
  t.click('Home');
  assert.equal(heading(t), 'Root tags (2)');
  t.click('Back');
  assert.equal(heading(t), 'ml');
});

test('the expand button in the bar shows the state with waypoints or circle-small and stays highlighted', async () => {
  const t = await setup(); t.controller.attach();
  t.click('#cs');
  assert.equal(expandButton(t).attrs.icon, 'waypoints'); assert.equal(expandButton(t).attrs['aria-label'], 'Collapse in graph');
  assert.ok(expandButton(t).classes.has('is-active'));
  t.click('Collapse in graph');
  assert.equal(expandButton(t).attrs.icon, 'circle-small'); assert.equal(expandButton(t).attrs['aria-label'], 'Expand in graph');
  assert.ok(expandButton(t).classes.has('is-active'));
  assert.deepEqual([...t.owner.settings.expanded], []);
});

test('unloading while Open graph is still opening reveals nothing', async () => {
  const t = await setup(); t.controller.attach();
  t.contentEl.shown = false; t.controller.activate(null);
  t.click('#cs'); t.click('#ml'); const saves = t.owner.saves, expanded = [...t.owner.settings.expanded];
  t.click('Open graph'); t.controller.destroy();
  await Promise.resolve();
  assert.deepEqual([...t.owner.settings.expanded], expanded); assert.equal(t.owner.saves, saves);
});

test('a tag without child tags shows as expanded and the button is off', async () => {
  const t = await setup(); t.controller.attach();
  t.click('#cs'); t.click('#ml'); t.click('#dl');
  assert.equal(expandButton(t).attrs.icon, 'waypoints'); assert.equal(expandButton(t).attrs['aria-label'], 'No child tags');
  assert.equal(expandButton(t).attrs['aria-disabled'], 'true'); assert.ok(!expandButton(t).classes.has('is-active'));
});

test('with the graph tab hidden the expand button opens the graph instead', async () => {
  const t = await setup(); t.controller.attach();
  t.contentEl.shown = false; t.controller.activate(null);
  assert.equal(expandButton(t).attrs.icon, 'git-fork'); assert.equal(expandButton(t).attrs['aria-label'], 'Open graph');
  assert.equal(expandButton(t).attrs['aria-disabled'], 'false');
  t.click('#cs'); t.click('Open graph');
  await Promise.resolve();
  assert.deepEqual(t.owner.opened, ['2d']);
  assert.ok(t.owner.settings.expanded.includes('cs'));
  t.contentEl.shown = true; t.controller.activate(null);
  assert.equal(expandButton(t).attrs['aria-label'], 'Collapse in graph');
});

test('the expand button is disabled on the root list and the title has no button', async () => {
  const t = await setup(); t.controller.attach();
  assert.equal(expandButton(t).attrs['aria-disabled'], 'true'); assert.ok(!expandButton(t).classes.has('is-active'));
  t.click('#cs');
  const header = t.sidebar.all().find(el => el.classes.has('tag-ontology-header'))!;
  assert.deepEqual(header.all().filter(el => el.tag === 'button'), []);
});

test('related lists both directions', async () => {
  const t = await setup();
  t.search('dl');
  const texts = t.sidebar.all().map(el => el.text);
  assert.ok(texts.includes('Related 1')); assert.ok(texts.includes('#overfitting'));
});

const field = (t: { sidebar: Element }, label: string) => t.sidebar.all().find(el => el.attrs['aria-label'] === label && el.tag !== 'button')!;
const button = (t: { sidebar: Element }, text: string) => t.sidebar.all().find(el => el.tag === 'button' && el.text === text)!;
const type = (el: Element, value: string) => { el.value = value; el.events.get('input')!(); };
const byClass = (t: { sidebar: Element }, cls: string) => t.sidebar.all().find(el => el.classes.has(cls));

test('Edit opens a labeled form with the tag\'s values and no note lists', async () => {
  const t = await setup();
  t.click('#cs'); t.click('Edit tag');
  assert.deepEqual(t.sidebar.all().filter(el => el.tag === 'label').map(el => el.text), ['Name', 'Description', 'Aliases', 'Facet', 'Parents', 'Children', 'Related']);
  assert.equal(field(t, 'Name').value, 'cs');
  assert.deepEqual(tagLinks(t.sidebar), ['#crypto', '#ml']);
  assert.ok(!t.sidebar.all().some(el => el.tag === 'summary'));
  assert.ok(navButton(t, 'Edit tag').classes.has('is-active'));
  assert.equal(button(t, 'Save').disabled, true);
});

test('Save sends the draft as an edit change and returns to the tag view', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'Learning');
  assert.equal(byClass(t, 'tag-ontology-count')!.text, '1 change not saved');
  t.click('Save'); await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.owner.changes)), [{ kind: 'edit', tag: 'ml', draft: { name: 'ml', description: 'Learning', aliases: [], parents: ['cs'], children: ['dl', 'overfitting'], related: [] } }]);
  assert.equal(heading(t), 'ml'); assert.equal(t.owner.reloads, 1);
  assert.ok(t.sidebar.all().some(el => el.tag === 'p' && el.text === 'Learning'));
});

test('a refresh while editing keeps the form and the typed text', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  const description = field(t, 'Description');
  type(description, 'typed');
  t.controller.refresh(false);
  assert.equal(field(t, 'Description'), description); assert.equal(description.value, 'typed');
});

test('a second Save click while saving writes once', async () => {
  const t = await setup();
  let finish = (_ok: boolean) => {};
  t.owner.saveChange = (change: Change) => { t.owner.changes.push(change); return new Promise<boolean>(resolve => { finish = resolve; }); };
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'x');
  t.click('Save'); t.click('Save');
  finish(false); await settle();
  assert.equal(t.owner.changes.length, 1);
});

test('Delete is off while a save is in progress and comes back after it', async () => {
  const t = await setup();
  let finish = (_ok: boolean) => {};
  t.owner.saveChange = (change: Change) => { t.owner.changes.push(change); return new Promise<boolean>(resolve => { finish = resolve; }); };
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'x');
  assert.equal(button(t, 'Delete').disabled, false);
  t.click('Save');
  assert.equal(button(t, 'Delete').disabled, true);
  finish(false); await settle();
  assert.equal(button(t, 'Delete').disabled, false);
});

test('leaving the form while a save is writing is ignored, and the save then shows the tag', async () => {
  const t = await setup();
  let finish = (_ok: boolean) => {};
  t.owner.saveChange = (change: Change) => { t.owner.changes.push(change); return new Promise<boolean>(resolve => { finish = resolve; }); };
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'x');
  t.click('Save');
  assert.equal(button(t, 'Cancel').disabled, true);
  t.click('Cancel'); t.click('Home');
  assert.equal(t.modals.length, 0);
  finish(true); await settle();
  assert.equal(heading(t), 'ml');
  assert.equal(button(t, 'Cancel'), undefined);
});

test('a failed save keeps the form and the draft', async () => {
  const t = await setup();
  t.owner.saveChange = async () => false;
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'kept');
  t.click('Save'); await settle();
  assert.equal(field(t, 'Description').value, 'kept'); assert.equal(button(t, 'Save').disabled, false);
});

test('renaming updates the expanded list and the history', async () => {
  const t = await setup({ expanded: ['cs', 'ml'] });
  t.click('#cs'); t.click('#ml'); t.click('Edit tag');
  type(field(t, 'Name'), 'machine-learning');
  t.click('Save'); await settle();
  assert.deepEqual([...t.owner.settings.expanded], ['cs', 'machine-learning']);
  assert.equal(heading(t), 'machine-learning');
  t.click('Back'); assert.equal(heading(t), 'cs');
  t.click('Forward'); assert.equal(heading(t), 'machine-learning');
});

test('renaming a tag in the editor tells linked graphs before the reload', async () => {
  const t = await setup(), calls: string[] = [];
  t.controller.link({ draw: operation => { calls.push('draw:' + operation); }, paint() {}, has: () => true, focusOn() {}, renamed: (from: string, to: string) => { calls.push(`renamed:${from}->${to}`); } } as LinkedGraph);
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Name'), 'machine-learning');
  calls.length = 0;
  t.click('Save'); await settle();
  assert.equal(calls[0], 'renamed:ml->machine-learning');
  assert.ok(calls.indexOf('draw:refresh') > 0, 'the reload redraws after the rename');
});

test('the parent picker leaves out the tag, its parents and its descendants', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  t.click('Add a parent');
  const picker = t.suggests.filter(s => s.input.attrs.placeholder === 'Add a parent').at(-1)!;
  const tags = (query: string) => picker.source(query).map(s => s.tag);
  assert.deepEqual([tags('ml'), tags('cs'), tags('dl'), tags('crypto')], [[], [], [], ['crypto']]);
  picker.onChoose('crypto');
  assert.deepEqual(tagLinks(t.sidebar).slice(0, 2), ['#cs', '#crypto']);
});

test('a name error disables Save and shows the message', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Name'), 'CS');
  assert.equal(byClass(t, 'tag-ontology-error')!.text, '#cs is already in the dictionary.');
  assert.equal(button(t, 'Save').disabled, true);
});

test('a rename warns when notes use the old name', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['ml'] }]);
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Name'), 'machine-learning');
  assert.equal(byClass(t, 'tag-ontology-hint')!.text, '1 note uses #ml. It keeps it and it will show as not in the dictionary.');
});

test('a rename that only changes case does not warn, since notes match tags ignoring case', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['ml'] }]);
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Name'), 'ML');
  assert.equal(byClass(t, 'tag-ontology-hint')!.text, '');
  assert.equal(button(t, 'Save').disabled, false);
});

test('the name suggestions are unregistered tags by note count', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['to-read', 'book'] }, { path: 'B.md', tags: ['book'] }]);
  t.click('New tag');
  const name = t.suggests.filter(s => s.input.attrs['aria-label'] === 'Name').at(-1)!;
  assert.deepEqual(JSON.parse(JSON.stringify(name.source(''))), [{ tag: 'book', notes: 2 }, { tag: 'to-read', notes: 1 }]);
  assert.deepEqual([...name.source('READ').map(s => s.tag)], ['to-read']);
  name.onChoose('book');
  assert.equal(field(t, 'Name').value, 'book'); assert.equal(button(t, 'Add').disabled, false);
});

test('Add sends an add change with no parent and shows the new tag', async () => {
  const t = await setup();
  t.click('New tag');
  assert.ok(navButton(t, 'New tag').classes.has('is-active'));
  assert.deepEqual(t.sidebar.all().filter(el => el.tag === 'label').map(el => el.text), ['Name', 'Parents', 'Children', 'Related', 'Description', 'Aliases', 'Facet']);
  type(field(t, 'Name'), '#book');
  t.click('Add'); await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.owner.changes)), [{ kind: 'add', draft: { name: 'book', description: '', aliases: [], parents: [], children: [], related: [] } }]);
  assert.equal(heading(t), 'book'); assert.equal(t.owner.reloads, 1);
});

test('Add sends the parents, children and related tags chosen in the new tag form', async () => {
  const t = await setup();
  t.click('New tag');
  type(field(t, 'Name'), 'llm');
  for (const [placeholder, tag] of [['Add a parent', 'ml'], ['Add a child', 'loose'], ['Add a related tag', 'crypto']] as const) {
    t.click(placeholder);
    t.suggests.filter(s => s.input.attrs.placeholder === placeholder).at(-1)!.onChoose(tag);
  }
  assert.deepEqual(tagLinks(t.sidebar), ['#ml', '#loose', '#crypto']);
  t.click('Add'); await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.owner.changes)), [{ kind: 'add', draft: { name: 'llm', description: '', aliases: [], parents: ['ml'], children: ['loose'], related: ['crypto'] } }]);
});

test('the pickers of the new tag form leave out what would make a cycle', async () => {
  const t = await setup();
  t.click('New tag');
  t.click('Add a parent');
  t.suggests.filter(s => s.input.attrs.placeholder === 'Add a parent').at(-1)!.onChoose('dl');
  t.click('Add a child');
  const children = t.suggests.filter(s => s.input.attrs.placeholder === 'Add a child').at(-1)!;
  assert.deepEqual([children.source('dl'), children.source('ml'), children.source('cs')].map(list => list.map(s => s.tag)), [[], [], []]);
  assert.deepEqual(children.source('sec').map(s => s.tag), ['sec']);
});

test('the new tag form says it becomes a root tag only while it has no parent', async () => {
  const t = await setup();
  const hint = () => t.sidebar.all().some(el => el.text === 'No parent: it becomes a root tag.');
  t.click('New tag');
  assert.equal(hint(), true);
  t.click('Add a parent');
  t.suggests.filter(s => s.input.attrs.placeholder === 'Add a parent').at(-1)!.onChoose('cs');
  assert.equal(hint(), false);
  t.click('Remove #cs');
  assert.equal(hint(), true);
});

test('Add is disabled until the name is new, ignoring case', async () => {
  const t = await setup();
  t.click('New tag');
  assert.equal(button(t, 'Add').disabled, true);
  assert.equal(byClass(t, 'tag-ontology-hint')!.text, 'Pick one, or type a new name.');
  type(field(t, 'Name'), 'ML');
  assert.equal(byClass(t, 'tag-ontology-error')!.text, '#ml is already in the dictionary.');
  assert.equal(button(t, 'Add').disabled, true);
});

test('Cancel on the new tag form goes back to the tag that was shown', async () => {
  const t = await setup();
  t.search('ml'); t.click('New tag'); t.click('Cancel');
  assert.equal(heading(t), 'ml');
});

const press = (modal: { contentEl: Element }, text: string) => modal.contentEl.all().find(el => el.tag === 'button' && el.text === text)!.events.get('click')!();

test('Delete shows where children go and deletes on confirm', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag'); t.click('Delete');
  const modal = t.modals.at(-1)!;
  assert.equal(modal.titleEl.text, 'Delete #ml?');
  assert.deepEqual(modal.contentEl.all().filter(el => el.tag === 'li').map(el => el.text), ['2 children move under #cs']);
  press(modal, 'Delete'); await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(t.owner.changes)), [{ kind: 'delete', tag: 'ml' }]);
  assert.equal(heading(t), 'cs');
});

test('the delete dialog lists related tags, notes and children that become roots', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['dl'] }]);
  t.search('dl'); t.click('Edit tag'); t.click('Delete');
  assert.deepEqual(t.modals.at(-1)!.contentEl.all().filter(el => el.tag === 'li').map(el => el.text),
    ['Removed from related of #overfitting', '1 note keeps #dl; it will show as not in the dictionary.']);
  press(t.modals.at(-1)!, 'Cancel');
  t.search('sec'); t.click('Edit tag'); t.click('Delete');
  assert.deepEqual(t.modals.at(-1)!.contentEl.all().filter(el => el.tag === 'li').map(el => el.text), []);
});

test('Cancel in the delete dialog writes nothing', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag'); t.click('Delete');
  press(t.modals.at(-1)!, 'Cancel');
  assert.deepEqual(t.owner.changes, []);
  assert.equal(field(t, 'Name').value, 'ml');
});

test('clicking a graph tag with unsaved changes asks first and Keep editing stays', async () => {
  const t = await setup();
  t.controller.attach();
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'typed');
  const expanded = [...t.owner.settings.expanded];
  (t.renderer.onNodeClick as (...args: unknown[]) => void)({}, '#cs', 'tag');
  assert.equal(t.modals.at(-1)!.titleEl.text, '1 change to #ml is not saved');
  press(t.modals.at(-1)!, 'Keep editing');
  assert.equal(field(t, 'Description').value, 'typed');
  assert.deepEqual([...t.owner.settings.expanded], expanded);
});

test('Discard drops the draft and follows the navigation', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'typed');
  t.click('Home');
  press(t.modals.at(-1)!, 'Discard');
  assert.equal(heading(t), 'Root tags (2)'); assert.deepEqual(t.owner.changes, []);
});

test('Save in the dialog follows the navigation only after a successful save', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'typed');
  t.owner.saveChange = async () => false;
  t.click('Home'); press(t.modals.at(-1)!, 'Save'); await settle();
  assert.equal(field(t, 'Description').value, 'typed');
  t.owner.saveChange = async (change: Change) => { t.owner.changes.push(change); t.owner.raw = apply(t.owner.raw, change); return true; };
  t.click('Home'); press(t.modals.at(-1)!, 'Save'); await settle();
  assert.equal(t.owner.changes.length, 1); assert.equal(heading(t), 'Root tags (2)');
});

test('Cancel with changes asks too, and without changes navigation leaves the form without asking', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'typed');
  t.click('Cancel');
  assert.equal(t.modals.length, 1);
  press(t.modals.at(-1)!, 'Discard');
  assert.equal(heading(t), 'ml');
  t.click('Edit tag'); t.click('Home');
  assert.equal(t.modals.length, 1); assert.equal(heading(t), 'Root tags (2)');
});

test('a tag whose key breaks the name rules can still be edited when the name stays', async () => {
  const t = await setup();
  t.owner.raw = { ...raw, 'v1.0': { description: '', broader: [] } }; t.owner.model = new Ontology(t.owner.raw, []);
  t.search('v1.0'); t.click('Edit tag');
  type(field(t, 'Description'), 'version');
  assert.equal(byClass(t, 'tag-ontology-error'), undefined); assert.equal(button(t, 'Save').disabled, false);
  t.click('Save'); await settle();
  assert.equal(t.owner.changes.length, 1);
});

test('reopening the sidebar tab while editing shows the form again', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  type(field(t, 'Description'), 'typed');
  const reopened = new Element();
  t.controller.mount(reopened);
  assert.equal(reopened.all().find(el => el.attrs['aria-label'] === 'Description')!.value, 'typed');
});

test('the pickers only offer tags that were in the dictionary when the form opened', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  t.owner.model = new Ontology({ ...raw, later: { description: '', broader: [] } }, []);
  t.click('Add a child');
  const picker = t.suggests.filter(s => s.input.attrs.placeholder === 'Add a child').at(-1)!;
  assert.deepEqual([...picker.source('later')], []);
});

test('an alias typed without Enter counts as a change and is saved', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  t.click('Add an alias');
  type(t.sidebar.all().find(el => el.attrs.placeholder === 'Add an alias')!, 'Machine learning ');
  assert.equal(byClass(t, 'tag-ontology-count')!.text, '1 change not saved');
  t.click('Save'); await settle();
  assert.deepEqual([...t.owner.changes[0]!.kind === 'edit' ? (t.owner.changes[0] as { draft: { aliases: string[] } }).draft.aliases : []], ['Machine learning']);
});

test('a missing dictionary names the path and points to the settings', async () => {
  const t = await setup();
  t.owner.dictionaryPath = 'Tag-Dictionary.json';
  t.owner.dictionaryFound = false;
  t.controller.refresh(false);
  assert.ok(t.sidebar.all().some(el => el.text === 'Tag-Dictionary.json is not in the vault. If the vault is still syncing, the dictionary appears here once the file arrives. You can change the path in the plugin settings.'));
});

test('a missing dictionary file shows the resolved path and how to create one', async () => {
  const t = await setup();
  t.owner.dictionaryPath = '.tow/tag-dictionary.json'; t.owner.dictionaryFound = false; t.controller.refresh(false);
  assert.equal(heading(t), 'Tag dictionary not found');
  assert.ok(t.sidebar.all().some(el => el.text.includes('.tow/tag-dictionary.json is not in the vault.')));
  assert.equal(navButton(t, 'New tag').disabled, true); assert.equal(navButton(t, 'Edit tag').disabled, true);
  t.click('Create empty dictionary'); await settle();
  assert.equal(t.owner.created, 1);
});

test('the panel comes back when the dictionary file returns', async () => {
  const t = await setup();
  t.owner.dictionaryFound = false; t.controller.refresh(false);
  t.owner.dictionaryFound = true; t.controller.refresh(false);
  assert.equal(heading(t), 'Root tags (2)'); assert.equal(navButton(t, 'New tag').disabled, false);
});

test('a dictionary that stops loading shows why above the last version and turns off New tag and Edit until it loads again', async () => {
  const t = await setup();
  t.click('#cs'); t.owner.error = 'ml.broader: unknown tag ai'; t.controller.renderPanel();
  assert.equal(heading(t), 'Could not load the tag dictionary');
  assert.ok(t.sidebar.all().some(el => el.text === 'ml.broader: unknown tag ai'));
  assert.ok(t.sidebar.all().some(el => el.tag === 'h3' && el.text === 'cs'));
  assert.equal(navButton(t, 'New tag').disabled, true); assert.equal(navButton(t, 'Edit tag').disabled, true);
  t.owner.error = undefined; t.controller.refresh(false);
  assert.equal(heading(t), 'cs');
  assert.equal(navButton(t, 'New tag').disabled, false); assert.equal(navButton(t, 'Edit tag').disabled, false);
});

test('a dictionary that never loaded shows why instead of an empty panel', async () => {
  const t = await setup();
  t.owner.model = undefined; t.owner.error = 'Invalid JSON: Unexpected end of JSON input'; t.controller.renderPanel();
  assert.equal(heading(t), 'Could not load the tag dictionary');
  assert.ok(!t.sidebar.all().some(el => el.text.startsWith('The graph and this panel')));
  assert.equal(navButton(t, 'New tag').disabled, true);
});

test('the pickers do not take Object properties such as constructor for dictionary tags', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  t.owner.model = new Ontology({ ...raw, constructor: { description: '', broader: [] } }, []);
  t.click('Add a child');
  const picker = t.suggests.filter(s => s.input.attrs.placeholder === 'Add a child').at(-1)!;
  assert.deepEqual([...picker.source('constructor')], []);
});

test('a tag has no Add a child button, and a tag without children shows no Children list', async () => {
  const t = await setup();
  t.search('dl');
  assert.equal(t.sidebar.all().some(el => el.attrs['aria-label'] === 'Add a child'), false);
  assert.equal(t.sidebar.all().some(el => el.tag === 'summary' && el.text.startsWith('Children')), false);
});

test('the search box hides while a form is open', async () => {
  const t = await setup();
  const search = () => t.sidebar.all().find(el => el.attrs['aria-label'] === 'Search tags or aliases')!;
  assert.equal(search().hidden, false);
  t.search('ml'); t.click('Edit tag');
  assert.equal(search().hidden, true);
  t.click('Cancel');
  assert.equal(search().hidden, false);
  t.click('New tag');
  assert.equal(search().hidden, true);
});

test('the + next to a field opens its input, which stays open while adding and closes on a second press', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  const input = (placeholder: string) => t.sidebar.all().find(el => el.tag === 'input' && el.attrs.placeholder === placeholder);
  for (const placeholder of ['Add an alias', 'Add a parent', 'Add a child', 'Add a related tag']) assert.equal(input(placeholder), undefined, placeholder);
  // The + follows the last item of its field, not the field's name.
  assert.ok(t.sidebar.all().filter(el => el.tag === 'label').every(label => !label.children.length));
  const row = t.sidebar.all().find(el => el.classes.has('tag-ontology-tags') && el.children.some(child => child.attrs['aria-label'] === 'Add a child'))!;
  assert.deepEqual(row.children.slice(-2).map(child => child.text || child.attrs['aria-label']), ['#overfitting', 'Add a child']);
  t.click('Add an alias');
  assert.ok(input('Add an alias')!.focused); assert.ok(navButton(t, 'Add an alias').classes.has('is-active'));
  input('Add an alias')!.value = 'ML'; input('Add an alias')!.events.get('keydown')!({ key: 'Enter' });
  assert.deepEqual(t.sidebar.all().filter(el => el.classes.has('tag-ontology-chip')).map(el => el.text).slice(0, 1), ['ML']);
  assert.ok(input('Add an alias')!.focused);
  t.click('Add a related tag');
  assert.equal(input('Add an alias'), undefined); assert.ok(input('Add a related tag'));
  t.click('Add a related tag');
  assert.equal(input('Add a related tag'), undefined);
});

test('the new tag form opens its parent and alias inputs with + too', async () => {
  const t = await setup();
  t.click('New tag');
  assert.equal(t.sidebar.all().some(el => el.tag === 'input' && el.attrs.placeholder === 'Add a parent'), false);
  t.click('Add a parent');
  assert.ok(t.sidebar.all().some(el => el.tag === 'input' && el.attrs.placeholder === 'Add a parent'));
});

test('text typed in a tag picker survives a redraw, and choosing a tag or switching fields clears it', async () => {
  const t = await setup();
  t.search('ml'); t.click('Edit tag');
  const input = () => t.sidebar.all().find(el => el.tag === 'input' && el.attrs.placeholder === 'Add a related tag')!;
  t.click('Add a related tag');
  type(input(), 'cry');
  t.click('Remove #cs');
  assert.equal(input().value, 'cry');
  t.suggests.filter(s => s.input === input()).at(-1)!.onChoose('crypto');
  assert.equal(input().value, '');
  type(input(), 'se');
  t.click('Add a parent'); t.click('Add a related tag');
  assert.equal(input().value, '');
});

test('with kebab-case names on, the form refuses other new and renamed names', async () => {
  const t = await setup({ kebabNames: true });
  t.click('#cs'); t.click('Edit tag');
  type(field(t, 'Name'), 'MachineLearning');
  assert.equal(button(t, 'Save').disabled, true);
  assert.ok(t.sidebar.all().some(el => el.text === 'Use lowercase letters and digits joined by hyphens (kebab-case tag names are on in settings).'));
  type(field(t, 'Name'), 'machine-learning');
  assert.equal(button(t, 'Save').disabled, false);
});

test('without the kebab-case setting, the form accepts other valid names', async () => {
  const t = await setup();
  t.click('#cs'); t.click('Edit tag');
  type(field(t, 'Name'), 'MachineLearning');
  assert.equal(button(t, 'Save').disabled, false);
});

test('the edit form stores a trimmed facet in the saved draft', async () => {
  const t = await setup();
  t.click('#cs'); t.click('Edit tag');
  assert.equal(field(t, 'Facet').value, '');
  type(field(t, 'Facet'), ' language ');
  assert.equal(button(t, 'Save').disabled, false);
  t.click('Save'); await settle();
  assert.equal(t.owner.changes.length, 1);
  assert.equal(t.owner.changes[0]?.kind, 'edit');
  if (t.owner.changes[0]?.kind === 'edit') assert.equal(t.owner.changes[0].draft.facet, 'language');
});

test('clearing an existing facet saves null in the draft', async () => {
  const t = await setup();
  t.owner.raw = { ...raw, cs: { ...raw.cs!, facet: 'language' } };
  t.owner.model = new Ontology(t.owner.raw, []);
  t.click('#cs'); t.click('Edit tag');
  assert.equal(field(t, 'Facet').value, 'language');
  type(field(t, 'Facet'), '');
  assert.equal(button(t, 'Save').disabled, false);
  assert.match(t.sidebar.all().find(el => el.classes.has('tag-ontology-count'))?.text ?? '', /1 change not saved/);
  t.click('Save'); await settle();
  assert.equal(t.owner.changes.length, 1);
  assert.equal(t.owner.changes[0]?.kind, 'edit');
  if (t.owner.changes[0]?.kind === 'edit') assert.equal(t.owner.changes[0].draft.facet, null);
});

test('changing only a facet counts as one unsaved change', async () => {
  const t = await setup();
  t.click('#cs'); t.click('Edit tag');
  type(field(t, 'Facet'), ' language ');
  assert.match(t.sidebar.all().find(el => el.classes.has('tag-ontology-count'))?.text ?? '', /1 change not saved/);
});

test('the note view shows the name, path, dictionary tags as links and an Open note button', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'Papers/A.md', tags: ['ml', 'dl', 'unknown'] }]);
  const file = new File(), opened: unknown[] = [], app = t.owner.app as unknown as { vault: { getAbstractFileByPath(path: string): unknown }; workspace: { getLeaf(): unknown } };
  app.vault.getAbstractFileByPath = path => path === 'Papers/A.md' ? file : null;
  app.workspace.getLeaf = () => ({ openFile: async (f: unknown) => { opened.push(f); } });
  t.controller.showNote('Papers/A.md');
  const texts = t.sidebar.all().map(el => el.text);
  for (const text of ['A', 'Papers/A.md', '#dl', '#ml', 'Open note']) assert.ok(texts.includes(text), text);
  assert.ok(!texts.includes('#unknown'), 'only dictionary tags');
  t.click('Open note');
  assert.deepEqual(opened, [file]);
});

test('a note view whose note is gone falls back to the root tags', async () => {
  const t = await setup();
  t.controller.showNote('Gone.md');
  assert.ok(t.sidebar.all().some(el => el.text === `Root tags (${model.roots.length})`));
});

test("the group view lists the explorer's notes newest first with relative times, filters by keyword, and takes out the checked ones or the latest 10", async () => {
  const t = await setup(), now = Date.now(), taken: [string, string[]][] = [];
  const notes = Array.from({ length: 12 }, (_, i) => ({ path: `Notes/N${i + 1}.md`, mtime: now - i * 864e5 }));
  t.controller.explorer = { groupNotes: tag => tag === 'ml' ? notes : undefined, takeOut: (tag, paths) => { taken.push([tag, paths]); } };
  t.controller.showGroup('ml');
  const rows = () => t.sidebar.all().filter(el => el.tag === 'li');
  assert.ok(t.sidebar.all().some(el => el.text === '12 notes · #ml'));
  assert.deepEqual(rows().map(li => li.all().find(el => el.tag === 'span')!.text), notes.map((_, i) => `N${i + 1}`));
  assert.deepEqual(rows().slice(0, 3).map(li => li.all().find(el => el.tag === 'small')!.text), ['today', '1 day ago', '2 days ago']);
  const filter = t.sidebar.all().find(el => el.attrs['aria-label'] === 'Filter notes')!;
  filter.value = 'n1'; filter.events.get('input')!();
  assert.deepEqual(rows().map(li => li.all().find(el => el.tag === 'span')!.text), ['N1', 'N10', 'N11', 'N12']);
  rows()[1]!.all().find(el => el.tag === 'input')!.checked = true;
  t.click('Take out selected');
  t.click('Take out latest 10');
  assert.deepEqual(taken, [['ml', ['Notes/N10.md']], ['ml', notes.slice(0, 10).map(note => note.path)]]);
});

test('a group view whose group is gone falls back to the root tags', async () => {
  const t = await setup();
  t.controller.explorer = { groupNotes: () => undefined, takeOut() {} };
  t.controller.showGroup('ml');
  assert.ok(t.sidebar.all().some(el => el.text === `Root tags (${model.roots.length})`));
});

test('the note and group views take part in back and forward', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['ml'] }]);
  (t.owner.app as unknown as { vault: { getAbstractFileByPath(path: string): unknown } }).vault.getAbstractFileByPath = () => new File();
  t.controller.explorer = { groupNotes: () => [{ path: 'A.md', mtime: Date.now() }], takeOut() {} };
  t.controller.showNote('A.md');
  t.controller.showGroup('ml');
  t.click('Back');
  assert.ok(t.sidebar.all().some(el => el.text === 'A.md'));
  t.click('Forward');
  assert.ok(t.sidebar.all().some(el => el.text === '1 note · #ml'));
});

test('a renamed note keeps its sidebar view, back and forward included', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'Old.md', tags: ['ml'] }]);
  const files = new Set(['Old.md']), vault = (t.owner.app as unknown as { vault: { getAbstractFileByPath(path: string): unknown } }).vault;
  vault.getAbstractFileByPath = path => files.has(path) ? new File() : null;
  t.controller.showNote('Old.md');
  t.click('#ml');
  files.delete('Old.md'); files.add('Folder/New.md');
  t.controller.noteRenamed('Old.md', 'Folder/New.md');
  t.click('Back');
  assert.ok(t.sidebar.all().some(el => el.text === 'Folder/New.md'));
});

test('depth colors reach the native renderer and remain stable across expansion changes', async () => {
  const t = await setup({ customColors: true, hierarchyColors: true });
  t.controller.attach();
  const rootColor = t.forwarded.at(-1)!.nodes['#cs'].color as { rgb: number };
  assert.equal(rootColor.rgb, 0xef4444);
  t.owner.settings.expanded = ['cs', 'ml'];
  t.controller.refresh();
  const expanded = t.forwarded.at(-1)!.nodes;
  assert.equal(expanded['#cs'].color, rootColor);
  assert.equal((expanded['#ml'].color as { rgb: number }).rgb, 0xf97316);
  assert.equal((expanded['#DL'].color as { rgb: number }).rgb, 0xeab308);
  t.owner.settings.hierarchyColors = false;
  t.controller.refresh();
  assert.equal((t.forwarded.at(-1)!.nodes['#DL'].color as { rgb: number }).rgb, parseInt(t.owner.tagColor().slice(1), 16));
});

test('the depth legend follows the saved palette, survives collapse and disappears when depth colors are off', async () => {
  const t = await setup({ customColors: true, hierarchyColors: true });
  t.controller.attach();
  const legend = () => t.contentEl.all().find(el => el.classes.has('tag-ontology-legend'))!;
  assert.equal(legend().hidden, false);
  assert.equal(legend().attrs['aria-label'], 'Hierarchy depth colors');
  assert.equal(legend().attrs['data-tooltip-position'], 'right');
  const swatches = () => legend().all().filter(el => el.classes.has('tag-ontology-legend-swatch'));
  assert.equal(swatches().length, 8);
  assert.equal(swatches()[0].css['--legend-color'], '#ef4444');
  assert.ok(!legend().all().some(el => el.classes.has('tag-ontology-legend-save')));
  const picker = swatches()[0].children[0];
  assert.equal(picker.attrs.type, 'color');
  assert.equal(picker.attrs['aria-label'], undefined, 'swatch picker omits aria-label so Obsidian does not show a blocking black hover tooltip');
  assert.equal(picker.attrs.title, 'Change root · 0 color', 'swatch picker preserves native Chromium title tooltip');
  picker.events.get('mouseover')!();
  assert.equal(legend().attrs['aria-label'], undefined, 'hovering a swatch suppresses the parent Obsidian tooltip while title is shown');
  picker.events.get('mouseout')!();
  assert.equal(legend().attrs['aria-label'], 'Hierarchy depth colors');
  picker.value = '#112233'; picker.events.get('change')!();
  assert.deepEqual(t.owner.paletteEdits, [[0, '#112233']]);
  assert.ok(legend().all().some(el => el.classes.has('tag-ontology-legend-save')), 'editing a swatch reveals the save action');
  const rows = () => legend().all().filter(el => el.tag === 'li');
  assert.ok(rows().every(el => el.attrs['aria-label'] === undefined), 'rows omit aria-label so hovering the depth list shows the legend tooltip');
  assert.ok(legend().all().some(el => el.classes.has('tag-ontology-sr') && el.text === 'Root · 0'));
  assert.ok(legend().all().some(el => el.classes.has('tag-ontology-sr') && el.text === 'Level 7 and deeper'));
  t.owner.settings.expanded = [];
  t.controller.refresh();
  assert.equal(swatches().length, 8);
  t.owner.settings.hierarchyPalette = t.owner.settings.hierarchyPalette.map(() => '#123456');
  t.controller.refresh();
  assert.ok(swatches().every(el => el.css['--legend-color'] === '#123456'));
  t.owner.settings.hierarchyColors = false;
  t.controller.refresh();
  assert.equal(legend().hidden, true);
  t.owner.settings.hierarchyColors = true; t.owner.settings.customColors = false;
  t.controller.refresh();
  assert.equal(legend().hidden, true);
  const overlay = t.contentEl.all().find(el => el.classes.has('tag-ontology-overlay'))!;
  t.controller.destroy();
  assert.equal(overlay.removed, true, 'legend is removed with the plugin overlay');
});

test('the depth legend expands to match a longer palette', async () => {
  const t = await setup({ customColors: true, hierarchyColors: true, hierarchyPalette: Array.from({ length: 12 }, () => '#123456') });
  t.controller.attach();
  const legend = t.contentEl.all().find(el => el.classes.has('tag-ontology-legend'))!;
  assert.equal(legend.all().filter(el => el.classes.has('tag-ontology-legend-swatch')).length, 12);
  assert.ok(legend.all().some(el => el.classes.has('tag-ontology-sr') && el.text === 'Level 11 and deeper'));
  assert.match(legend.attrs['aria-description'], /Level 11 and deeper use the last color/);
});

test('mind map starting-tag colors follow the custom color toggle', async () => {
  const t = await setup({ layout: 'mindmap', customColors: false, tagColor: '#123456' });
  t.controller.attach();
  const map = mindmaps.at(-1)!;
  assert.equal(map.start.color('cs'), undefined);
  t.owner.settings.customColors = true;
  assert.equal(map.start.color('cs'), '#123456');
  t.owner.settings.customColors = false;
  assert.equal(map.start.color('cs'), undefined);
});

test('mind map is the second layout and shares filtering, expansion, palette and sidebar selection', async () => {
  const t = await setup({ layout: 'mindmap', customColors: true, hierarchyColors: true, expanded: ['cs', 'sec'] });
  t.owner.model = new Ontology({ ...raw, hub: { description: '', broader: [] }, cs: { description: '', broader: ['hub'] }, sec: { description: '', broader: ['hub'] } }, []);
  t.controller.attach();
  const map = mindmaps.at(-1)!;
  map.chooseRoot('hub'); map.toggle('hub');
  map.toggle('cs'); map.toggle('sec'); await settle();
  assert.ok(t.contentEl.classes.has('is-mindmap'));
  assert.equal(t.layoutButtons()[1].attrs['aria-label'], 'Layout: Mind map');
  assert.ok(map.data!.nodes.every(node => node.id.startsWith('#')), 'notes remain hidden without changing the saved toggle');
  assert.equal(t.owner.settings.showNotes, true);
  const root = map.data!.nodes.find(node => node.tag === 'cs')!;
  assert.equal(root.color, '#f97316');
  assert.equal(root.expanded, true); assert.equal(root.expandable, true);
  assert.equal(new Set(map.data!.nodes.map(node => node.id)).size, map.data!.nodes.length);
  map.select('cs');
  assert.equal(map.data!.selected, '#cs');
  map.toggle('cs'); await settle();
  assert.ok(map.data!.nodes.some(node => node.tag === 'crypto'), 'another expanded parent keeps the shared tag visible');
  assert.ok(!map.data!.nodes.some(node => node.tag === 'ml'));
  map.toggle('sec'); await settle();
  assert.ok(!map.data!.nodes.some(node => node.tag === 'crypto'));
  t.click('Fit'); assert.ok(map.fitted > 0);
  t.layout('Force');
  assert.equal(map.destroyed, false);
  assert.equal(map.el.hidden, true);
  assert.equal(t.contentEl.classes.has('is-mindmap'), false);
  assert.ok(t.renderer.nodes.every(node => node.fx === null && node.fy === null));
});

test('the view actions row offers Change starting tag only while a mind map branch is open', async () => {
  const t = await setup({ layout: 'mindmap' });
  t.controller.attach();
  const map = mindmaps.at(-1)!;
  const change = t.contentEl.all().find(el => el.classes.has('tag-ontology-actions'))!.all().find(el => el.attrs.tooltip === 'Change starting tag')!;
  assert.equal(change.attrs.icon, 'home');
  assert.equal(change.hidden, true);
  map.chooseRoot('cs'); await settle();
  assert.equal(map.data!.root, 'cs'); assert.equal(change.hidden, false);
  change.events.get('click')!(); await settle();
  assert.equal(map.data!.root, undefined); assert.equal(change.hidden, true);
});

test('mind map retains deeper expansion when a parent is closed and is disposed on detach', async () => {
  const t = await setup({ layout: 'mindmap', expanded: ['cs', 'ml'] });
  t.controller.attach();
  const map = mindmaps.at(-1)!;
  map.chooseRoot('cs');
  map.toggle('cs'); map.toggle('ml'); await settle();
  assert.ok(map.data!.nodes.some(node => node.tag === 'dl'));
  map.toggle('cs'); await settle();
  assert.ok(!map.data!.nodes.some(node => node.tag === 'dl'));
  map.toggle('cs'); await settle();
  assert.ok(map.data!.nodes.some(node => node.tag === 'dl'));
  t.controller.destroy();
  assert.equal(map.destroyed, true);
  assert.equal(t.contentEl.classes.has('is-mindmap'), false);
});

test('a mind map arrow preserves selection and removes only the collapsed parent branch', async () => {
  const t = await setup({ layout: 'mindmap', expanded: ['cs', 'sec'] });
  t.owner.model = new Ontology({ ...raw, hub: { description: '', broader: [] }, cs: { description: '', broader: ['hub'] }, sec: { description: '', broader: ['hub'] } }, []);
  t.controller.attach();
  const map = mindmaps.at(-1)!;
  map.chooseRoot('hub'); map.toggle('hub');
  map.toggle('cs'); map.toggle('sec'); await settle();
  map.select('crypto');
  map.toggle('cs'); await settle();
  assert.equal(map.data!.selected, '#crypto');
  assert.equal(map.data!.anchor, '#cs');
  assert.ok(map.data!.nodes.some(node => node.tag === 'crypto'));
  assert.ok(!map.data!.edges.some(edge => edge.source === '#cs' && edge.target === '#crypto'));
  assert.ok(map.data!.edges.some(edge => edge.source === '#sec' && edge.target === '#crypto'));
  assert.equal(map.data!.nodes.find(node => node.tag === 'crypto')!.y, map.data!.nodes.find(node => node.tag === 'sec')!.y);
});

test('mind map enters collapsed, keeps interaction during refresh, and restores the other layouts expansion', async () => {
  const t = await setup({ expanded: ['cs', 'ml'] });
  t.controller.attach();
  t.layout('Mind map');
  let map = mindmaps.at(-1)!;
  assert.equal(map.data!.nodes.length, 0, 'show the starting-tag picker rather than every root');
  map.chooseRoot('cs');
  map.toggle('cs'); map.toggle('ml'); await settle();
  t.controller.refresh();
  assert.ok(map.data!.nodes.some(node => node.tag === 'dl'), 'refresh does not close branches opened in this visit');
  t.layout('Force');
  assert.deepEqual([...t.owner.settings.expanded], ['cs', 'ml']);
  t.layout('Mind map'); map = mindmaps.at(-1)!;
  assert.equal(map.data!.root, 'cs');
  assert.ok(map.data!.nodes.some(node => node.tag === 'dl'), 'returning preserves the previous branch');
});

test('restoring a saved mind map layout starts with roots even when saved branches were expanded', async () => {
  const t = await setup({ layout: 'mindmap', expanded: ['cs', 'ml'] });
  t.controller.attach();
  assert.equal(mindmaps.at(-1)!.data!.nodes.length, 0);
});

test('mind map starts with a picker, scopes a selected tag, and can choose a different start', async () => {
  const t = await setup({ layout: 'mindmap' }); t.controller.attach();
  const map = mindmaps.at(-1)!;
  assert.equal(map.data!.nodes.length, 0);
  assert.equal(map.data!.root, undefined);
  assert.ok(map.start.suggest('ml').some(item => item.tag === 'ml'));
  map.chooseRoot('ml'); await settle();
  assert.equal(map.data!.root, 'ml');
  assert.deepEqual(map.data!.nodes.map(node => node.tag), ['ml']);
  map.toggle('ml'); await settle();
  assert.ok(map.data!.nodes.some(node => node.tag === 'dl'));
  assert.ok(!map.data!.nodes.some(node => node.tag === 'cs' || node.tag === 'sec' || node.tag === 'crypto'));
  map.chooseRoot(); await settle();
  assert.equal(map.data!.nodes.length, 0);
  map.chooseRoot('sec'); await settle();
  assert.deepEqual(map.data!.nodes.map(node => node.tag), ['sec']);
  t.owner.model = new Ontology({ cs: { description: '', broader: [] } }, []);
  t.controller.refresh();
  assert.equal(map.data!.root, undefined, 'a deleted starting tag returns to the picker');
});

test('the mind map picker includes every dictionary root rather than truncating the list', async () => {
  const t = await setup({ layout: 'mindmap' });
  t.owner.model = new Ontology(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`root-${i}`, { description: '', broader: [] }])), []);
  t.controller.attach();
  assert.equal(mindmaps.at(-1)!.data!.roots!.length, 12);
});


test('saved non-mindmap expansion survives restarting while mind map is active', async () => {
  const t = await setup({ expanded: ['cs', 'ml'] }); t.controller.attach();
  t.layout('Mind map');
  const map = mindmaps.at(-1)!;
  map.chooseRoot('sec'); map.toggle('sec'); await settle();
  assert.deepEqual([...t.owner.settings.expanded], ['cs', 'ml'], 'mind map keeps the saved non-mindmap expansion intact');
  const saved = { ...t.owner.settings, expanded: [...t.controller.savedExpanded] };
  const restored = await setup(saved); restored.controller.attach();
  restored.layout('Force');
  assert.deepEqual([...restored.owner.settings.expanded], ['cs', 'ml']);
});

test('mind map lays out the chosen root and open paths without changing full-dictionary colors', async () => {
  const t = await setup({ layout: 'mindmap', customColors: true, hierarchyColors: true });
  t.owner.model = new Ontology({
    hub: { description: '', broader: [] }, cs: { description: '', broader: ['hub'] },
    ml: { description: '', broader: ['cs'] }, dl: { description: '', broader: ['cs', 'ml'] },
  }, []);
  t.controller.attach();
  const map = mindmaps.at(-1)!;
  map.chooseRoot('cs'); map.toggle('cs'); await settle();
  const node = (tag: string) => map.data!.nodes.find(node => node.tag === tag)!;
  assert.equal(node('dl').x, node('ml').x, 'direct children share the next column while the long path is closed');
  assert.equal(node('cs').x, 0.01, 'the chosen root starts at layout depth zero');
  assert.equal(node('dl').color, '#22c55e', 'color retains full dictionary depth three');
  const color = node('dl').color;
  map.toggle('ml'); await settle();
  assert.equal(node('dl').x - node('ml').x, 260, 'the opened longer path adds one column');
  assert.equal(node('dl').color, color);
  map.toggle('ml'); await settle();
  assert.equal(node('dl').x, node('ml').x, 'a closed parent contributes no distance even while both tags remain visible');
  assert.ok(!map.data!.edges.some(edge => edge.source === '#ml' && edge.target === '#DL'));
  assert.equal(node('dl').color, color);
});

test('comparison tabs keep different 2D layouts and independent mind map branches', async () => {
  const t = await setup(); t.controller.attach(); t.addTab(); t.controller.attach();
  await t.controller.switchMode(t.leaves[1], 'mindmap');
  const map = mindmaps.at(-1)!; map.chooseRoot('cs'); map.toggle('cs');
  assert.equal(t.controller.graphMode(t.leaves[0]), 'force');
  assert.equal(t.controller.graphMode(t.leaves[1]), 'mindmap');
  await t.controller.switchMode(t.leaves[0], 'tree');
  assert.equal(t.controller.graphMode(t.leaves[1]), 'mindmap');
  assert.equal(map.data!.root, 'cs');
  assert.ok(map.data!.nodes.some(node => node.tag === 'ml'));
  t.controller.activate(t.leaves[0]); t.controller.activate(null);
  t.controller.collapseAll();
  assert.ok(map.data!.nodes.some(node => node.tag === 'ml'), 'sidebar actions follow the last activated graph, not the last switched mode');
});

test('returning to 2D layouts restores zoom, pan and the same mind map instance', async () => {
  const t = await setup(); t.controller.attach();
  t.renderer.scale = t.renderer.targetScale = 3; t.renderer.setPan(120, 240);
  await t.controller.switchMode(t.leaves[0], 'mindmap');
  const map = mindmaps.at(-1)!; map.chooseRoot('cs'); map.toggle('cs');
  await t.controller.switchMode(t.leaves[0], 'force');
  assert.equal(t.renderer.scale, 3); assert.equal(t.renderer.panX, 120); assert.equal(t.renderer.panY, 240);
  await t.controller.switchMode(t.leaves[0], 'mindmap');
  assert.equal(mindmaps.at(-1), map); assert.equal(map.destroyed, false); assert.equal(map.el.hidden, false);
  assert.equal(map.data!.root, 'cs'); assert.ok(map.data!.nodes.some(node => node.tag === 'ml'));
});

test('mode switches update the sidebar expansion label for the selected tag', async () => {
  const t = await setup({ expanded: ['cs'] }); t.controller.attach();
  t.controller.clickTag('cs', false);
  assert.ok(t.sidebar.all().some(el => el.attrs['aria-label'] === 'Collapse in graph'));
  await t.controller.switchMode(t.leaves[0], 'mindmap');
  assert.ok(t.sidebar.all().some(el => el.attrs['aria-label'] === 'Expand in graph'));
  await t.controller.switchMode(t.leaves[0], 'force');
  assert.ok(t.sidebar.all().some(el => el.attrs['aria-label'] === 'Collapse in graph'));
});

test('tree pins are released when returning from an embedded canvas to Force', async () => {
  const t = await setup({ layout: 'tree' });
  const send = t.renderer.setData;
  t.renderer.setData = function(data) {
    const previous = new Map(this.nodes.map(node => [node.id, node])); send.call(this, data);
    for (const node of this.nodes) {
      const old = previous.get(node.id);
      if (old) { node.x = old.x; node.y = old.y; node.fx = old.fx; node.fy = old.fy; }
    }
  };
  t.controller.attach(); t.addTab(); t.controller.attach();
  await t.controller.switchMode(t.leaves[0], 'explorer');
  await t.controller.switchMode(t.leaves[1], 'force');
  await t.controller.switchMode(t.leaves[0], 'force');
  assert.ok(t.renderer.nodes.every(node => node.fx === null && node.fy === null));
});

test('group actions and history retain the source explorer in split views', async () => {
  const t = await setup(); t.controller.attach();
  const aTaken: string[][] = [], bTaken: string[][] = [];
  const a = { groupNotes: () => [{ path: 'A.md', mtime: 1 }], takeOut: (_tag: string, paths: string[]) => aTaken.push(paths) };
  const b = { groupNotes: () => [{ path: 'B.md', mtime: 1 }], takeOut: (_tag: string, paths: string[]) => bTaken.push(paths) };
  t.controller.explorer = b; t.controller.showGroup('ml', a); t.click('Take out latest 10');
  assert.deepEqual(aTaken, [['A.md']]); assert.deepEqual(bTaken, []);
  t.controller.showGroup('ml', b); t.click('Take out latest 10');
  assert.deepEqual(bTaken, [['B.md']]);
  t.click('Back'); t.click('Take out latest 10');
  assert.deepEqual(aTaken, [['A.md'], ['A.md']]);
});

test('graph palette picker lists named snapshots and working copy, and save opens the shared dialog', async () => {
  const t = await setup({ customColors: true, hierarchyColors: true,
    savedHierarchyPalettes: [{ name: 'Study', colors: ['#112233'] }], customHierarchyPalette: ['#654321'], workingPaletteSource: 'Pastel' });
  t.controller.attach();
  const legend = () => t.contentEl.all().find(el => el.classes.has('tag-ontology-legend'))!;
  const picker = () => legend().all().find(el => el.classes.has('tag-ontology-legend-palette'))!;
  assert.ok(picker());
  assert.equal(picker().attrs.icon, 'palette');
  assert.equal(picker().attrs['data-tooltip-position'], 'right');
  assert.equal(picker().text, '');
  assert.equal(picker().attrs['aria-haspopup'], 'menu');
  assert.ok(!legend().all().some(el => el.classes.has('tag-ontology-legend-save')), 'presets hide the save icon');
  picker().events.get('click')!();
  assert.equal(picker().attrs['aria-expanded'], 'true');
  const menu = t.menus.at(-1)!;
  assert.ok(menu.items.some(item => item.title === 'Study'));
  assert.ok(menu.items.some(item => item.title === 'Working copy · Pastel'));
  assert.equal(menu.items.filter(item => item.checked).length, 1);
  assert.equal(menu.items.find(item => item.checked)!.title, 'Default');
  assert.ok(menu.position);
  menu.onClose(); assert.equal(picker().attrs['aria-expanded'], 'false');
  menu.items.find(item => item.title === 'Save a copy…')!.action();
  assert.equal(t.owner.paletteDialogs, 1, 'an unmodified preset can still be saved from the menu');
  const before = picker(); t.controller.refresh();
  assert.equal(picker(), before, 'an unrelated graph redraw keeps the picker and its focus intact');
  menu.items.find(item => item.title === 'Study')!.action();
  assert.deepEqual(t.owner.paletteChoices, ['saved:Study']);
  assert.equal(t.owner.settings.hierarchyPalette[0], '#112233');
  assert.equal(legend().all().find(el => el.classes.has('tag-ontology-legend-swatch'))!.css['--legend-color'], '#112233');
  assert.ok(!legend().all().some(el => el.classes.has('tag-ontology-legend-save')), 'saved palettes hide the save icon');
  picker().events.get('click')!();
  t.menus.at(-1)!.items.find(item => item.title === 'Working copy · Pastel')!.action();
  assert.equal(t.owner.settings.hierarchyPalette[0], '#654321');
  const save = legend().all().find(el => el.classes.has('tag-ontology-legend-save'))!;
  assert.equal(save.attrs.icon, 'bookmark-plus');
  assert.equal(save.attrs['data-tooltip-position'], 'right');
  assert.equal(save.text, '');
  assert.match(picker().attrs['aria-label'], /unsaved/);
  t.click('Save palette as…'); assert.equal(t.owner.paletteDialogs, 2);
});

test('sidebar details sections keep closed state across same-view refreshes and reset when navigating', async () => {
  const t = await setup();
  t.owner.model = new Ontology(raw, [{ path: 'A.md', tags: ['ml'] }]);
  t.search('ml');
  const findSection = (prefix: string) => t.sidebar.all().find(el => el.tag === 'details' && el.children[0]?.text.startsWith(prefix))!;
  const children = findSection('Children');
  assert.equal(children.open, true);
  children.open = false;
  children.events.get('toggle')!();
  t.controller.refresh(false);
  assert.equal(findSection('Children').open, false);
  assert.equal(findSection('Parents').open, true);
  t.click('#cs');
  assert.equal(findSection('Children').open, true);
});

test('group view keeps filter query and checked notes across filtering and same-group refreshes', async () => {
  const t = await setup(), now = Date.now(), taken: [string, string[]][] = [];
  let notes = [
    { path: 'Notes/Alpha.md', mtime: now },
    { path: 'Notes/Beta.md', mtime: now - 864e5 },
    { path: 'Notes/Gamma.md', mtime: now - 2 * 864e5 },
  ];
  t.controller.explorer = { groupNotes: tag => tag === 'ml' ? notes : undefined, takeOut: (tag, paths) => { taken.push([tag, paths]); } };
  t.controller.showGroup('ml');
  const rows = () => t.sidebar.all().filter(el => el.tag === 'li');
  const filter = () => t.sidebar.all().find(el => el.attrs['aria-label'] === 'Filter notes')!;
  const firstInput = rows()[0]!.all().find(el => el.tag === 'input')!;
  firstInput.checked = true; firstInput.events.get('change')!();
  filter().value = 'be'; filter().events.get('input')!();
  assert.deepEqual(rows().map(li => li.all().find(el => el.tag === 'span')!.text), ['Beta']);
  filter().value = 'al'; filter().events.get('input')!();
  assert.deepEqual(rows().map(li => li.all().find(el => el.tag === 'span')!.text), ['Alpha']);
  assert.equal(rows()[0]!.all().find(el => el.tag === 'input')!.checked, true);
  notes = [...notes, { path: 'Notes/Alpha-2.md', mtime: now - 3 * 864e5 }];
  t.controller.renderPanel();
  assert.equal(filter().value, 'al');
  assert.deepEqual(rows().map(li => li.all().find(el => el.tag === 'span')!.text), ['Alpha', 'Alpha-2']);
  assert.equal(rows()[0]!.all().find(el => el.tag === 'input')!.checked, true);
  t.click('Take out selected');
  assert.deepEqual(taken, [['ml', ['Notes/Alpha.md']]]);
  t.controller.renderPanel();
  assert.equal(rows()[0]!.all().find(el => el.tag === 'input')!.checked, false);
});

test('static layouts fit once without scheduling a follow loop, while force keeps following', async () => {
  const tree = await setup({ layout: 'tree' });
  tree.controller.attach();
  tree.renderer.targetScale = tree.renderer.scale = 4;
  tree.tick(16); tree.tick(2500);
  assert.equal(tree.renderer.scale, 4, 'initial tree attach does not refit on animation frames');
  tree.click('Collapse all');
  tree.renderer.targetScale = tree.renderer.scale = 4;
  tree.tick(16);
  assert.equal(tree.renderer.scale, 4, 'tree roots action fits synchronously without a follow loop');

  const mindmap = await setup({ layout: 'mindmap' });
  mindmap.controller.attach();
  const map = mindmaps.at(-1)!;
  assert.equal(map.fitted, 1);
  mindmap.tick(16); mindmap.tick(2500);
  assert.equal(map.fitted, 1, 'mind map does not schedule repeated fit frames');

  const force = await setup({ layout: 'force' });
  force.controller.attach();
  force.renderer.targetScale = force.renderer.scale = 4;
  force.tick(16);
  assert.notEqual(force.renderer.scale, 4, 'force keeps refitting during initial settling');
});

test('leaving force pauses the simulation worker, and mind map keeps the hidden native renderer idle', async () => {
  const t = await setup({ focusMode: 'branch+notes' });
  t.controller.attach();
  t.layout('Vertical tree');
  assert.equal((t.renderer.worker.messages.at(-1) as { run?: boolean })?.run, false, 'switching force -> tree stops the worker');

  t.layout('Force');
  const before = t.renderer.worker.messages.length;
  t.layout('Mind map');
  assert.equal((t.renderer.worker.messages.slice(before).at(-1) as { run?: boolean })?.run, false, 'switching force -> mind map stops the worker');

  const map = mindmaps.at(-1)!;
  let wakes = 0;
  t.renderer.changed = () => { wakes++; };
  map.chooseRoot('cs'); map.toggle('cs'); await settle();
  map.select('ml');
  t.controller.refresh();
  const node = t.renderer.nodes.find(n => n.id === '#cs')!;
  t.contentEl.events.get('pointerdown')!({ type: 'pointerdown' });
  node.fx = null; node.fy = null;
  t.win.events.get('pointerup')?.();
  t.tick(100);
  t.layout('Force'); wakes = 0; t.layout('Mind map');
  await t.controller.switchMode(t.leaves[0], 'explorer'); wakes = 0; await t.controller.switchMode(t.leaves[0], 'mindmap');
  assert.equal(wakes, 0, 'mind map interactions, refreshes, and returning to mind map do not wake the hidden native renderer');
  assert.equal(node.fx, null, 'mind map does not start a spring repin loop on pointerup');
});

test('recenter button tracks camera movement, fit, sidebar expansion, selection changes, and mind map moves', async () => {
  const t = await setup({ layout: 'force' });
  t.controller.attach();
  const recenter = () => t.contentEl.all().find(el => el.classes.has('tag-ontology-recenter'))!;
  assert.equal(recenter().hidden, true, 'hidden before any tag is selected');

  t.controller.clickTag('cs', false, t.leaves[0]);
  t.tick(300); t.tick(200);
  assert.equal(recenter().hidden, true, 'hidden while centered on selected tag');

  t.contentEl.events.get('pointerdown')!({ type: 'pointerdown' });
  t.renderer.setPan(t.renderer.panX + 25, t.renderer.panY);
  t.contentEl.events.get('pointermove')!({ buttons: 1 });
  assert.equal(recenter().hidden, false, 'shows as soon as the camera pans away');

  t.click('Center on selected tag');
  t.tick(2500);
  assert.equal(recenter().hidden, true, 're-centering returns focus and hides the button');

  t.click('Fit');
  assert.equal(recenter().hidden, false, 'Fit moves the view off center and shows the button');
  t.click('Center on selected tag');
  t.renderer.setPan(t.renderer.panX + 12, t.renderer.panY);
  t.contentEl.events.get('wheel')!({ type: 'wheel' });
  t.tick(50);
  assert.equal(recenter().hidden, false, 'interrupting recenter before frame 1 still detects camera move');

  t.click('Center on selected tag');
  t.tick(2500);
  assert.equal(recenter().hidden, true);

  t.controller.clickTag('cs', false, t.leaves[0]);
  t.renderer.setPan(t.renderer.panX + 12, t.renderer.panY);
  t.contentEl.events.get('wheel')!({ type: 'wheel' });
  t.tick(50);
  assert.equal(recenter().hidden, false, 'interrupting single-click wait before centerOn detects camera move');
  t.click('Center on selected tag');
  t.tick(2500);
  assert.equal(recenter().hidden, true);

  t.click('Expand in graph');
  assert.equal(recenter().hidden, false, 'sidebar Expand in graph shows recenter on 2D layouts');
  t.click('Center on selected tag');
  t.tick(2500);
  assert.equal(recenter().hidden, true);

  t.search('ml');
  t.tick(2500);
  assert.equal(recenter().hidden, true);
  t.click('Back');
  assert.equal(recenter().hidden, false, 'navigating back without re-centering shows recenter');

  t.click('Forward');
  assert.equal(recenter().hidden, true, 'Forward back to ml while camera is still centered there keeps recenter hidden');
  t.click('Fit');
  assert.equal(recenter().hidden, false);
  t.controller.collapseAll();
  assert.equal(recenter().hidden, true, 'hides when the selected child tag is collapsed out of view');

  t.layout('Mind map');
  const map = mindmaps.at(-1)!;
  t.controller.clickTag('cs', false, t.leaves[0]);
  assert.equal(recenter().hidden, true, 'hidden on the mind map starting-tag picker');
  map.chooseRoot('cs');
  map.select('cs');
  t.controller.clickTag('cs', false, t.leaves[0]);
  assert.equal(recenter().hidden, true);
  map.start.onMove!();
  assert.equal(recenter().hidden, false, 'mind map viewport movement shows recenter');
  t.click('Center on selected tag');
  assert.equal(map.focused, '#cs');
  assert.equal(recenter().hidden, true);
});

test('Home fits visible 2D, mind map, and linked views while canceling pending single-click centerOn', async () => {
  const t = await setup({ layout: 'force' });
  t.controller.attach();
  const visible = { ...linkedGraph(), isVisible: () => true, fits: 0, fit() { this.fits++; } };
  const hidden = { ...linkedGraph(), isVisible: () => false, fits: 0, fit() { this.fits++; } };
  t.controller.link(visible); t.controller.link(hidden);

  t.renderer.nodes.find(n => n.id === '#cs')!.x = 200;
  t.controller.clickTag('cs', false, t.leaves[0]);
  t.renderer.setScale(4); t.renderer.setPan(999, 999);
  t.click('Home');
  assert.equal(heading(t), 'Root tags (2)');
  assert.notEqual(t.renderer.scale, 4, 'Home fits visible 2D graph immediately');
  assert.notEqual(t.renderer.panX, 999);
  const afterHome = { scale: t.renderer.scale, panX: t.renderer.panX };
  t.tick(300);
  assert.deepEqual({ scale: t.renderer.scale, panX: t.renderer.panX }, afterHome, 'pending centerOn timer is canceled by Home');
  assert.equal(visible.fits, 1);
  assert.equal(hidden.fits, 0, 'hidden linked graph is skipped');

  t.layout('Mind map');
  const map = mindmaps.at(-1)!;
  map.chooseRoot('cs');
  const before = map.fitted;
  t.click('Home');
  assert.equal(map.fitted, before + 1, 'Home fits open mind map view');
});

test('attach and recolor refresh 2D renderer CSS colors safely, in order, and defer while hidden or in mind map', async () => {
  const t = await setup();
  const order: string[] = [];
  const origSetData = t.renderer.setData;
  const wrappedSetData = t.renderer.setData = data => { order.push('update'); return origSetData.call(t.renderer, data); };
  (t.renderer as { testCSS?: () => void }).testCSS = function () {
    assert.equal(this, t.renderer, 'preserves renderer as this');
    order.push('testCSS');
  };
  t.controller.attach();
  assert.deepEqual(order, ['testCSS', 'update'], 'syncs CSS before initial layered render');

  t.layout('Mind map');
  order.length = 0;
  t.controller.recolor();
  assert.deepEqual(order, [], 'mind map keeps hidden native renderer idle on recolor');
  t.layout('Force');
  assert.deepEqual(order.slice(0, 1), ['testCSS'], 'leaving mind map flushes deferred recolor');

  await t.controller.switchMode(t.leaves[0], 'explorer');
  order.length = 0;
  t.controller.recolor();
  assert.deepEqual(order, [], 'embedded explorer defers recolor');
  await t.controller.switchMode(t.leaves[0], '2d');
  assert.deepEqual(order, ['testCSS'], 'returning to 2D flushes deferred recolor');

  t.addTab();
  const secondRenderer = (t.leaves[1] as { view: { renderer: typeof t.renderer & { testCSS?: () => void } } }).view.renderer;
  let secondCalls = 0;
  secondRenderer.testCSS = () => { secondCalls++; };
  t.controller.attach();
  assert.equal(secondCalls, 1);

  (t.renderer as { testCSS?: () => void }).testCSS = () => { throw new Error('broken renderer'); };
  t.controller.recolor();
  assert.equal(secondCalls, 2, 'one failing renderer isolates to that tab without aborting others');
  assert.equal(t.notices.length, 1);
  assert.equal(t.renderer.setData, wrappedSetData);
  assert.equal(t.contentEl.classes.has('tag-ontology-native'), false, 'failing session detaches');

  t.controller.destroy();
  t.controller.recolor();
  assert.equal(secondCalls, 2, 'detached sessions ignore recolor');
});

test('refreshLocale updates sidebar labels, preserves inspect details state, translates tag errors, and notifies linked views', async () => {
  const t = await setup();
  const linked = {
    refreshed: 0,
    has: () => true,
    draw() {},
    paint() {},
    focusOn() {},
    refreshLocale() { this.refreshed++; },
  };
  t.controller.link(linked as unknown as LinkedGraph);
  try {
    t.controller.clickTag('ml', false);
    const details = t.sidebar.all().filter(el => el.tag === 'details');
    assert.ok(details.length >= 2);
    // Collapse the Parents details section before switching language.
    details[0]!.open = false;
    details[0]!.events.get('toggle')?.();

    view.setLocale('ko');
    t.controller.refreshLocale();
    const searchInput = t.sidebar.all().find(el => el.events.has('keydown'))!;
    assert.equal(searchInput.attrs.placeholder, '태그 또는 별칭 검색');
    assert.equal(linked.refreshed, 1);
    const updatedDetails = t.sidebar.all().filter(el => el.tag === 'details');
    assert.equal(updatedDetails[0]!.open, false, 'collapsed details section stays collapsed across locale switches');
    assert.match(updatedDetails[0]!.children[0]!.text, /^상위 태그/);

    // Edit form and kebab/name validation errors localize too.
    t.click('태그 편집');
    const nameInput = t.sidebar.all().find(el => el.tag === 'input' && el.attrs['aria-label'] === '이름')!;
    nameInput.value = 'has space';
    nameInput.events.get('input')?.();
    const err = t.sidebar.all().find(el => el.classes.has('tag-ontology-error'));
    assert.equal(err?.text, view.CATALOGS.ko['sidebar.errSpaces']);
  } finally {
    view.setLocale('en');
  }
});

test('refreshLocale updates nav tooltips, group relative times, ChoiceModal text, deduplicates embedded 3D canvas, and keeps alias input unfocused', async () => {
  const t = await setup();
  t.controller.attach();
  const now = Date.now();
  t.controller.explorer = {
    groupNotes: tag => tag === 'ml' ? [0, 1, 2].map(d => ({ path: `N${d}.md`, mtime: now - d * 864e5 })) : undefined,
    takeOut() {},
  };
  await t.controller.switchMode(t.leaves[0], '3d');
  const three = t.canvases[0];
  let canvasRefreshed = 0;
  Object.assign(three, {
    has: () => false,
    draw() {},
    paint() {},
    focusOn() {},
    refreshLocale() { canvasRefreshed++; },
  });
  t.controller.link(three as unknown as LinkedGraph);

  try {
    view.setLocale('ko');
    t.controller.refreshLocale();
    assert.equal(canvasRefreshed, 1, 'embedded and linked Graph3DCanvas refreshes only once');
    for (const key of ['sidebar.back', 'sidebar.forward', 'sidebar.home', 'sidebar.newTag', 'sidebar.editTag'] as const) {
      assert.ok(navButton(t, view.CATALOGS.ko[key]), `missing localized nav button for ${key}`);
    }

    t.controller.showGroup('ml');
    const times = t.sidebar.all().filter(el => el.tag === 'li').map(li => li.all().find(el => el.tag === 'small')!.text);
    assert.deepEqual(times, ['오늘', '1일 전', '2일 전']);
    assert.ok(t.sidebar.all().some(el => el.text === '노트 3개 · #ml'));

    t.search('ml');
    t.click(view.CATALOGS.ko['sidebar.editTag']);
    t.click(view.CATALOGS.ko['sidebar.addAlias']);
    const openAlias = t.sidebar.all().find(el => el.attrs.placeholder === view.CATALOGS.ko['sidebar.addAlias'])!;
    assert.equal(openAlias.focused, true);
    openAlias.focused = false;
    view.setLocale('en');
    t.controller.refreshLocale();
    const rerenderedAlias = t.sidebar.all().find(el => el.attrs.placeholder === view.CATALOGS.en['sidebar.addAlias'])!;
    assert.equal(rerenderedAlias.focused, false);

    view.setLocale('ko');
    t.controller.refreshLocale();
    type(field(t, view.CATALOGS.ko['sidebar.description']), 'edited');
    t.click(view.CATALOGS.ko['sidebar.home']);
    const modal = t.modals.at(-1)!;
    assert.equal(modal.titleEl.text, view.tPlural('sidebar.unsavedModalTitle', 1, { tag: 'ml' }));
    const buttons = modal.contentEl.all().filter(el => el.tag === 'button').map(el => el.text);
    for (const expected of [
      view.CATALOGS.ko['sidebar.keepEditing'],
      view.CATALOGS.ko['common.save'],
      view.CATALOGS.ko['sidebar.discard'],
    ]) assert.ok(buttons.includes(expected), `missing modal button: ${expected}`);
  } finally {
    view.setLocale('en');
  }
});

test('refreshLocale updates 2D graph overlay toolbar, legend, mode bar, context menu, and status text', async () => {
  const t = await setup({ customColors: true, hierarchyColors: true });
  t.controller.attach();
  try {
    view.setLocale('ko');
    t.controller.refreshLocale();
    const legend = t.contentEl.all().find(el => el.classes.has('tag-ontology-legend'))!;
    assert.equal(legend.attrs['aria-label'], '계층 깊이 색상');
    assert.equal(legend.all().find(el => el.classes.has('tag-ontology-legend-palette'))!.attrs['aria-label'], '팔레트: 기본값');
    assert.equal(legend.all().find(el => el.classes.has('tag-ontology-legend-picker'))!.attrs.title, '루트 · 0 색상 변경');
    assert.ok(legend.all().some(el => el.classes.has('tag-ontology-sr') && el.text === '루트 · 0'));
    assert.ok(t.contentEl.all().some(el => el.attrs['aria-label'] === '모두 접기'));
    assert.ok(t.contentEl.all().some(el => el.attrs['aria-label'] === '모두 펼치기'));
    assert.ok(t.contentEl.all().some(el => el.attrs['aria-label'] === '화면에 맞추기'));
    assert.ok(t.contentEl.all().some(el => el.attrs['aria-label'] === '노트: 표시됨'));
    assert.ok(t.contentEl.all().some(el => el.attrs['aria-label'] === '연관 태그: 표시됨'));
    assert.ok(t.contentEl.all().some(el => el.attrs['aria-label'] === '사전 검사'));
    const modeButtons = t.contentEl.all().find(el => el.classes.has('tag-ontology-layouts'))!.children;
    const modeLabels = modeButtons.map(el => el.attrs['aria-label']);
    assert.deepEqual(modeLabels, [
      '레이아웃: Force', '레이아웃: 마인드맵', '레이아웃: 세로 트리', '레이아웃: 가로 트리', '레이아웃: 3D', '레이아웃: 온톨로지 탐색기',
    ]);
    modeButtons[0]!.events.get('contextmenu')!({ preventDefault() {} });
    assert.equal(t.menus.at(-1)!.items[0]!.title, '새 탭에서 열기');
    const status = t.contentEl.all().find(el => el.classes.has('tag-ontology-status'))!;
    assert.match((status as unknown as { textContent: string }).textContent, /태그 \d+ \/ \d+개 · 노트 \d+개 · 루트 \d+개/);

    const mind = await setup({ layout: 'mindmap', customColors: true, hierarchyColors: true });
    mind.controller.attach();
    const map = mindmaps.at(-1)!;
    view.setLocale('ko');
    mind.controller.refreshLocale();
    assert.equal(map.refreshed, 1);
    assert.ok(mind.contentEl.all().some(el => el.attrs['aria-label'] === '트리 레이아웃에서는 노트를 숨깁니다'));
    assert.ok(mind.contentEl.all().some(el => el.attrs['aria-label'] === '시작 태그 변경'));
    const mindStatus = mind.contentEl.all().find(el => el.classes.has('tag-ontology-status'))!;
    assert.equal((mindStatus as unknown as { textContent: string }).textContent, '가지를 탐색할 시작 태그를 선택하세요.');
  } finally {
    view.setLocale('en');
  }
});

test('2D fit and centerOn ignore overlay controls, center in full viewport, and respect popout win.devicePixelRatio', async () => {
  const t = await setup();
  // Add a fake open .graph-controls panel that would previously shrink the available width.
  const controls = t.contentEl.createDiv('graph-controls');
  controls.getBoundingClientRect = () => ({ left: 200, bottom: 500, width: 280 }) as ReturnType<Element['getBoundingClientRect']>;
  t.controller.attach();
  t.renderer.width = 800; t.renderer.height = 600;
  for (const node of t.renderer.nodes) { node.x = 100; node.y = -50; }
  t.win.devicePixelRatio = 2;

  t.click('Fit');
  // Full viewport center is (800 * 2 / 2, 600 * 2 / 2) = (800, 600); node bounds are (100, -50).
  const expectedScale = Math.min(1.4, 800 * 2 / 220, 600 * 2 / 220);
  assert.equal(t.renderer.scale, expectedScale);
  assert.deepEqual(t.renderer.pans.at(-1), [800 - 100 * expectedScale, 600 - -50 * expectedScale]);

  // centerOn uses popout window's devicePixelRatio=2 instead of global devicePixelRatio=1.
  t.controller.clickTag('ml', false);
  t.tick(250);
  t.tick(350);
  const scale = t.renderer.scale;
  assert.deepEqual(t.renderer.pans.at(-1), [800 - 100 * scale, 600 - -50 * scale]);
});

test('sidebar preserves scrollTop, skips redundant Home rebuilds, skips renders after unmount, and avoids Home flash on save', async () => {
  const t = await setup();
  const panel = t.sidebar.all().find(el => el.classes.has('tag-ontology-panel'))!;
  const initialFirstChild = panel.children[0]!;
  panel.scrollTop = 180;

  // Note-edit refresh (same dictionary, same settings) skips rebuilding Home DOM and keeps scrollTop.
  t.owner.model = new Ontology(t.owner.raw, [{ path: 'Note.md', tags: ['ml'] }]);
  t.controller.refresh(false);
  assert.equal(panel.children[0], initialFirstChild, 'Home DOM is reused when dictionary and color settings did not change');
  assert.equal(panel.scrollTop, 180, 'scrollTop is preserved');

  // Inspecting a tag preserves scrollTop when refreshed on the same tag, and resets on view switch.
  t.search('ml');
  assert.equal(panel.scrollTop, 0, 'navigating to a new tag starts at top');
  panel.scrollTop = 120;
  t.controller.renderPanel();
  assert.equal(panel.scrollTop, 120, 're-rendering the same tag preserves scrollTop');

  // Saving a new tag calls reload() before showSelection(), so Home never flashes between save and reload.
  const headingsDuringReload: string[] = [];
  const origReload = t.owner.reload;
  t.owner.reload = async () => {
    headingsDuringReload.push(heading(t) ?? '');
    await origReload();
  };
  t.click('New tag');
  type(field(t, 'Name'), 'brand-new');
  t.click('Add');
  await settle();
  assert.equal(heading(t), 'brand-new');
  assert.equal(headingsDuringReload.includes('Root tags (2)'), false, 'save does not flash Home before reload');

  // Unmounting (closing DictionaryView) prevents subsequent renders on detached panels.
  const childrenBeforeUnmount = panel.children.length;
  t.controller.unmount(t.sidebar);
  t.controller.renderPanel();
  assert.equal(panel.children.length, childrenBeforeUnmount);
});

test('2D Force and Tree layouts apply tagSizeMode and tagSizeBasis weights without modifying note weights', async () => {
  const t = await setup();
  const nodeOf = (id: string) => t.renderer.nodes.find(n => n.id === id);

  // Default (visible + tag+link) leaves node.weight untouched.
  assert.equal(nodeOf('#cs')?.weight, undefined);
  assert.equal(nodeOf('A.md')?.weight, undefined);

  // cumulative + link in Force: #cs gets both descendant notes (A.md, B.md), notes stay untouched, changed() fires.
  const changedBefore = t.renderer.changedCalls;
  t.owner.settings.tagSizeMode = 'cumulative';
  t.owner.settings.tagSizeBasis = 'link';
  t.controller.refresh();
  assert.equal(nodeOf('#cs')?.weight, 2);
  assert.equal(nodeOf('#sec')?.weight, 1);
  assert.equal(nodeOf('#loose')?.weight, 1);
  assert.equal(nodeOf('A.md')?.weight, undefined);
  assert.ok(t.renderer.changedCalls > changedBefore, 'custom weights trigger renderer.changed()');

  // Vertical tree forces showNotes=false, yet cumulative + link still computes note counts from base data.
  const changedBeforeTree = t.renderer.changedCalls;
  t.layout('Vertical tree');
  assert.equal(nodeOf('#cs')?.weight, 2);
  assert.equal(nodeOf('#sec')?.weight, 1);
  assert.ok(t.renderer.changedCalls > changedBeforeTree, 'tree layout triggers renderer.changed() for custom weights');

  // expanded + tag+link: collapsed #cs has 0 weight, expanding #cs grows it to 5 (3 descendants + 2 notes).
  t.layout('Force');
  t.owner.settings.tagSizeMode = 'expanded';
  t.owner.settings.tagSizeBasis = 'tag+link';
  t.controller.refresh();
  assert.equal(nodeOf('#cs')?.weight, 0);

  t.owner.settings.expanded = ['cs'];
  t.controller.refresh();
  assert.equal(nodeOf('#cs')?.weight, 5);
});

test('2D Focus fades note edges touching center when notes are unfocused, prevents collapsed direct+notes rollup leak, and applies noteLinkSize=false', async () => {
  const t = await setup({ focusMode: 'neighbors', expanded: [] });
  t.controller.attach();
  nodeClick(t, '#cs');

  const center = t.renderer.nodes.find(n => n.id === '#cs')!;
  const noteEdge = t.renderer.links.find(l => l.source.id === 'A.md' && l.target.id === '#cs')!;
  noteEdge.render();
  assert.notEqual(noteEdge.seen, center, 'note -> center edge must NOT draw as center when notes are unfocused');
  assert.notEqual(noteEdge.seen, null, 'note -> center edge must draw faded');

  // direct+notes when #cs is collapsed: A.md and B.md belong to #DL/#crypto, not #cs directly, so they must stay faded.
  t.owner.settings.focusMode = 'direct+notes';
  t.controller.refresh();
  const bright = () => {
    for (const n of t.renderer.nodes) n.render!();
    return t.renderer.nodes.filter(n => n.seen === null || n.seen === n).map(n => n.id).sort();
  };
  assert.deepEqual(bright(), ['#cs']);

  // noteLinkSize=true leaves note weight untouched; noteLinkSize=false sets note weight = 0 and leaves tag weight untouched.
  assert.equal(t.renderer.nodes.find(n => n.id === 'A.md')?.weight, undefined);
  const tagWeightBefore = t.renderer.nodes.find(n => n.id === '#cs')?.weight;
  assert.equal(tagWeightBefore, 3);
  const changedBefore = t.renderer.changedCalls;
  t.owner.settings.noteLinkSize = false;
  t.controller.refresh();
  assert.equal(t.renderer.nodes.find(n => n.id === 'A.md')?.weight, 0);
  assert.equal(t.renderer.nodes.find(n => n.id === 'B.md')?.weight, 0);
  assert.equal(t.renderer.nodes.find(n => n.id === 'C.md')?.weight, 0);
  assert.equal(t.renderer.nodes.find(n => n.id === '#cs')?.weight, tagWeightBefore);
  assert.ok(t.renderer.changedCalls > changedBefore);
});

test('reweight2d and repaint2d update weights and focus without calling renderer.setData(), and styleLinks keeps ordinary note links lightweight', async () => {
  const t = await setup({ focusMode: 'off', expanded: ['cs'], tagSizeMode: 'visible', tagSizeBasis: 'tag+link' });
  const origSetData = t.renderer.setData;
  t.renderer.setData = (data: NativeData) => {
    origSetData.call(t.renderer, data);
    for (const node of t.renderer.nodes) {
      if (node.id === '#cs') node.weight = 42;
      if (node.id === 'A.md') node.weight = 7;
    }
  };
  t.controller.attach();
  const nodeOf = (id: string) => t.renderer.nodes.find(n => n.id === id)!;
  assert.equal(nodeOf('#cs').weight, 42);
  assert.equal(nodeOf('A.md').weight, 7);

  let wrapperSetDataCalls = 0;
  const attachedSetData = t.renderer.setData;
  t.renderer.setData = (data: NativeData) => { wrapperSetDataCalls++; return attachedSetData.call(t.renderer, data); };

  const forwardedBefore = t.forwarded.length;
  const changedBefore = t.renderer.changedCalls;

  // reweight2d applies custom tag sizing and noteLinkSize=false without calling setData().
  t.owner.settings.tagSizeMode = 'cumulative';
  t.owner.settings.tagSizeBasis = 'link';
  t.owner.settings.noteLinkSize = false;
  t.controller.reweight2d();
  assert.equal(t.forwarded.length, forwardedBefore, 'reweight2d must not call original setData');
  assert.equal(wrapperSetDataCalls, 0, 'reweight2d must not call renderer.setData');
  assert.equal(nodeOf('#cs').weight, 2);
  assert.equal(nodeOf('A.md').weight, 0);
  assert.equal(t.renderer.changedCalls, changedBefore + 1);

  // Calling reweight2d again with unchanged weights must not call changed().
  t.controller.reweight2d();
  assert.equal(t.renderer.changedCalls, changedBefore + 1);

  // Returning to default tag sizing and noteLinkSize=true restores saved baseWeights.
  t.owner.settings.tagSizeMode = 'visible';
  t.owner.settings.tagSizeBasis = 'tag+link';
  t.owner.settings.noteLinkSize = true;
  t.controller.reweight2d();
  assert.equal(t.forwarded.length, forwardedBefore);
  assert.equal(wrapperSetDataCalls, 0);
  assert.equal(nodeOf('#cs').weight, 42, 'restores original tag baseWeight');
  assert.equal(nodeOf('A.md').weight, 7, 'restores original note baseWeight');
  assert.equal(t.renderer.changedCalls, changedBefore + 2);

  // Mindmap skips reweight2d without calling changed() or mutating mindmap weights.
  t.layout('Mind map');
  const forwardedMindmap = t.forwarded.length;
  const changedMindmap = t.renderer.changedCalls;
  t.owner.settings.tagSizeMode = 'cumulative';
  t.controller.reweight2d();
  assert.equal(t.forwarded.length, forwardedMindmap);
  assert.equal(t.renderer.changedCalls, changedMindmap);

  // Return to Force for repaint2d & styleLinks check.
  t.layout('Force');
  t.owner.settings.tagSizeMode = 'visible';
  t.owner.settings.tagSizeBasis = 'tag+link';
  t.controller.refresh();
  nodeClick(t, '#cs');
  const forwardedBeforeRepaint = t.forwarded.length;

  // repaint2d updates focusMode without calling setData().
  t.owner.settings.focusMode = 'direct+notes';
  t.controller.repaint2d();
  assert.equal(t.forwarded.length, forwardedBeforeRepaint, 'repaint2d must not call setData');
  const noteToNote = t.renderer.links.find(l => l.source.id === 'A.md' && l.target.id === 'B.md')!;
  const tagEdge = t.renderer.links.find(l => l.source.id === '#cs' && l.target.id === '#ml')!;

  // Ordinary note links keep user's fShowArrow untouched even when fShowArrow changes between renders.
  t.renderer.fShowArrow = false;
  noteToNote.render();
  assert.equal(noteToNote.arrows, false);
  t.renderer.fShowArrow = true;
  noteToNote.render();
  assert.equal(noteToNote.arrows, true);
  // Under direct+notes around #cs (collapsed except cs -> ml), A.md->B.md is faded while #cs->#ml is bright (#cs center).
  assert.notEqual(noteToNote.seen, null);
  assert.notEqual(noteToNote.seen, nodeOf('#cs'));
  tagEdge.render();
  assert.equal(tagEdge.seen, nodeOf('#cs'));

  // Transitioning a link from ordinary to ontology kind (e.g. expanding ml reveals #ml -> #DL) re-wraps properly.
  t.owner.settings.expanded = ['cs', 'ml'];
  t.controller.refresh();
  t.renderer.fShowArrow = false;
  const broaderEdge = t.renderer.links.find(l => l.source.id === '#ml' && l.target.id === '#DL')!;
  broaderEdge.render();
  assert.equal(broaderEdge.arrows, true, 'broader edge gets full ontology wrapper with arrow override');
});


test('core graph attachment is skipped when integrateCoreGraph is false and detached when turned off', async () => {
  const t = await setup({ integrateCoreGraph: false });
  t.controller.attach();
  assert.equal(t.contentEl.classes.has('tag-ontology-native'), false);

  t.owner.settings.integrateCoreGraph = true;
  t.controller.attach();
  assert.equal(t.contentEl.classes.has('tag-ontology-native'), true);

  t.owner.settings.integrateCoreGraph = false;
  t.controller.attach();
  assert.equal(t.contentEl.classes.has('tag-ontology-native'), false);
});
