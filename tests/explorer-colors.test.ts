import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { transform } from 'esbuild';
import { Ontology } from 'tag-ontology';
import * as settings from '../src/settings.ts';
import * as card from '../src/explorer-card.ts';
import * as layout from '../src/explorer-layout.ts';
import * as i18n from '../src/i18n/index.ts';
import { hierarchyColor, PALETTE } from '../src/colors.ts';

async function loadExplorer(over: { card?: Partial<typeof card>; layout?: Partial<typeof layout>; cytoscape?: (opts: object) => object; loadCytoscape?: () => Promise<(opts: object) => object>; onMenu?: (items: { title: string; action: () => void }[]) => void } = {}) {
  const code = await transform(readFileSync(new URL('../src/explorer.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm', target: 'es2022' });
  const context = createContext({
    createEl: () => ({ getContext: () => ({ fillRect() {}, measureText: () => ({ width: 20 }) }) }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
  });
  class TFileStub { path = ''; stat = { mtime: Date.now() }; }
  class MenuStub {
    items: { title: string; action: () => void }[] = [];
    addItem(fn: (item: { setTitle(t: string): unknown; setIcon(): unknown; onClick(cb: () => void): unknown }) => void) {
      let title = '', action = () => {};
      const item = {
        setTitle(t: string) { title = t; return item; },
        setIcon() { return item; },
        onClick(cb: () => void) { action = cb; return item; },
      };
      fn(item);
      this.items.push({ title, action });
      return this;
    }
    addSeparator() { return this; }
    showAtMouseEvent() { over.onMenu?.(this.items); }
  }
  const cyFactory = over.cytoscape ?? (() => ({}));
  const module = new SourceTextModule(code.code, {
    context,
    importModuleDynamically: async () => {
      const fn = over.loadCytoscape ? await over.loadCytoscape() : cyFactory;
      const m = new SyntheticModule(['default'], function () { this.setExport('default', fn); }, { context });
      await m.link(() => { throw new Error('unexpected'); }); await m.evaluate(); return m;
    },
  });
  await module.link(specifier => {
    const exports: Record<string, unknown> = specifier === 'obsidian' ? {
      Component: class { register() {} registerEvent() {} registerDomEvent(el: { addEventListener?: (t: string, f: () => void) => void }, t: string, f: () => void) { el.addEventListener?.(t, f); } },
      ItemView: class {}, Menu: MenuStub, TFile: TFileStub,
      setIcon(el: { attrs?: Record<string, string> }, id: string) { if (el.attrs) el.attrs.icon = id; },
      setTooltip(el: { attrs?: Record<string, string> }, label: string) { if (el.attrs) el.attrs['aria-label'] = label; },
    }
      : specifier === './graph-modes.ts' ? { graphModeBar() { return () => {}; } }
      : specifier === './legend.ts' ? { renderDepthLegend() {} } : specifier === './settings.ts' ? { ...settings }
      : specifier === './explorer-card.ts' ? { ...card, ...over.card }
      : specifier === './explorer-layout.ts' ? { ...layout, ...over.layout }
      : specifier === './i18n/index.ts' ? { ...i18n }
      : { TagSuggest: class {} };
    return new SyntheticModule(Object.keys(exports), function () { for (const [key, value] of Object.entries(exports)) this.setExport(key, value); }, { context });
  });
  await module.evaluate();
  return { TFile: TFileStub, View: (module.namespace as unknown as {
    ExplorerCanvas: new(root: object, owner: object, leaf: object) => {
      cy?: object;
      open(): Promise<void>; focusOn(tag: string): void; fit(): void; paint(): void; onunload(): void;
      tagCard(tag: string): card.Card;
      chip(parent: object, text: string, tag: string): void;
      size(c: card.Card): layout.Size;
      addNode(id: string, c: card.Card, data: Record<string, unknown>, position: layout.Point): unknown;
      draw(operation: string): void;
      readTheme(): void; style(): unknown; changed(): void; refreshLocale(): void;
    };
  }).ExplorerCanvas };
}

test('explorer uses the chosen color mode, with facet colors only in Obsidian default mode', async () => {
  const { View } = await loadExplorer();
  const model = new Ontology({ root: { description: '', broader: [], facet: 'language' } }, []);
  const owner = { model, settings: { ...settings.DEFAULT_SETTINGS }, tagColor(tag: string) {
    return this.settings.hierarchyColors ? hierarchyColor(model, tag, this.settings.hierarchyPalette)! : '#123456';
  } };
  const view = new View({}, owner, {});
  const chipColor = () => {
    const css: Record<string, string> = {};
    view.chip({ createEl: () => ({ setCssProps: (props: Record<string, string>) => Object.assign(css, props), addEventListener() {} }) }, '#root', 'root');
    return css['--tag-ontology-tags'];
  };
  assert.equal(chipColor(), undefined, 'default mode inherits the graph tag color');
  assert.equal(view.tagCard('root').color, '#4ea1ff');
  owner.settings.customColors = true;
  assert.equal(chipColor(), '#123456');
  assert.equal(view.tagCard('root').color, '#123456');
  owner.settings.hierarchyColors = true;
  assert.equal(view.tagCard('root').color, PALETTE[0]);
  assert.equal(chipColor(), PALETTE[0]);
  owner.settings.customColors = false;
  assert.equal(chipColor(), undefined, 'switching back does not retain a custom color');
});

test('explorer caches facet colors per model and computes card height without building SVG', async () => {
  let facetCalls = 0, imageCalls = 0;
  const { View } = await loadExplorer({
    layout: { facetColors: facets => { facetCalls++; return layout.facetColors(facets); } },
    card: { cardImage: (c, theme, measure) => { imageCalls++; return card.cardImage(c, theme, measure); } },
  });
  const first = new Ontology({ root: { description: '', broader: [], facet: 'a' }, leaf: { description: '', broader: ['root'], facet: 'b' } }, []);
  const owner = { model: first, settings: { ...settings.DEFAULT_SETTINGS, customColors: true }, tagColor: () => '#123456' };
  const customView = new View({}, owner, {});
  customView.tagCard('root');
  assert.equal(facetCalls, 0, 'custom colors skip facet color indexing');

  owner.settings.customColors = false;
  const view = new View({}, owner, {});
  const rootCard = view.tagCard('root');
  view.tagCard('leaf');
  assert.equal(facetCalls, 1, 'facet colors are indexed once per ontology model');

  owner.model = new Ontology({ root: { description: '', broader: [], facet: 'c' } }, []);
  view.tagCard('root');
  assert.equal(facetCalls, 2, 'replacing the model invalidates cached facet colors');

  const size = view.size(rootCard);
  assert.equal(size.w, 230); assert.equal(size.h, 120);
  assert.equal(imageCalls, 0, 'size() reads cardHeight without generating SVG');

  let added = 0;
  view.cy = { add: () => { added++; return {}; } };
  view.addNode('tag:root', rootCard, { type: 'tag', tag: 'root' }, { x: 0, y: 0 });
  assert.equal(added, 1);
  assert.equal(imageCalls, 1, 'addNode() generates SVG once');

  let restyled = 0;
  view.cy = {
    nodes: (sel?: string) => sel ? [] : { forEach() {} },
    edges: () => ({ filter: () => ({ remove() {} }) }),
    style: () => { restyled++; },
  };
  view.readTheme = () => {};
  view.draw('settings');
  assert.equal(restyled, 1, 'explorer redraws colors when settings change');
});

test('explorer recenter tracks selection, pan/zoom, fit, tap, and clear canvas', async () => {
  class El {
    children: El[] = []; classes = new Set<string>(); attrs: Record<string, string> = {}; hidden = false; text = '';
    events = new Map<string, ((e?: unknown) => void)[]>();
    doc = { body: {} };
    createDiv(options: string | { cls?: string; text?: string } = '') {
      const child = new El(), cls = typeof options === 'string' ? options : options.cls ?? '';
      for (const c of cls.split(' ')) if (c) child.classes.add(c);
      this.children.push(child); return child;
    }
    createEl(_tag: string, opts?: { cls?: string; text?: string }) { return this.createDiv(opts?.cls); }
    setText(t: string) { this.text = t; }
    setAttribute(k: string, v: string) { this.attrs[k] = v; }
    setCssProps() {}
    querySelectorAll() { return []; } querySelector() { return null; }
    addClass(cls: string) { this.classes.add(cls); } removeClass(cls: string) { this.classes.delete(cls); }
    toggleClass(cls: string, on: boolean) { if (on) this.classes.add(cls); else this.classes.delete(cls); }
    empty() { this.children = []; } isShown() { return true; }
    addEventListener(type: string, fn: (e?: unknown) => void) { const list = this.events.get(type) ?? []; list.push(fn); this.events.set(type, list); }
    all(): El[] { return [this, ...this.children.flatMap(c => c.all())]; }
  }
  const nodes = new Map<string, { data: Record<string, unknown>; pos: { x: number; y: number }; selected: boolean }>();
  const handlers: { event: string; selector?: string; fn: (e?: unknown) => void }[] = [];
  interface NodeStub {
    empty(): boolean; nonempty(): boolean; id(): string;
    data(k?: string | Record<string, unknown>): unknown; position(): { x: number; y: number };
    selected(): boolean; select(): NodeStub; unselect(): NodeStub;
    forEach(fn: (item: NodeStub) => void): void; remove(): void;
  }
  const wrap = (id?: string): NodeStub => {
    const entry = id ? nodes.get(id) : undefined;
    return {
      empty: () => !entry, nonempty: () => !!entry, id: () => id ?? '',
      data: (k?: string | Record<string, unknown>) => k && typeof k === 'object' ? (entry && Object.assign(entry.data, k), entry?.data) : k ? entry?.data[k] : entry?.data,
      position: () => entry?.pos ?? { x: 0, y: 0 },
      selected: () => !!entry?.selected,
      select() { if (entry) entry.selected = true; return this; },
      unselect() { if (entry) entry.selected = false; return this; },
      forEach(fn: (item: NodeStub) => void) { for (const key of nodes.keys()) fn(wrap(key)); },
      remove() { if (id) nodes.delete(id); },
    };
  };
  let animates = 0;
  const fakeCy = {
    width: () => 800,
    on(event: string, arg2: string | ((e?: unknown) => void), arg3?: (e?: unknown) => void) {
      for (const e of event.split(' ')) handlers.push({ event: e, selector: typeof arg2 === 'string' ? arg2 : undefined, fn: typeof arg2 === 'string' ? arg3! : arg2 });
    },
    getElementById: (id: string) => wrap(id),
    nodes: (sel?: string) => {
      const list = [...nodes.keys()].filter(id => !sel || (sel === '[type="group"]' ? id.startsWith('group:') : true)).map(wrap);
      return Object.assign(list, {
        empty: () => list.length === 0, nonempty: () => list.length > 0,
      });
    },
    edges: () => ({ filter: () => ({ remove() {} }), remove() {} }),
    elements: () => ({
      unselect() { for (const n of nodes.values()) n.selected = false; },
      remove() { nodes.clear(); },
    }),
    add(spec: { group: string; data: Record<string, unknown>; position: { x: number; y: number } }) {
      const id = String(spec.data.id);
      nodes.set(id, { data: spec.data, pos: spec.position, selected: false });
      return wrap(id);
    },
    zoom() { handlers.filter(h => h.event === 'zoom').forEach(h => h.fn()); },
    center() { handlers.filter(h => h.event === 'pan').forEach(h => h.fn()); },
    animate(_spec: unknown, opts?: { complete?: () => void }) {
      animates++;
      handlers.filter(h => h.event === 'pan').forEach(h => h.fn());
      opts?.complete?.();
    },
    style() {}, resize() {}, destroy() {},
  };
  const model = new Ontology({ a: { description: '', broader: [] }, b: { description: '', broader: [] } }, []);
  const owner = {
    model, settings: { ...settings.DEFAULT_SETTINGS },
    native: {
      selectedTag: undefined as string | undefined,
      explorer: undefined as unknown,
      renderPanel() {}, link() {}, unlink() {},
      clickTag(tag: string) { this.selectedTag = tag; },
    },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} }, vault: { on: () => () => {}, getAbstractFileByPath: () => null }, metadataCache: { on: () => () => {} } },
  };
  const { View } = await loadExplorer({ cytoscape: () => fakeCy });
  const root = new El(), view = new View(root, owner, {});
  await view.open();
  const recenter = root.all().find(el => el.classes.has('tag-ontology-recenter'))!;
  const recenterBtn = root.all().find(el => el.attrs['aria-label'] === 'Center on selected tag')!;
  const fitBtn = root.all().find(el => el.attrs['aria-label'] === 'Fit')!;
  const clearBtn = root.all().find(el => el.attrs['aria-label'] === 'Clear canvas')!;
  const emitPan = () => handlers.filter(h => h.event === 'pan' && !h.selector).forEach(h => h.fn());
  const emitTap = (tag: string) => handlers.find(h => h.event === 'tap' && h.selector === 'node[type="tag"]')!.fn({ target: wrap('tag:' + tag) });

  assert.equal(recenter.hidden, true, 'hidden before any tag card is on canvas');

  owner.native.selectedTag = 'a';
  view.paint();
  assert.equal(recenter.hidden, true, 'stays hidden while selected tag has no card on canvas');

  view.focusOn('a');
  assert.equal(recenter.hidden, true, 'adding and centering hides recenter');

  emitPan();
  assert.equal(recenter.hidden, false, 'panning away shows recenter');

  recenterBtn.events.get('click')![0]();
  assert.equal(recenter.hidden, true, 'clicking recenter animates back without re-showing button');

  fitBtn.events.get('click')![0]();
  assert.equal(recenter.hidden, false, 'Fit marks viewport moved and shows recenter');

  view.focusOn('b');
  emitTap('b');
  assert.equal(recenter.hidden, true, 'tapping an already-centered tag keeps recenter hidden');

  emitTap('a');
  assert.equal(recenter.hidden, false, 'tapping another off-center tag does not hide recenter');

  recenterBtn.events.get('click')![0]();
  assert.equal(recenter.hidden, true, 'centering on tapped tag hides recenter');

  handlers.filter(h => h.event === 'zoom' && !h.selector).forEach(h => h.fn());
  assert.equal(recenter.hidden, false, 'zooming shows recenter');

  const before = animates;
  view.fit();
  assert.equal(animates, before + 1, 'public fit() frames populated Explorer canvas');

  clearBtn.events.get('click')![0]();
  assert.equal(recenter.hidden, true, 'Clear canvas removes cards and hides recenter');
  view.fit();
  assert.equal(animates, before + 1, 'fit() skips empty Explorer canvas');

  try {
    view.focusOn('a');
    const cardBefore = fakeCy.getElementById('tag:a').data('img');
    i18n.setLocale('ko');
    (view as unknown as { refreshLocale(): void }).refreshLocale();
    assert.notEqual(fakeCy.getElementById('tag:a').data('img'), cardBefore, 'refreshLocale redraws mounted cards');
    assert.equal(recenterBtn.attrs['aria-label'], '선택한 태그로 가운데 이동');
    assert.equal(fitBtn.attrs['aria-label'], '화면에 맞추기');
    assert.equal(clearBtn.attrs['aria-label'], '캔버스 비우기');
    const start = root.all().find(el => el.classes.has('tag-ontology-explorer-start'))!;
    assert.ok(start.all().some(el => el.text === '어디서 시작할까요?'));
    const status = root.all().find(el => el.classes.has('tag-ontology-status')) as unknown as { textContent: string };
    assert.equal(status.textContent, '태그 1개 · 노트 1개 · 그룹 0개');
    assert.deepEqual(JSON.parse(JSON.stringify(view.tagCard('a').rows)), [['직접 연결 노트', '0'], ['하위 태그 포함', '0'], ['하위 태그', '0']]);
  } finally {
    i18n.setLocale('en');
  }
  view.onunload();
});

test('explorer links early before cytoscape loads and localizes note/group cards, relative times, and context menus on refreshLocale', async () => {
  class El {
    children: El[] = []; classes = new Set<string>(); attrs: Record<string, string> = {}; hidden = false; text = '';
    events = new Map<string, ((e?: unknown) => void)[]>();
    doc = { body: { style: '' } };
    createDiv(options: string | { cls?: string; text?: string } = '') {
      const child = new El(), cls = typeof options === 'string' ? options : options.cls ?? '';
      for (const c of cls.split(' ')) if (c) child.classes.add(c);
      if (typeof options === 'object' && options.text !== undefined) child.text = options.text;
      this.children.push(child); return child;
    }
    createEl(_tag: string, opts?: { cls?: string; text?: string }) { return this.createDiv(opts ?? {}); }
    setText(t: string) { this.text = t; }
    setAttribute(k: string, v: string) { this.attrs[k] = v; }
    setCssProps() {}
    querySelectorAll() { return []; } querySelector() { return null; }
    addClass(cls: string) { this.classes.add(cls); } removeClass(cls: string) { this.classes.delete(cls); }
    toggleClass(cls: string, on: boolean) { if (on) this.classes.add(cls); else this.classes.delete(cls); }
    empty() { this.children = []; } isShown() { return true; }
    addEventListener(type: string, fn: (e?: unknown) => void) { const list = this.events.get(type) ?? []; list.push(fn); this.events.set(type, list); }
    all(): El[] { return [this, ...this.children.flatMap(c => c.all())]; }
  }
  const nodes = new Map<string, { data: Record<string, unknown>; pos: { x: number; y: number }; selected: boolean }>();
  const handlers: { event: string; selector?: string; fn: (e?: unknown) => void }[] = [];
  const menus: { title: string; action: () => void }[][] = [];
  interface ColStub { empty(): boolean; boundingBox(): { x1: number; y1: number; x2: number; y2: number }; union(other: { id?: () => string }): ColStub }
  interface NodeStub extends ColStub {
    nonempty(): boolean; id(): string;
    data(k?: string | Record<string, unknown>): unknown; position(): { x: number; y: number };
    selected(): boolean; select(): NodeStub; unselect(): NodeStub;
    forEach(fn: (item: NodeStub) => void): void; remove(): void;
  }
  const makeCol = (ids: string[]): ColStub => ({
    empty: () => ids.length === 0,
    boundingBox: () => ({ x1: 0, y1: 0, x2: 10, y2: 10 }),
    union: (other: { id?: () => string }) => makeCol(other.id ? [...ids, other.id()] : ids),
  });
  const wrap = (id?: string): NodeStub => {
    const entry = id ? nodes.get(id) : undefined;
    return {
      empty: () => !entry, nonempty: () => !!entry, id: () => id ?? '',
      data: (k?: string | Record<string, unknown>) => k && typeof k === 'object' ? (entry && Object.assign(entry.data, k), entry?.data) : k ? entry?.data[k] : entry?.data,
      position: () => entry?.pos ?? { x: 0, y: 0 },
      selected: () => !!entry?.selected,
      select() { if (entry) entry.selected = true; return this; },
      unselect() { if (entry) entry.selected = false; return this; },
      forEach(fn: (item: NodeStub) => void) { for (const key of nodes.keys()) fn(wrap(key)); },
      remove() { if (id) nodes.delete(id); },
      boundingBox: () => ({ x1: 0, y1: 0, x2: 10, y2: 10 }),
      union: (other: { id?: () => string }) => makeCol([id ?? '', ...(other.id ? [other.id()] : [])]),
    };
  };
  const fakeCy = {
    width: () => 800,
    extent: () => ({ x1: -100, y1: -100, x2: 900, y2: 700 }),
    collection: () => makeCol([]),
    on(event: string, arg2: string | ((e?: unknown) => void), arg3?: (e?: unknown) => void) {
      for (const e of event.split(' ')) handlers.push({ event: e, selector: typeof arg2 === 'string' ? arg2 : undefined, fn: typeof arg2 === 'string' ? arg3! : arg2 });
    },
    getElementById: (id: string) => wrap(id),
    nodes: (sel?: string) => {
      const prefix = sel === '[type="group"]' ? 'group:' : sel === '[type="note"]' ? 'note:' : sel === '[type="tag"]' ? 'tag:' : '';
      const list = [...nodes.keys()].filter(id => !prefix || id.startsWith(prefix)).map(wrap);
      return Object.assign(list, { empty: () => list.length === 0, nonempty: () => list.length > 0 });
    },
    edges: () => ({ filter: () => ({ remove() {} }), remove() {} }),
    elements: () => ({ unselect() { for (const n of nodes.values()) n.selected = false; }, remove() { nodes.clear(); } }),
    add(spec: { group: string; data: Record<string, unknown>; position: { x: number; y: number } }) {
      const id = String(spec.data.id);
      nodes.set(id, { data: spec.data, pos: spec.position, selected: false });
      return wrap(id);
    },
    zoom() { handlers.filter(h => h.event === 'zoom').forEach(h => h.fn()); },
    center() {}, animate() {}, style() {}, resize() {}, destroy() {},
  };
  let resolveCy!: (fn: (opts: object) => object) => void;
  const { TFile, View } = await loadExplorer({
    loadCytoscape: () => new Promise(res => { resolveCy = res; }),
    onMenu: items => menus.push(items),
  });
  const recentMtime = Date.now() - 2 * 864e5;
  const linked = new Set<object>();
  const model = new Ontology(
    { a: { description: '', broader: [], related: ['c'] }, b: { description: '', broader: [] }, c: { description: '', broader: ['a'] } },
    [{ path: 'notes/alpha.md', tags: ['a'] }, ...Array.from({ length: 16 }, (_, i) => ({ path: `notes/b${i}.md`, tags: ['b'] }))],
  );
  const owner = {
    model, settings: { ...settings.DEFAULT_SETTINGS },
    native: { selectedTag: undefined, explorer: undefined, renderPanel() {}, link(v: object) { linked.add(v); }, unlink(v: object) { linked.delete(v); }, clickTag() {} },
    tagColor: () => '#123456',
    app: {
      workspace: { on: () => () => {} },
      vault: { on: () => () => {}, getAbstractFileByPath: (p: string) => Object.assign(new TFile(), { path: p, stat: { mtime: recentMtime } }) },
      metadataCache: { on: () => () => {} },
    },
  };
  const root = new El(), view = new View(root, owner, {});
  const opening = view.open();
  await Promise.resolve();
  try {
    // Linked synchronously before dynamic cytoscape import resolves; early refreshLocale still translates start screen + buttons.
    assert.equal(linked.has(view), true);
    i18n.setLocale('ko');
    view.refreshLocale();
    assert.ok(root.all().some(el => el.attrs['aria-label'] === '화면에 맞추기'));
    assert.ok(root.all().some(el => el.text === '어디서 시작할까요?'));

    i18n.setLocale('en');
    view.refreshLocale();
    resolveCy(() => fakeCy);
    await opening;

    view.focusOn('a');
    view.focusOn('b');
    const cxt = (selector: string, id: string) => handlers.find(h => h.event === 'cxttap' && h.selector === selector)!.fn({ target: wrap(id) });
    cxt('node[type="tag"]', 'tag:a');
    menus.at(-1)!.find(item => item.title === 'Show notes (1)')!.action();
    cxt('node[type="tag"]', 'tag:b');
    menus.at(-1)!.find(item => item.title === 'Show notes (16)')!.action();

    const noteSvgBefore = decodeURIComponent(String(fakeCy.getElementById('note:notes/alpha.md').data('img')));
    const groupSvgBefore = decodeURIComponent(String(fakeCy.getElementById('group:b').data('img')));
    assert.match(noteSvgBefore, /Modified/);
    assert.match(groupSvgBefore, /16 notes/);

    i18n.setLocale('ko');
    view.refreshLocale();

    const noteSvgAfter = decodeURIComponent(String(fakeCy.getElementById('note:notes/alpha.md').data('img')));
    const groupSvgAfter = decodeURIComponent(String(fakeCy.getElementById('group:b').data('img')));
    assert.match(noteSvgAfter, /notes · 노트/);
    assert.match(noteSvgAfter, /수정됨/);
    assert.match(noteSvgAfter, /2일 전/);
    assert.match(groupSvgAfter, /노트 16개/);
    assert.match(groupSvgAfter, /#b · 그룹/);
    assert.match(groupSvgAfter, /최신 노트/);
    assert.equal((root.all().find(el => el.classes.has('tag-ontology-status')) as unknown as { textContent: string }).textContent, '태그 2개 · 노트 1개 · 그룹 1개');

    cxt('node[type="tag"]', 'tag:a');
    assert.deepEqual(JSON.parse(JSON.stringify(menus.at(-1)!.map(i => i.title))), ['하위 태그 펼치기 (1)', '연관 태그 펼치기 (1)', '캔버스에서 제거']);
    cxt('node[type="note"]', 'note:notes/alpha.md');
    assert.deepEqual(JSON.parse(JSON.stringify(menus.at(-1)!.map(i => i.title))), ['노트 열기', '캔버스에서 제거']);
    cxt('node[type="group"]', 'group:b');
    assert.deepEqual(JSON.parse(JSON.stringify(menus.at(-1)!.map(i => i.title))), ['최신 10개 꺼내기', '캔버스에서 제거']);
  } finally {
    i18n.setLocale('en');
    view.onunload();
  }
});

test('explorer defers hidden draw/recolor until visible and skips unchanged theme mutations', async () => {
  class El {
    children: El[] = []; classes = new Set<string>(); attrs: Record<string, string> = {}; hidden = false; text = '';
    events = new Map<string, ((e?: unknown) => void)[]>();
    doc = { body: {} };
    createDiv(options: string | { cls?: string; text?: string } = '') {
      const child = new El(), cls = typeof options === 'string' ? options : options.cls ?? '';
      for (const c of cls.split(' ')) if (c) child.classes.add(c);
      this.children.push(child); return child;
    }
    createEl(_tag: string, opts?: { cls?: string; text?: string }) { return this.createDiv(opts?.cls); }
    setText(t: string) { this.text = t; }
    setAttribute(k: string, v: string) { this.attrs[k] = v; }
    setCssProps() {}
    querySelectorAll() { return []; } querySelector() { return null; }
    addClass(cls: string) { this.classes.add(cls); } removeClass(cls: string) { this.classes.delete(cls); }
    toggleClass(cls: string, on: boolean) { if (on) this.classes.add(cls); else this.classes.delete(cls); }
    empty() { this.children = []; } isShown() { return true; }
    addEventListener(type: string, fn: (e?: unknown) => void) { const list = this.events.get(type) ?? []; list.push(fn); this.events.set(type, list); }
  }
  let styleCalls = 0;
  let cssTrigger = () => {};
  const fakeCy = {
    width: () => 800,
    on() {},
    getElementById: () => ({ empty: () => true, nonempty: () => false, data: () => ({}), remove() {} }),
    nodes: () => Object.assign([], { empty: () => true, nonempty: () => false, forEach() {} }),
    edges: () => ({ filter: () => ({ remove() {} }), remove() {} }),
    elements: () => ({ unselect() {}, remove() {} }),
    style() { styleCalls++; }, resize() {}, destroy() {},
  };
  const { View } = await loadExplorer({ cytoscape: () => fakeCy });
  const model = new Ontology({ a: { description: '', broader: [] } }, []);
  const owner = {
    model, settings: { ...settings.DEFAULT_SETTINGS },
    native: { selectedTag: undefined, explorer: undefined, renderPanel() {}, link() {}, unlink() {} },
    tagColor: () => '#123456',
    app: {
      workspace: { on: (_ev: string, fn: () => void) => { cssTrigger = fn; return () => {}; } },
      vault: { on: () => () => {}, getAbstractFileByPath: () => null },
    },
  };
  const view = new View(new El(), owner, {}) as InstanceType<typeof View> & { setVisible(v: boolean): void };
  view.setVisible(true);
  await view.open();
  styleCalls = 0;

  // Unchanged theme colors/font do not trigger cy.style() or SVG redraws.
  cssTrigger();
  assert.equal(styleCalls, 0, 'recolor skips redraw when CSS theme values are unchanged');

  // Hidden draw('refresh') defers until setVisible(true).
  view.setVisible(false);
  view.draw('refresh');
  assert.equal(styleCalls, 0, 'hidden explorer defers draw until visible');
  view.setVisible(true);
  assert.equal(styleCalls, 1, 'becoming visible flushes deferred draw');
  view.onunload();
});
