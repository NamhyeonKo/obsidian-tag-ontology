import { Component, ItemView, Notice, Platform, setIcon, setTooltip, type WorkspaceLeaf } from 'obsidian';
import type { ContextMenuItem, SharedGraphSettingsPatch, SharedGraphState, SharedGraphStatePatch } from '@tag-ontology/ui/adapter';
import { GraphControls, GraphLegend } from '@tag-ontology/ui/controls';
import { ForceGraph2DCanvas } from '@tag-ontology/ui/graph2d';
import {
  buildMindMapData,
  computeMindMapBright,
  focusFlagsFromMode,
  mindmapAncestorsToExpand,
  t,
  type FitInsets,
  type GraphNode2D,
  type MindMapData as SharedMindMapData,
  type StringMessageKey,
} from 'tag-ontology/view';
import { graphModeBar, modeEnabled, type GraphMode } from './graph-modes.ts';
import { ExplorerCanvas } from './explorer.ts';
import { Graph3DCanvas } from './graph3d.ts';
import type TagOntologyPlugin from './main.ts';
import { MindMap } from './mindmap.ts';
import type { LinkedGraph } from './native.ts';
import { createObsidianGraphAdapter } from './ui-adapter.ts';

export const VIEW_GRAPH = 'tag-ontology-graph';

type ToggleKey = 'showNotes' | 'showRelated';
const TOGGLES: readonly [ToggleKey, string, StringMessageKey][] = [
  ['showNotes', 'file-text', 'graph.toggle.notes'],
  ['showRelated', 'link', 'graph.toggle.related'],
];
const MOBILE_EXPAND_WARN_LIMIT = 400;

const is2DMode = (mode: GraphMode): boolean =>
  mode === 'force' || mode === 'tree' || mode === 'tree-horizontal';

/** Standalone Tag Ontology graph tab hosting the shared 2D canvas plus embedded MindMap, 3D, and Explorer modes. */
export class Graph2DView extends ItemView {
  private canvas?: StandaloneGraphCanvas;
  constructor(leaf: WorkspaceLeaf, private owner: TagOntologyPlugin) { super(leaf); }
  getViewType(): string { return VIEW_GRAPH; }
  getDisplayText(): string { return t('views.graph2dTitle'); }
  getIcon(): string { return 'git-fork'; }

  async onOpen(): Promise<void> {
    this.canvas = this.addChild(new StandaloneGraphCanvas(this.contentEl, this.owner, this.leaf));
    this.canvas.open();
    await Promise.resolve();
  }

  onClose(): Promise<void> {
    if (this.canvas) this.removeChild(this.canvas);
    this.canvas = undefined;
    return Promise.resolve();
  }

  currentMode(): GraphMode {
    return this.canvas?.currentMode() ?? this.owner.settings.layout;
  }

  async switchMode(mode: GraphMode | '2d'): Promise<void> {
    await this.canvas?.switchMode(mode);
  }
}

export class StandaloneGraphCanvas extends Component implements LinkedGraph {
  private readonly adapter;
  private graph2d?: ForceGraph2DCanvas;
  private controls?: GraphControls;
  private legend?: GraphLegend;
  private mindmap?: MindMap;
  private mindmapRoot?: string;
  private mindmapExpanded: string[] = [];
  private mindmapAnchor?: string;
  private mindmapData?: SharedMindMapData;

  private overlay?: HTMLElement;
  private toolsEl?: HTMLElement;
  private actionsEl?: HTMLElement;
  private recenterEl?: HTMLElement;
  private legendEl?: HTMLElement;
  private statusEl?: HTMLElement;
  private changeRootBtn?: HTMLElement;
  private toggles: Partial<Record<ToggleKey, HTMLElement>> = {};
  private labels: (() => void)[] = [];
  private syncModes = () => {};

  private mode: GraphMode;
  private last2dChoice: 'force' | 'tree' | 'tree-horizontal' | 'mindmap';
  private canvases = new Map<'3d' | 'explorer', { root: HTMLElement; graph: Graph3DCanvas | ExplorerCanvas; ready: Promise<void> }>();
  private closed = false;
  private lastModelRef?: unknown;

  constructor(
    private readonly contentEl: HTMLElement,
    private readonly owner: TagOntologyPlugin,
    private readonly leaf: WorkspaceLeaf,
  ) {
    super();
    this.adapter = createObsidianGraphAdapter(owner, contentEl);
    this.last2dChoice = owner.settings.layout;
    this.mode = modeEnabled(owner.settings, owner.settings.layout) ? owner.settings.layout : 'force';
  }

  open(): void {
    const root = this.contentEl;
    root.empty();
    root.addClass('tag-ontology-standalone');

    this.graph2d = new ForceGraph2DCanvas(root, this.adapter, {
      onClickTag: (tag, double) => {
        this.owner.native.clickTag(tag, double, this.leaf);
      },
      onOpenNote: path => {
        this.owner.native.openNote(path);
      },
      onStatusChange: text => {
        if (this.statusEl && is2DMode(this.mode)) this.statusEl.setText(text);
      },
      onMoveChange: () => {
        this.syncRecenter();
      },
      getFitInsets: () => this.fitInsets(),
      getNodeContextMenu: node => this.nodeContextMenu(node),
    });

    const overlay = (this.overlay = root.createDiv('tag-ontology-overlay'));
    const tools = (this.toolsEl = overlay.createDiv('tag-ontology-tools'));
    const actions = (this.actionsEl = overlay.createDiv('tag-ontology-actions'));
    const recenter = (this.recenterEl = overlay.createDiv('tag-ontology-recenter'));
    recenter.hidden = true;
    const legendEl = (this.legendEl = overlay.createDiv('tag-ontology-legend'));
    const status = (this.statusEl = overlay.createDiv('tag-ontology-status'));
    status.setAttribute('role', 'status');

    this.iconButton(actions, 'chevrons-down-up', () => t('graph.collapseAll'), () => {
      if (this.mode === 'mindmap') {
        this.mindmapExpanded = [];
        this.draw('mindmap-collapse');
        return;
      }
      this.owner.native.collapseAll(this.leaf);
    }, 'top');
    this.iconButton(actions, 'chevrons-up-down', () => t('graph.expandAll'), () => {
      if (this.mode === 'mindmap') {
        if (!this.owner.model || !this.mindmapRoot) return;
        this.mindmapExpanded = [this.mindmapRoot, ...this.owner.model.descendants(this.mindmapRoot)];
        this.draw('mindmap-expand');
        return;
      }
      if (Platform?.isMobile && this.owner.model && this.owner.model.entries.size > MOBILE_EXPAND_WARN_LIMIT) {
        new Notice(t('graph.statusCounts', {
          visible: this.owner.model.entries.size,
          total: this.owner.model.placed.size,
          notes: '',
          roots: '',
        }).trim());
      }
      this.owner.native.expandAll(this.leaf);
    }, 'top');
    this.iconButton(actions, 'scan', () => t('graph.fit'), () => {
      this.fit();
    }, 'top');
    this.iconButton(recenter, 'locate-fixed', () => t('graph.centerSelected'), () => {
      const selected = this.owner.native.selectedTag;
      if (selected) this.focusOn(selected);
    }, 'top');

    const changeRoot = (this.changeRootBtn = this.iconButton(actions, 'home', () => t('graph.changeStartTag'), () => {
      this.mindmapRoot = undefined;
      this.mindmapExpanded = [];
      this.draw('mindmap-root');
    }, 'top'));
    changeRoot.addClass('tag-ontology-after-divider');
    changeRoot.hidden = true;

    for (const [key, icon] of TOGGLES) {
      const button = this.iconButton(tools, icon, undefined, () => {
        if (key === 'showNotes' && this.mode !== 'force') return;
        this.owner.native.toggleFilter(key);
      });
      button.addClass('tag-ontology-toggle');
      this.toggles[key] = button;
    }
    tools.createDiv('tag-ontology-separator');
    this.iconButton(tools, 'book-open-check', () => t('graph.dictionaryCheck'), () => {
      this.owner.native.checkDictionary();
    });
    tools.createDiv('tag-ontology-separator');
    this.syncModes = graphModeBar(tools, this.owner, this.leaf);

    this.legend = new GraphLegend(legendEl, this.adapter, {
      choosePalette: key => { void this.owner.choosePalette(key); },
      setColor: (depth, color) => { void this.owner.setPaletteColor(depth, color); },
      savePalette: () => { this.owner.promptSavePalette(); },
    });

    this.controls = new GraphControls(root, this.adapter, {
      onPatch: patch => { void this.applyControlPatch(patch); },
      onSettingsPatch: patch => { void this.applySettingsPatch(patch); },
    }, { showVaultFilters: true });

    this.owner.native.link(this);
    this.draw('initial');
  }

  onunload(): void {
    this.closed = true;
    this.owner.native.unlink(this);
    for (const entry of this.canvases.values()) {
      entry.graph.unload();
      entry.root.remove();
    }
    this.canvases.clear();
    this.mindmap?.destroy();
    this.mindmap = undefined;
    this.controls?.destroy();
    this.controls = undefined;
    this.legend?.destroy();
    this.legend = undefined;
    this.graph2d?.destroy();
    this.graph2d = undefined;
    this.contentEl.removeClass('tag-ontology-standalone');
    this.contentEl.removeClass('has-embedded-graph');
    this.contentEl.removeClass('is-mindmap');
  }

  currentMode(): GraphMode {
    return this.mode;
  }

  isVisible(): boolean {
    return !this.closed && this.contentEl.isShown();
  }

  async switchMode(target: GraphMode | '2d'): Promise<void> {
    if (this.closed) return;
    const mode: GraphMode = target === '2d' ? this.last2dChoice : target;
    if (!modeEnabled(this.owner.settings, mode)) return;
    this.mode = mode;
    if (mode !== '3d' && mode !== 'explorer') {
      this.last2dChoice = mode;
      this.owner.settings.layout = mode;
      void this.owner.saveState();
      this.showMode();
      this.draw('layout');
      return;
    }

    let entry = this.canvases.get(mode);
    if (!entry) {
      const root = this.contentEl.createDiv('tag-ontology-mode');
      const graph = mode === '3d'
        ? new Graph3DCanvas(root, this.owner, this.leaf)
        : new ExplorerCanvas(root, this.owner, this.leaf);
      entry = { root, graph, ready: Promise.resolve() };
      this.canvases.set(mode, entry);
      graph.load();
      entry.ready = graph.open();
    }
    this.showMode();
    try {
      await entry.ready;
    } catch (error) {
      if (this.closed || this.canvases.get(mode) !== entry) return;
      entry.graph.unload();
      entry.root.remove();
      this.canvases.delete(mode);
      if (this.mode === mode) this.mode = this.last2dChoice;
      new Notice(t('notice.openGraphFailed', { error: String(error) }));
    }
    if (!this.closed) this.showMode();
  }

  draw(operation: string): void {
    if (this.closed) return;
    const settings = this.owner.settings;
    for (const [mode, entry] of this.canvases) {
      if (mode === '3d' ? !settings.enable3d : !settings.enableExplorer) {
        entry.graph.unload();
        entry.root.remove();
        this.canvases.delete(mode);
        if (this.mode === mode) this.mode = 'force';
      }
    }
    if (!modeEnabled(settings, this.mode)) {
      this.mode = 'force';
      this.last2dChoice = 'force';
    }
    this.showMode();

    const model = this.owner.model;
    this.legend?.render(settings);
    this.controls?.sync(this.buildSharedState());
    this.controls?.syncSettings(settings);
    this.syncToolbar();

    if (!model) {
      this.statusEl?.setText(this.owner.error ?? t('sidebar.notFoundTitle'));
      this.syncRecenter();
      return;
    }

    const resetData = this.lastModelRef !== undefined && this.lastModelRef !== model && operation === 'refresh';
    this.lastModelRef = model;

    if (this.mode === '3d' || this.mode === 'explorer') {
      return;
    }

    if (this.mode === 'mindmap') {
      this.drawMindMap();
      return;
    }

    const base = this.owner.graphData({
      attachments: settings.filters3d.attachments,
      existingOnly: settings.filters3d.existingOnly,
    });
    this.graph2d?.update({
      model,
      base,
      settings,
      state: this.buildSharedState(),
      selectedTag: this.owner.native.selectedTag ?? null,
      resetData,
      fitOnUpdate: operation === 'roots' || operation === 'expand-all',
    });
    this.syncRecenter();
  }

  paint(): void {
    if (this.closed) return;
    const selected = this.owner.native.selectedTag ?? null;
    if (is2DMode(this.mode)) {
      this.graph2d?.setSelection(selected);
    } else if (this.mode === 'mindmap' && this.owner.model && this.mindmapData) {
      const bright = computeMindMapBright({
        model: this.owner.model,
        data: this.mindmapData.data,
        resolved: this.mindmapData.resolved,
        settings: this.owner.settings,
        selectedTag: selected,
      });
      const selectedId = selected ? this.mindmapData.resolved?.idOf.get(selected) : undefined;
      this.mindmap?.paint(selectedId, bright);
    }
    this.syncRecenter();
  }

  has(tag: string): boolean {
    if (is2DMode(this.mode)) return this.graph2d?.hasTag(tag) ?? false;
    if (this.mode === 'mindmap') return Boolean(this.mindmapData?.resolved?.range.has(tag));
    return false;
  }

  focusOn(tag: string): void {
    if (this.closed) return;
    if (is2DMode(this.mode)) {
      this.graph2d?.centerTag(tag);
      this.syncRecenter();
      return;
    }
    if (this.mode === 'mindmap' && this.owner.model && this.mindmapRoot && this.mindmapData?.resolved?.range.has(tag)) {
      const expanded = mindmapAncestorsToExpand(this.owner.model, this.mindmapExpanded, this.mindmapRoot, tag);
      if (expanded.length !== this.mindmapExpanded.length) {
        this.mindmapExpanded = expanded;
        this.draw('mindmap-reveal');
      }
      const id = this.mindmapData?.resolved?.idOf.get(tag);
      if (id) this.mindmap?.focusOn(id);
    }
  }

  fit(): void {
    if (this.closed) return;
    if (is2DMode(this.mode)) {
      this.graph2d?.fit();
      this.syncRecenter();
    } else if (this.mode === 'mindmap') {
      this.mindmap?.fit();
    } else if (this.mode === '3d' || this.mode === 'explorer') {
      this.canvases.get(this.mode)?.graph.fit?.();
    }
  }

  refreshTheme(): void {
    if (this.closed) return;
    this.graph2d?.refreshTheme();
  }

  refreshLocale(): void {
    if (this.closed) return;
    for (const update of this.labels) update();
    this.syncToolbar();
    this.legend?.render(this.owner.settings);
    this.controls?.refreshLocale();
    this.mindmap?.refreshLocale();
    for (const entry of this.canvases.values()) entry.graph.refreshLocale();
    this.draw('locale');
  }

  renamed(from: string, to: string): void {
    if (this.mindmapRoot === from) this.mindmapRoot = to;
    this.mindmapExpanded = [...new Set(this.mindmapExpanded.map(item => (item === from ? to : item)))];
  }

  private showMode(): void {
    const embedded = this.mode === '3d' || this.mode === 'explorer';
    this.contentEl.toggleClass('has-embedded-graph', embedded);
    this.contentEl.toggleClass('is-mindmap', this.mode === 'mindmap');
    if (this.overlay) this.overlay.hidden = embedded;
    this.controls?.setHidden(embedded || this.mode === 'mindmap');
    this.graph2d?.setVisible(is2DMode(this.mode));
    if (this.mindmap) this.mindmap.el.hidden = this.mode !== 'mindmap';
    if (this.changeRootBtn) this.changeRootBtn.hidden = this.mode !== 'mindmap' || !this.mindmapRoot;
    for (const [mode, entry] of this.canvases) {
      entry.root.hidden = mode !== this.mode;
      entry.graph.setVisible(mode === this.mode);
    }
    this.syncModes();
  }

  private drawMindMap(): void {
    const model = this.owner.model;
    if (!model) return;
    if (this.mindmapRoot && !model.placed.has(this.mindmapRoot)) {
      this.mindmapRoot = undefined;
      this.mindmapExpanded = [];
    }
    const base = this.owner.graphData({
      attachments: this.owner.settings.filters3d.attachments,
      existingOnly: this.owner.settings.filters3d.existingOnly,
    });
    const data = buildMindMapData({
      model,
      base,
      settings: this.owner.settings,
      root: this.mindmapRoot,
      expanded: this.mindmapExpanded,
      showRelated: this.owner.settings.showRelated,
      selectedTag: this.owner.native.selectedTag ?? null,
      filters: { search: this.owner.settings.filters3d.search, orphans: this.owner.settings.filters3d.orphans },
      anchor: this.mindmapAnchor,
      fallbackAccent: this.owner.tagColor(),
    });
    this.mindmapAnchor = undefined;
    this.mindmapData = data;
    const bright = computeMindMapBright({
      model,
      data: data.data,
      resolved: data.resolved,
      settings: this.owner.settings,
      selectedTag: this.owner.native.selectedTag ?? null,
    });
    if (!this.mindmap) {
      this.mindmap = new MindMap(
        this.contentEl,
        tag => { this.owner.native.clickTag(tag, false, this.leaf); },
        tag => {
          this.mindmapAnchor = this.mindmapData?.resolved?.idOf.get(tag);
          this.mindmapExpanded = this.mindmapExpanded.includes(tag)
            ? this.mindmapExpanded.filter(item => item !== tag)
            : [...this.mindmapExpanded, tag];
          this.draw('mindmap-toggle');
        },
        {
          app: this.owner.app,
          suggest: query => (this.owner.model?.suggest(query) ?? []).filter(item => this.owner.model?.placed.has(item.tag)),
          choose: tag => {
            if (!tag || !this.owner.model?.placed.has(tag)) return;
            this.mindmapRoot = tag;
            this.mindmapExpanded = [];
            this.draw('mindmap-root');
          },
          color: tag => (this.owner.settings.customColors ? this.owner.tagColor(tag) : undefined),
        },
      );
      if (this.overlay) this.contentEl.insertBefore(this.mindmap.el, this.overlay);
    }
    this.mindmap.el.hidden = false;
    this.mindmap.draw({
      root: data.root,
      roots: data.roots,
      startFrom: data.startFrom,
      nodes: data.nodes,
      edges: data.edges,
      selected: data.selectedId,
      anchor: data.anchor,
      bright,
    });
    if (this.changeRootBtn) this.changeRootBtn.hidden = !this.mindmapRoot;
    this.statusEl?.setText(data.statusText);
    this.syncRecenter();
  }

  private buildSharedState(): SharedGraphState {
    const s = this.owner.settings;
    return {
      layout: this.mode,
      expanded: [...s.expanded],
      showNotes: s.showNotes,
      showRelated: s.showRelated,
      filters: {
        search: s.filters3d.search,
        orphans: s.filters3d.orphans,
        attachments: s.filters3d.attachments,
        existingOnly: s.filters3d.existingOnly,
      },
      display: {
        ...s.display3d,
        perspectiveLabels: s.perspectiveLabels,
        labelSize: s.labelSize,
      },
      forces: {
        ...s.forces3d,
        dragTension: s.dragTension3d,
      },
    };
  }

  private async applyControlPatch(patch: SharedGraphStatePatch): Promise<void> {
    const s = this.owner.settings;
    if (patch.filters) {
      s.filters3d = { ...s.filters3d, ...patch.filters };
    }
    if (patch.display) {
      const { perspectiveLabels, labelSize, ...display3d } = patch.display;
      s.display3d = { ...s.display3d, ...display3d };
      if (perspectiveLabels !== undefined) s.perspectiveLabels = perspectiveLabels;
      if (labelSize !== undefined) s.labelSize = labelSize;
    }
    if (patch.forces) {
      const { dragTension, ...forces3d } = patch.forces;
      s.forces3d = { ...s.forces3d, ...forces3d };
      if (dragTension !== undefined) s.dragTension3d = dragTension;
    }
    await this.owner.saveState();
    this.owner.native.drawLinked('settings');
  }

  private async applySettingsPatch(patch: SharedGraphSettingsPatch): Promise<void> {
    const s = this.owner.settings;
    if (patch.tagSizeMode !== undefined) s.tagSizeMode = patch.tagSizeMode;
    if (patch.tagSizeBasis !== undefined) s.tagSizeBasis = patch.tagSizeBasis;
    if (patch.noteLinkSize !== undefined) s.noteLinkSize = patch.noteLinkSize;
    if (patch.focusMode !== undefined) {
      s.focusMode = patch.focusMode;
      Object.assign(s, focusFlagsFromMode(patch.focusMode));
    }
    await this.owner.saveSettings(true, false);
  }

  private nodeContextMenu(node: GraphNode2D): ContextMenuItem[] {
    if (node.tag) {
      const tag = node.tag;
      const expanded = this.owner.settings.expanded.includes(tag);
      const hasChildren = (this.owner.model?.children.get(tag)?.length ?? 0) > 0;
      const items: ContextMenuItem[] = [];
      if (hasChildren) {
        items.push({
          label: t(expanded ? 'sidebar.collapseInGraph' : 'sidebar.expandInGraph'),
          icon: expanded ? 'chevrons-down-up' : 'chevrons-up-down',
          action: () => { this.owner.native.clickTag(tag, true, this.leaf); },
        });
      }
      items.push({
        label: t('graph.centerSelected'),
        icon: 'locate-fixed',
        action: () => { this.focusOn(tag); },
      });
      return items;
    }
    if (node.type === '' || node.type === 'attachment') {
      return [{
        label: t('sidebar.openNote'),
        icon: 'file-text',
        action: () => { this.owner.native.openNote(node.id); },
      }];
    }
    return [];
  }

  private syncToolbar(): void {
    const s = this.owner.settings;
    for (const [key, , nameKey] of TOGGLES) {
      const button = this.toggles[key];
      if (!button) continue;
      const disabled = key === 'showNotes' && this.mode !== 'force';
      button.toggleClass('is-active', s[key] && !disabled);
      button.setAttribute('aria-pressed', String(s[key] && !disabled));
      button.setAttribute('aria-disabled', String(disabled));
      setTooltip(button, disabled ? t('graph.notesHiddenInTree') : t(s[key] ? 'graph.toggleShown' : 'graph.toggleHidden', { name: t(nameKey) }), { placement: 'right' });
    }
    this.syncModes();
  }

  private syncRecenter(): void {
    if (!this.recenterEl) return;
    if (is2DMode(this.mode)) {
      this.recenterEl.hidden = !(this.graph2d?.canRecenter(this.owner.native.selectedTag ?? null) ?? false);
      return;
    }
    this.recenterEl.hidden = true;
  }

  private fitInsets(): FitInsets {
    const compact = this.overlay?.classList.contains('is-compact') ?? false;
    const left = compact && this.legendEl?.hidden ? 48 : 92;
    const right = 88;
    const top = compact ? (this.toolsEl?.offsetHeight || 34) + 36 : 52;
    const statusH = this.statusEl?.offsetHeight || 18;
    const actionsH = this.actionsEl?.offsetHeight || 46;
    const bottom = 12 + statusH + 12 + actionsH + 34;
    return { top, right, bottom, left };
  }

  private iconButton(
    parent: HTMLElement,
    icon: string,
    label: (() => string) | undefined,
    action: () => void,
    placement: 'right' | 'top' = 'right',
  ): HTMLElement {
    const button = parent.createEl('button', { cls: 'clickable-icon tag-ontology-icon', attr: { type: 'button' } });
    setIcon(button, icon);
    if (label) {
      const sync = () => { setTooltip(button, label(), { placement }); };
      sync();
      this.labels.push(sync);
    }
    button.addEventListener('click', action);
    return button;
  }
}
