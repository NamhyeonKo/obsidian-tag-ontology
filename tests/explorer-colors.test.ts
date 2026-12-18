import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { transform } from 'esbuild';
import { Ontology } from 'tag-ontology';
import * as settings from '../src/settings.ts';
import * as view from 'tag-ontology/view';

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
  onClickTag(tag: string): void;
  onShowNote(path: string): void;
  onOpenNote(path: string): void;
  onShowGroup(tag: string, notes: view.DatedNote[]): void;
  onGroupsChange?(groups: Record<string, view.DatedNote[]>): void;
  onStatusChange?(text: string): void;
  onMoveChange?(): void;
}

async function loadExplorer() {
  const code = await transform(readFileSync(new URL('../src/explorer.ts', import.meta.url), 'utf8'), {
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
    updates: [] as { sourceKey: string; model: Ontology; documents: readonly view.DatedNote[]; settings: settings.Settings; fallbackAccent?: string }[],
    selected: [] as (string | null)[],
    visible: [] as boolean[],
    recolored: 0,
    localeRefreshes: 0,
    cleared: 0,
    fitted: 0,
    destroyed: 0,
    centered: [] as string[],
    added: [] as string[],
    renamedTags: [] as [string, string][],
    renamedNotes: [] as [string, string][],
    takenOut: [] as [string, readonly string[]][],
    canRecenter: false,
    callbacks: undefined as InnerCallbacks | undefined,
  };

  class FakeExplorerGraphCanvas {
    constructor(_parent: unknown, _adapter: unknown, cb: InnerCallbacks) {
      calls.callbacks = cb;
    }
    setVisible(v: boolean) { calls.visible.push(v); }
    update(input: (typeof calls.updates)[number]) { calls.updates.push(input); }
    setSelected(tag: string | null) { calls.selected.push(tag); }
    addTag(tag: string) { calls.added.push(tag); }
    fit() { calls.fitted++; }
    centerOn(tag: string) { calls.centered.push(tag); }
    clearCanvas() { calls.cleared++; }
    renameTag(from: string, to: string) { calls.renamedTags.push([from, to]); }
    renameNote(from: string, to: string) { calls.renamedNotes.push([from, to]); }
    groupNotes(tag: string) { return tag === 'g' ? [{ path: 'a.md', mtime: 10 }] : undefined; }
    takeOut(tag: string, paths: readonly string[]) { calls.takenOut.push([tag, paths]); }
    refreshTheme() { calls.recolored++; }
    refreshLocale() { calls.localeRefreshes++; }
    canRecenter() { return calls.canRecenter; }
    statusText() { return '0 tags'; }
    destroy() { calls.destroyed++; }
  }

  let legendCalls = 0;
  let syncModesCalls = 0;

  const module = new SourceTextModule(code.code, { context });
  await module.link(specifier => {
    const exports: Record<string, unknown> = specifier === 'obsidian' ? {
      Component: class { register() {} registerEvent() {} },
      ItemView: class {},
      setIcon(el: FakeEl, id: string) { el.attrs.icon = id; },
      setTooltip(el: FakeEl, label: string) { el.attrs['aria-label'] = label; },
    }
      : specifier === '@tag-ontology/ui/explorer' ? { ExplorerGraphCanvas: FakeExplorerGraphCanvas }
      : specifier === './ui-adapter.ts' ? { createObsidianGraphAdapter: () => ({}) }
      : specifier === './graph-modes.ts' ? { graphModeBar: () => () => { syncModesCalls++; } }
      : specifier === './legend.ts' ? { renderDepthLegend: () => { legendCalls++; return () => {}; } }
      : specifier === 'tag-ontology/view' ? { ...view }
      : {};
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [k, v] of Object.entries(exports)) this.setExport(k, v);
    }, { context });
  });
  await module.evaluate();

  const ExplorerCanvas = (module.namespace as unknown as {
    ExplorerCanvas: new(root: FakeEl, owner: object, leaf: object) => {
      open(): Promise<void>;
      setVisible(v: boolean): void;
      onResize(): void;
      draw(op: string): void;
      paint(): void;
      refreshLocale(): void;
      has(tag: string): boolean;
      focusOn(tag: string): void;
      fit(): void;
      renamed(from: string, to: string): void;
      groupNotes(tag: string): view.DatedNote[] | undefined;
      takeOut(tag: string, paths: string[]): void;
      onunload(): void;
    };
  }).ExplorerCanvas;

  return {
    ExplorerCanvas,
    calls,
    triggerMutation: () => mutationCb?.(),
    counts: () => ({ legendCalls, syncModesCalls }),
  };
}

test('explorer delegates rendering, documents, rename, and callbacks to @tag-ontology/ui/explorer', async () => {
  const { ExplorerCanvas, calls } = await loadExplorer();
  const model = new Ontology({ root: { description: '', broader: [] } }, [{ path: 'a.md', tags: ['root'] }]);
  const shown = true;
  const root = fakeEl(() => shown);
  const events = { clicked: [] as string[], opened: [] as string[], shownNotes: [] as string[], renamed: [] as [string, string][], panels: 0, linked: 0, unlinked: 0 };
  let renameHandler: ((file: { path: string }, oldPath: string) => void) | undefined;
  const owner = {
    model,
    settings: { ...settings.DEFAULT_SETTINGS },
    tagColor: () => '#abcdef',
    app: {
      vault: {
        getName: () => 'TestVault',
        getMarkdownFiles: () => [{ path: 'a.md', stat: { mtime: 42 } }],
        on: (name: string, fn: (file: { path: string }, oldPath: string) => void) => { if (name === 'rename') renameHandler = fn; },
      },
      workspace: { on: () => {} },
    },
    native: {
      selectedTag: 'root' as string | undefined,
      explorer: undefined as unknown,
      link() { events.linked++; },
      unlink() { events.unlinked++; },
      renderPanel() { events.panels++; },
      clickTag(tag: string) { events.clicked.push(tag); },
      showNote(path: string) { events.shownNotes.push(path); },
      openNote(path: string) { events.opened.push(path); },
      showGroup() {},
      noteRenamed(oldPath: string, newPath: string) { events.renamed.push([oldPath, newPath]); },
      checkDictionary() {},
    },
  };

  const canvas = new ExplorerCanvas(root, owner, {});
  canvas.setVisible(true);
  await canvas.open();

  assert.equal(events.linked, 1);
  assert.equal(calls.updates.length, 1);
  assert.equal(calls.updates[0]!.sourceKey, 'TestVault');
  assert.equal(calls.updates[0]!.documents.length, 1);
  assert.equal(calls.updates[0]!.documents[0]!.path, 'a.md');
  assert.equal(calls.updates[0]!.documents[0]!.mtime, 42);
  assert.equal(calls.updates[0]!.fallbackAccent, '#abcdef');
  assert.equal(canvas.has('root'), true);
  assert.equal(canvas.has('missing'), false);

  calls.callbacks!.onClickTag('root');
  calls.callbacks!.onShowNote('a.md');
  calls.callbacks!.onOpenNote('a.md');
  assert.deepEqual(events.clicked, ['root']);
  assert.deepEqual(events.shownNotes, ['a.md']);
  assert.deepEqual(events.opened, ['a.md']);

  renameHandler?.({ path: 'b.md' }, 'a.md');
  canvas.renamed('root', 'base');
  assert.deepEqual(events.renamed, [['a.md', 'b.md']]);
  assert.deepEqual(calls.renamedNotes, [['a.md', 'b.md']]);
  assert.deepEqual(calls.renamedTags, [['root', 'base']]);
  assert.deepEqual(canvas.groupNotes('g'), [{ path: 'a.md', mtime: 10 }]);
  canvas.takeOut('g', ['a.md']);
  assert.deepEqual(calls.takenOut, [['g', ['a.md']]]);

  canvas.onunload();
  assert.equal(events.unlinked, 1);
  assert.equal(calls.destroyed, 1);
  assert.equal(owner.native.explorer, undefined);
});

test('explorer defers hidden draw and theme mutations until visible, and updates recenter and locale', async () => {
  const { ExplorerCanvas, calls, triggerMutation, counts } = await loadExplorer();
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  let shown = true;
  const root = fakeEl(() => shown);
  let cssHandler: (() => void) | undefined;
  const owner = {
    model,
    settings: { ...settings.DEFAULT_SETTINGS },
    tagColor: () => '#112233',
    app: {
      vault: { getName: () => 'V', getMarkdownFiles: () => [], on: () => {} },
      workspace: { on: (name: string, fn: () => void) => { if (name === 'css-change') cssHandler = fn; } },
    },
    native: {
      selectedTag: 'root',
      explorer: undefined as unknown,
      link() {}, unlink() {}, renderPanel() {}, clickTag() {}, showNote() {}, openNote() {}, showGroup() {}, noteRenamed() {}, checkDictionary() {},
    },
  };

  const canvas = new ExplorerCanvas(root, owner, {});
  canvas.setVisible(true);
  await canvas.open();
  assert.equal(calls.updates.length, 1);

  shown = false;
  canvas.setVisible(false);
  canvas.draw('settings');
  canvas.draw('refresh');
  cssHandler?.();
  triggerMutation();
  assert.equal(calls.updates.length, 1, 'hidden explorer defers draw');
  assert.equal(calls.recolored, 0, 'hidden explorer defers theme refresh');

  shown = true;
  canvas.setVisible(true);
  assert.equal(calls.updates.length, 2, 'visible explorer flushes queued draw once');
  assert.equal(calls.recolored, 0, 'queued draw supersedes redundant theme refresh');

  cssHandler?.();
  assert.equal(calls.recolored, 1);

  const recenter = root.all().find(el => el.classes.has('tag-ontology-recenter'))!;
  assert.equal(recenter.hidden, true);
  calls.canRecenter = true;
  calls.callbacks!.onMoveChange?.();
  assert.equal(recenter.hidden, false);
  recenter.children[0]!.events.get('click')?.();
  assert.deepEqual(calls.centered, ['root']);

  const before = counts();
  canvas.refreshLocale();
  assert.equal(calls.localeRefreshes, 1);
  assert.equal(counts().legendCalls, before.legendCalls + 1);
  assert.equal(counts().syncModesCalls, before.syncModesCalls + 1);
});
