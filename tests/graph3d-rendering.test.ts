import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { transform } from 'esbuild';
import { Ontology } from 'tag-ontology';
import * as view from 'tag-ontology/view';
import * as settings from '../src/settings.ts';
import * as controls3d from '../src/controls3d.ts';

interface FakeEl {
  classes: Set<string>;
  attrs: Record<string, string>;
  children: FakeEl[];
  hidden: boolean;
  textContent: string;
  doc: { body: object };
  events: Map<string, () => void>;
  isShown(): boolean;
  empty(): void;
  addClass(cls: string): void;
  toggleClass(cls: string, on: boolean): void;
  createDiv(cls?: string): FakeEl;
  createEl(tag: string, opts?: { cls?: string }): FakeEl;
  setAttribute(k: string, v: string): void;
  addEventListener(type: string, fn: () => void): void;
  all(): FakeEl[];
}

function fakeEl(shown: () => boolean, doc = { body: {} }): FakeEl {
  const el: FakeEl = {
    classes: new Set(),
    attrs: {},
    children: [],
    hidden: false,
    textContent: '',
    doc,
    events: new Map(),
    isShown: shown,
    empty() { this.children.length = 0; },
    addClass(cls: string) { for (const c of cls.split(/\s+/)) if (c) this.classes.add(c); },
    toggleClass(cls: string, on: boolean) { if (on) this.classes.add(cls); else this.classes.delete(cls); },
    createDiv(cls?: string) {
      const child = fakeEl(shown, doc);
      if (cls) child.addClass(cls);
      this.children.push(child);
      return child;
    },
    createEl(_tag: string, opts?: { cls?: string }) {
      const child = fakeEl(shown, doc);
      if (opts?.cls) child.addClass(opts.cls);
      this.children.push(child);
      return child;
    },
    setAttribute(k: string, v: string) { this.attrs[k] = v; },
    addEventListener(type: string, fn: () => void) { this.events.set(type, fn); },
    all() { return [this, ...this.children.flatMap(child => child.all())]; },
  };
  return el;
}

interface InnerCallbacks {
  onClickTag(tag: string, double: boolean): void;
  onOpenNote(path: string): void;
  onMoveChange?(): void;
  onStatusChange?(text: string): void;
}

interface PanelCallbacks {
  onPatch(patch: Record<string, unknown>): void;
  onSettingsPatch(patch: Record<string, unknown>): void;
}

async function loadGraph3D() {
  const code = await transform(readFileSync(new URL('../src/graph3d.ts', import.meta.url), 'utf8'), {
    loader: 'ts',
    format: 'esm',
    target: 'es2022',
  });
  let mutationCb: (() => void) | undefined;
  const context = createContext({
    MutationObserver: class {
      constructor(cb: () => void) { mutationCb = cb; }
      observe() {}
      disconnect() {}
    },
  });

  const calls = {
    updates: [] as {
      model: Ontology;
      base: view.NativeData;
      settings: settings.Settings;
      state: ReturnType<typeof controls3d.sharedGraphState>;
      theme: view.GraphThemeColors;
      font: string;
      selectedTag?: string | null;
      fitDelay?: number;
    }[],
    visible: [] as boolean[],
    selected: [] as (string | null)[],
    themeRefreshes: 0,
    localeRefreshes: 0,
    panelLocaleRefreshes: 0,
    panelSyncs: 0,
    panelDestroyed: 0,
    destroyed: 0,
    fitted: 0,
    focused: [] as string[],
    canRecenter: false,
    hasTag: (tag: string) => tag === 'root',
    callbacks: undefined as InnerCallbacks | undefined,
    panelCallbacks: undefined as PanelCallbacks | undefined,
  };

  class FakeForceGraph3DCanvas {
    constructor(_parent: unknown, cb: InnerCallbacks) { calls.callbacks = cb; }
    setVisible(v: boolean) { calls.visible.push(v); }
    update(input: (typeof calls.updates)[number]) { calls.updates.push(input); }
    setSelected(tag: string | null) { calls.selected.push(tag); }
    hasTag(tag: string) { return calls.hasTag(tag); }
    focusOn(tag: string) { calls.focused.push(tag); }
    fit() { calls.fitted++; }
    canRecenter() { return calls.canRecenter; }
    statusText() { return '3D ready'; }
    refreshTheme() { calls.themeRefreshes++; }
    refreshLocale() { calls.localeRefreshes++; }
    destroy() { calls.destroyed++; }
  }

  class FakeGraphControls {
    constructor(_root: unknown, _adapter: unknown, cb: PanelCallbacks) { calls.panelCallbacks = cb; }
    sync() { calls.panelSyncs++; }
    syncSettings() {}
    refreshLocale() { calls.panelLocaleRefreshes++; }
    destroy() { calls.panelDestroyed++; }
  }

  const theme: view.GraphThemeColors = {
    note: '#b8b8b8',
    tag: '#55c26a',
    attachment: '#b8b8b8',
    unresolved: '#888888',
    line: '#5a5a5a',
    text: '#dadada',
    background: '#1e1e1e',
    accent: '#8b6cef',
  };

  const module = new SourceTextModule(code.code, { context });
  await module.link(specifier => {
    const exports: Record<string, unknown> = specifier === 'obsidian' ? {
      Component: class { register() {} registerEvent() {} },
      ItemView: class {},
      setIcon(el: FakeEl, id: string) { el.attrs.icon = id; },
      setTooltip(el: FakeEl, label: string) { el.attrs['aria-label'] = label; },
    }
      : specifier === '@tag-ontology/ui/graph3d' ? { ForceGraph3DCanvas: FakeForceGraph3DCanvas }
      : specifier === '@tag-ontology/ui/controls' ? { GraphControls: FakeGraphControls }
      : specifier === '@tag-ontology/ui/adapter' ? { readDefaultGraphTheme: () => ({ colors: theme, font: 'sans-serif' }) }
      : specifier === './ui-adapter.ts' ? { createObsidianGraphAdapter: () => ({ readTheme: () => ({ colors: theme, font: 'Inter' }) }) }
      : specifier === './controls3d.ts' ? { ...controls3d }
      : specifier === './graph-modes.ts' ? { graphModeBar: () => () => {} }
      : specifier === './legend.ts' ? { renderDepthLegend: () => () => {} }
      : specifier === 'tag-ontology/view' ? { ...view }
      : {};
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [k, v] of Object.entries(exports)) this.setExport(k, v);
    }, { context });
  });
  await module.evaluate();

  const Graph3DCanvas = (module.namespace as unknown as {
    Graph3DCanvas: new(root: FakeEl, owner: object, leaf: object) => {
      open(): Promise<void>;
      setVisible(v: boolean): void;
      draw(op: string): void;
      paint(): void;
      has(tag: string): boolean;
      focusOn(tag: string): void;
      fit(): void;
      sync3d(change: controls3d.Sync3dChange): void;
      refreshLocale(): void;
      onunload(): void;
    };
  }).Graph3DCanvas;

  return { Graph3DCanvas, calls, triggerMutation: () => mutationCb?.() };
}

test('Graph3DCanvas delegates rendering, caching, fitDelay, and callbacks to @tag-ontology/ui/graph3d', async () => {
  const { Graph3DCanvas, calls } = await loadGraph3D();
  const model = new Ontology({ root: { description: '', broader: [] } }, [{ path: 'a.md', tags: ['root'] }]);
  const root = fakeEl(() => true);
  let graphDataCalls = 0;
  const events = { clicked: [] as [string, boolean][], opened: [] as string[], synced: [] as controls3d.Sync3dChange[], saved: 0 };
  const owner = {
    model,
    settings: { ...settings.DEFAULT_SETTINGS },
    saveStateSoon() { events.saved++; },
    graphData() { graphDataCalls++; return { nodes: {} }; },
    app: { workspace: { on: () => {} } },
    native: {
      selectedTag: 'root',
      link() {}, unlink() {}, collapseAll() {}, expandAll() {}, toggleFilter() {}, checkDictionary() {},
      clickTag(tag: string, dbl: boolean) { events.clicked.push([tag, dbl]); },
      openNote(path: string) { events.opened.push(path); },
      sync3d(_src: unknown, change: controls3d.Sync3dChange) { events.synced.push(change); },
    },
  };

  const canvas = new Graph3DCanvas(root, owner, {});
  canvas.setVisible(true);
  await canvas.open();

  assert.equal(graphDataCalls, 1);
  assert.equal(calls.updates.length, 1);
  assert.equal(calls.updates[0]!.fitDelay, 1500, 'initial render schedules 1500ms fit');
  assert.equal(calls.updates[0]!.font, 'Inter');

  canvas.draw('settings');
  assert.equal(graphDataCalls, 1, 'settings redraw reuses cached base graphData');
  assert.equal(calls.updates[1]!.fitDelay, undefined);

  canvas.draw('expand-all');
  assert.equal(calls.updates[2]!.fitDelay, 900, 'expand-all schedules 900ms fit');

  calls.panelCallbacks!.onPatch({ display: { nodeSize: 1.5 } });
  assert.equal(owner.settings.display3d.nodeSize, 1.5);
  assert.equal(events.saved, 1);
  assert.deepEqual(events.synced, ['nodeSize']);
  assert.equal(graphDataCalls, 1, 'display change does not rebuild base graphData');

  calls.panelCallbacks!.onPatch({ filters: { attachments: true } });
  assert.equal(graphDataCalls, 2, 'attachments filter change rebuilds base graphData');

  calls.callbacks!.onClickTag('root', true);
  calls.callbacks!.onOpenNote('a.md');
  assert.deepEqual(events.clicked, [['root', true]]);
  assert.deepEqual(events.opened, ['a.md']);
  assert.equal(canvas.has('root'), true);

  canvas.onunload();
  assert.equal(calls.destroyed, 1);
  assert.equal(calls.panelDestroyed, 1);
});

test('Graph3DCanvas defers hidden draw, sync3d, and recolor until visible, and updates recenter and locale', async () => {
  const { Graph3DCanvas, calls, triggerMutation } = await loadGraph3D();
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  let shown = true;
  const root = fakeEl(() => shown);
  let cssHandler: (() => void) | undefined;
  let graphDataCalls = 0;
  const owner = {
    model,
    settings: { ...settings.DEFAULT_SETTINGS },
    saveStateSoon() {},
    graphData() { graphDataCalls++; return { nodes: {} }; },
    app: { workspace: { on: (name: string, fn: () => void) => { if (name === 'css-change') cssHandler = fn; } } },
    native: {
      selectedTag: 'root',
      link() {}, unlink() {}, collapseAll() {}, expandAll() {}, toggleFilter() {}, checkDictionary() {},
      clickTag() {}, openNote() {}, sync3d() {},
    },
  };

  const canvas = new Graph3DCanvas(root, owner, {});
  canvas.setVisible(true);
  await canvas.open();
  assert.equal(calls.updates.length, 1);

  shown = false;
  canvas.setVisible(false);
  canvas.sync3d('nodeSize');
  canvas.draw('refresh');
  cssHandler?.();
  triggerMutation();
  assert.equal(calls.updates.length, 1, 'hidden 3D view defers sync3d and draw');
  assert.equal(calls.themeRefreshes, 0, 'hidden 3D view defers theme refresh');

  shown = true;
  canvas.setVisible(true);
  assert.equal(calls.updates.length, 2, 'returning to visible flushes a single coalesced draw');
  assert.equal(graphDataCalls, 2, 'queued refresh rebuilds base graphData on return');

  cssHandler?.();
  assert.equal(calls.themeRefreshes, 1);

  const recenter = root.all().find(el => el.classes.has('tag-ontology-recenter'))!;
  assert.equal(recenter.hidden, true);
  calls.canRecenter = true;
  calls.callbacks!.onMoveChange?.();
  assert.equal(recenter.hidden, false);
  recenter.children[0]!.events.get('click')?.();
  assert.deepEqual(calls.focused, ['root']);

  canvas.refreshLocale();
  assert.equal(calls.localeRefreshes, 1);
  assert.equal(calls.panelLocaleRefreshes, 1);
});
