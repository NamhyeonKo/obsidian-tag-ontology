import { Component, ItemView, setIcon, setTooltip, type WorkspaceLeaf } from 'obsidian';
import { readDefaultGraphTheme, type GraphHostAdapter } from '@tag-ontology/ui/adapter';
import { GraphControls } from '@tag-ontology/ui/controls';
import { ForceGraph3DCanvas } from '@tag-ontology/ui/graph3d';
import { t, type NativeData, type StringMessageKey } from 'tag-ontology/view';
import { applySettingsPatch, applyStatePatch, sharedGraphState, type Sync3dChange } from './controls3d.ts';
import { graphModeBar } from './graph-modes.ts';
import { renderDepthLegend } from './legend.ts';
import type TagOntologyPlugin from './main.ts';
import type { LinkedGraph } from './native.ts';
import { createObsidianGraphAdapter } from './ui-adapter.ts';

export const VIEW_3D = 'tag-ontology-3d';

export class Graph3DView extends ItemView {
  private canvas?: Graph3DCanvas;
  constructor(leaf: WorkspaceLeaf, private owner: TagOntologyPlugin) { super(leaf); }
  getViewType() { return VIEW_3D; }
  getDisplayText() { return t('views.graph3dTitle'); }
  getIcon() { return 'box'; }
  async onOpen() {
    if (!this.owner.settings.enable3d) { this.leaf.detach(); return; }
    this.canvas = this.addChild(new Graph3DCanvas(this.contentEl, this.owner, this.leaf));
    this.canvas.setVisible(true); await this.canvas.open();
  }
  onClose() { if (this.canvas) this.removeChild(this.canvas); return Promise.resolve(); }
}

type ToggleKey = 'showNotes' | 'showRelated';
const TOGGLES: readonly [ToggleKey, string, StringMessageKey][] = [
  ['showNotes', 'file-text', 'graph.toggle.notes'],
  ['showRelated', 'link', 'graph.toggle.related'],
];

// Thin Obsidian host wrapper around the shared `@tag-ontology/ui/graph3d` canvas.
// Layers the same shared state and settings panel as the 2D graph, through NativeGraphs.
export class Graph3DCanvas extends Component implements LinkedGraph {
  private inner?: ForceGraph3DCanvas;
  private adapter?: GraphHostAdapter;
  private controlsPanel?: GraphControls;
  private status?: HTMLElement;
  private legend?: HTMLElement;
  private recenter?: HTMLElement;
  private toggles: Partial<Record<ToggleKey, HTMLElement>> = {};
  private labels: (() => void)[] = [];
  private base?: NativeData;
  private baseKey?: string;
  private hasRendered = false;
  private visible = false;
  private pendingDraw?: string;
  private pendingRecolor = false;
  private syncModes = () => {};
  private get app() { return this.owner.app; }
  constructor(readonly contentEl: HTMLElement, private owner: TagOntologyPlugin, private leaf: WorkspaceLeaf) { super(); }

  open(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass('tag-ontology-3d');

    const adapter = this.adapter = createObsidianGraphAdapter(this.owner, root);
    const native = this.owner.native;

    this.inner = new ForceGraph3DCanvas(root, {
      onClickTag: (tag, double) => {
        native.clickTag(tag, double, this.leaf);
        this.syncRecenter();
      },
      onOpenNote: path => {
        native.openNote(path);
      },
      onMoveChange: () => {
        this.syncRecenter();
      },
      onStatusChange: text => {
        if (this.status) this.status.textContent = text;
      },
    });

    const overlay = root.createDiv('tag-ontology-overlay');
    const tools = overlay.createDiv('tag-ontology-tools');
    const actions = overlay.createDiv('tag-ontology-actions');
    const recenter = this.recenter = overlay.createDiv('tag-ontology-recenter');
    recenter.hidden = true;
    this.labels = [];
    this.legend = overlay.createDiv('tag-ontology-legend');
    const stopLegend = this.drawLegend();
    this.register(() => stopLegend?.());
    this.status = overlay.createDiv('tag-ontology-status');
    this.status.setAttribute('role', 'status');

    this.button(actions, 'chevrons-down-up', () => t('graph.collapseAll'), () => native.collapseAll(this.leaf), 'top');
    this.button(actions, 'chevrons-up-down', () => t('graph.expandAll'), () => native.expandAll(this.leaf), 'top');
    this.button(actions, 'scan', () => t('graph.fit'), () => this.fit(), 'top');
    this.button(recenter, 'locate-fixed', () => t('graph.centerSelected'), () => {
      const tag = native.selectedTag;
      if (tag) this.focusOn(tag);
    }, 'top');

    for (const [key, icon] of TOGGLES) {
      this.toggles[key] = this.button(tools, icon, undefined, () => native.toggleFilter(key));
      this.toggles[key].addClass('tag-ontology-toggle');
    }
    this.syncToggles();
    tools.createDiv('tag-ontology-separator');
    this.button(tools, 'book-open-check', () => t('graph.dictionaryCheck'), () => native.checkDictionary());
    tools.createDiv('tag-ontology-separator');
    this.syncModes = graphModeBar(tools, this.owner, this.leaf);

    const change3d = (changes: Sync3dChange[]) => {
      this.owner.saveStateSoon();
      for (const kind of changes) {
        this.sync3d(kind);
        this.owner.native.sync3d?.(this, kind);
      }
    };
    this.controlsPanel = new GraphControls(root, adapter, {
      onPatch: patch => change3d(applyStatePatch(this.owner.settings, patch)),
      onSettingsPatch: patch => change3d(applySettingsPatch(this.owner.settings, patch)),
    }, { showVaultFilters: true });
    this.syncControls();

    this.owner.native.link(this);
    this.registerEvent(this.app.workspace.on('css-change', () => this.recolor()));
    // Obsidian's accent color setting only rewrites the accent variables on <body>, with no css-change, so <body> is watched too.
    const accentWatch = new MutationObserver(() => this.recolor());
    accentWatch.observe(this.contentEl.doc.body, { attributes: true, attributeFilter: ['style'] });
    this.register(() => accentWatch.disconnect());

    if (this.visible) this.inner.setVisible(true);
    this.status.textContent = this.inner.statusText();
    this.draw('refresh');
    return Promise.resolve();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.inner?.setVisible(visible);
    if (visible) {
      this.syncControls();
      this.flushPending();
    }
    this.syncModes();
  }

  isVisible(): boolean { return this.visible && (this.contentEl.isShown?.() ?? true); }

  private flushPending(): void {
    if (!this.isVisible()) return;
    if (this.pendingDraw) {
      const operation = this.pendingDraw;
      this.pendingDraw = undefined;
      this.pendingRecolor = false;
      this.draw(operation);
      return;
    }
    if (this.pendingRecolor) this.recolor();
  }

  onunload(): void {
    this.owner.native.unlink(this);
    this.inner?.destroy();
    this.inner = undefined;
    this.controlsPanel?.destroy();
    this.controlsPanel = undefined;
    this.adapter = undefined;
    this.base = undefined;
    this.baseKey = undefined;
    this.hasRendered = false;
    this.pendingDraw = undefined;
    this.pendingRecolor = false;
    this.labels = [];
    this.contentEl.empty();
  }

  private drawLegend() {
    if (!this.legend) return;
    return renderDepthLegend(this.legend, this.owner.settings, {
      color: (depth, color) => { void this.owner.setPaletteColor(depth, color); },
      choose: key => { void this.owner.choosePalette(key); },
      save: () => this.owner.promptSavePalette(),
    });
  }

  draw(operation: string): void {
    this.syncModes();
    this.syncControls();
    this.syncToggles();
    if (!this.isVisible()) {
      this.pendingDraw = this.pendingDraw === 'refresh' || operation === 'refresh' ? 'refresh' : operation;
      return;
    }
    const inner = this.inner, adapter = this.adapter, model = this.owner.model, settings = this.owner.settings;
    if (!inner || !adapter) return;
    this.drawLegend();
    if (!model) {
      if (this.status) this.status.textContent = inner.statusText();
      return;
    }

    const filters = settings.filters3d;
    const baseKey = `${filters.attachments}:${filters.existingOnly}`;
    if (operation === 'refresh' || !this.base || this.baseKey !== baseKey) {
      this.baseKey = baseKey;
      this.base = this.owner.graphData({ attachments: filters.attachments, existingOnly: filters.existingOnly });
    }
    const resolved = adapter.readTheme?.(this.contentEl.doc) ?? readDefaultGraphTheme(this.contentEl.doc);
    const fitDelay = !this.hasRendered ? 1500 : (operation === 'roots' || operation === 'expand-all' ? 900 : undefined);
    this.hasRendered = true;

    inner.update({
      model,
      base: this.base,
      settings,
      state: sharedGraphState(settings, '3d'),
      theme: resolved.colors,
      font: resolved.font,
      selectedTag: this.owner.native.selectedTag ?? null,
      ...(fitDelay !== undefined && { fitDelay }),
    });
    this.syncRecenter();
  }

  paint(): void {
    this.inner?.setSelected(this.owner.native.selectedTag ?? null);
    this.syncRecenter();
  }

  has(tag: string): boolean { return this.inner?.hasTag(tag) ?? false; }
  focusOn(tag: string): void { this.inner?.focusOn(tag); }
  fit(): void { this.inner?.fit(); }

  sync3d(change: Sync3dChange): void {
    this.syncControls();
    const op = change === 'filters' || change === 'reset' ? 'refresh' : 'settings';
    if (!this.isVisible()) {
      this.pendingDraw = this.pendingDraw === 'refresh' || op === 'refresh' ? 'refresh' : op;
      return;
    }
    this.draw(op);
  }

  refreshLocale(): void {
    for (const update of this.labels) update();
    this.syncModes();
    this.syncToggles();
    this.drawLegend();
    this.controlsPanel?.refreshLocale();
    this.inner?.refreshLocale();
  }

  private recolor(): void {
    if (!this.inner || !this.adapter) return;
    if (!this.isVisible()) { this.pendingRecolor = true; return; }
    this.pendingRecolor = false;
    const resolved = this.adapter.readTheme?.(this.contentEl.doc) ?? readDefaultGraphTheme(this.contentEl.doc);
    this.inner.refreshTheme(resolved.colors, resolved.font);
  }

  private syncRecenter(): void {
    if (!this.recenter) return;
    this.recenter.hidden = !(this.inner?.canRecenter(this.owner.native.selectedTag ?? null) ?? false);
  }

  private syncControls(): void {
    if (!this.controlsPanel) return;
    const settings = this.owner.settings;
    this.controlsPanel.sync(sharedGraphState(settings, '3d'));
    this.controlsPanel.syncSettings(settings);
  }

  private syncToggles(): void {
    const settings = this.owner.settings;
    for (const [key, , label] of TOGGLES) {
      const button = this.toggles[key];
      if (!button) continue;
      const on = settings[key];
      button.toggleClass('is-active', on);
      button.setAttribute('aria-pressed', String(on));
      setTooltip(button, t(on ? 'graph.toggleShown' : 'graph.toggleHidden', { name: t(label) }), { placement: 'right' });
    }
  }

  private button(parent: HTMLElement, icon: string, label: (() => string) | undefined, action: () => void, placement: 'right' | 'top' = 'right') {
    const button = parent.createEl('button', { cls: 'clickable-icon tag-ontology-icon' });
    setIcon(button, icon);
    if (label) {
      const sync = () => setTooltip(button, label(), { placement });
      sync();
      this.labels.push(sync);
    }
    button.addEventListener('click', action);
    return button;
  }
}
