import { Component, ItemView, setIcon, setTooltip, type WorkspaceLeaf } from 'obsidian';
import { ExplorerGraphCanvas } from '@tag-ontology/ui/explorer';
import { t, type DatedNote } from 'tag-ontology/view';
import { graphModeBar } from './graph-modes.ts';
import { renderDepthLegend } from './legend.ts';
import type TagOntologyPlugin from './main.ts';
import type { ExplorerPanel, LinkedGraph } from './native.ts';
import { createObsidianGraphAdapter } from './ui-adapter.ts';

export const VIEW_EXPLORER = 'tag-ontology-explorer';

// Keep previously saved workspace tabs readable; new mode switches stay inside the graph tab.
export class ExplorerView extends ItemView {
  private canvas?: ExplorerCanvas;
  constructor(leaf: WorkspaceLeaf, private owner: TagOntologyPlugin) { super(leaf); }
  getViewType() { return VIEW_EXPLORER; }
  getDisplayText() { return t('views.explorerTitle'); }
  getIcon() { return 'waypoints'; }
  async onOpen() {
    if (!this.owner.settings.enableExplorer) { this.leaf.detach(); return; }
    this.canvas = this.addChild(new ExplorerCanvas(this.contentEl, this.owner, this.leaf));
    this.canvas.setVisible(true); await this.canvas.open();
  }
  onClose() { if (this.canvas) this.removeChild(this.canvas); return Promise.resolve(); }
}

// Thin Obsidian host wrapper around the shared `@tag-ontology/ui/explorer` canvas.
// Shares the sidebar with the other graphs through NativeGraphs, but not their expansion or focus.
export class ExplorerCanvas extends Component implements LinkedGraph, ExplorerPanel {
  private inner?: ExplorerGraphCanvas;
  private status?: HTMLElement;
  private legend?: HTMLElement;
  private recenter?: HTMLElement;
  private labels: (() => void)[] = [];
  private syncModes = () => {};
  private visible = false;
  private opened = false;
  private pendingDraw?: string;
  private pendingRecolor = false;
  private get app() { return this.owner.app; }
  constructor(readonly contentEl: HTMLElement, private owner: TagOntologyPlugin, private leaf: WorkspaceLeaf) { super(); }

  open(): Promise<void> {
    const root = this.contentEl;
    root.empty();
    root.addClass('tag-ontology-explorer');

    this.inner = new ExplorerGraphCanvas(root, createObsidianGraphAdapter(this.owner, root), {
      onClickTag: tag => {
        this.owner.native.clickTag(tag, false, this.leaf);
        this.syncRecenter();
      },
      onShowNote: path => this.owner.native.showNote(path),
      onOpenNote: path => this.owner.native.openNote(path),
      onShowGroup: tag => this.owner.native.showGroup(tag, this),
      onGroupsChange: () => { this.owner.native.renderPanel(); },
      onStatusChange: text => { if (this.status) this.status.textContent = text; },
      onMoveChange: () => { this.syncRecenter(); },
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

    // The same buttons in the same places as the graph modes, so switching modes moves nothing; unused ones stay disabled.
    const unused = (button: HTMLElement) => { button.setAttribute('aria-disabled', 'true'); return button; };
    unused(this.button(actions, 'chevrons-down-up', () => t('explorer.notUsed'), () => {}, 'top'));
    unused(this.button(actions, 'chevrons-up-down', () => t('explorer.notUsed'), () => {}, 'top'));
    this.button(actions, 'scan', () => t('graph.fit'), () => this.fit(), 'top');
    this.button(actions, 'home', () => t('explorer.clearCanvas'), () => {
      this.inner?.clearCanvas();
      this.owner.native.renderPanel();
    }, 'top').addClass('tag-ontology-after-divider');
    this.button(recenter, 'locate-fixed', () => t('graph.centerSelected'), () => {
      const tag = this.owner.native.selectedTag;
      if (tag) this.inner?.centerOn(tag);
    }, 'top');
    for (const icon of ['file-text', 'link']) {
      unused(this.button(tools, icon, () => t('explorer.notUsed'), () => {})).addClass('tag-ontology-toggle');
    }
    tools.createDiv('tag-ontology-separator');
    this.button(tools, 'book-open-check', () => t('graph.dictionaryCheck'), () => this.owner.native.checkDictionary());
    tools.createDiv('tag-ontology-separator');
    this.syncModes = graphModeBar(tools, this.owner, this.leaf);

    this.owner.native.link(this);
    this.registerEvent(this.app.workspace.on('css-change', () => this.recolor()));
    // Obsidian's accent color setting only rewrites the accent variables on <body>, with no css-change, so <body> is watched too.
    const accentWatch = new MutationObserver(() => this.recolor());
    accentWatch.observe(this.contentEl.doc.body, { attributes: true, attributeFilter: ['style'] });
    this.register(() => accentWatch.disconnect());
    // A renamed note keeps its card, its place in a group and its sidebar view; deleted ones go on the refresh that follows.
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
      this.owner.native.noteRenamed(oldPath, file.path);
      this.inner?.renameNote(oldPath, file.path);
    }));

    this.opened = true;
    this.inner.setVisible(this.visible);
    this.draw('refresh');
    this.paint();
    if (this.status) this.status.textContent = this.inner.statusText();
    return Promise.resolve();
  }

  onResize(): void {
    if (this.isVisible()) this.owner.native.explorer = this;
    this.flushPending();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.inner?.setVisible(visible);
    if (visible) this.onResize();
    else if (this.owner.native.explorer === this) this.owner.native.explorer = undefined;
    this.syncModes();
  }

  isVisible(): boolean { return this.visible && (this.contentEl.isShown?.() ?? true); }

  private flushPending(): void {
    if (!this.isVisible()) return;
    if (this.pendingDraw) {
      const operation = this.pendingDraw;
      this.pendingDraw = undefined;
      this.draw(operation);
      return;
    }
    if (this.pendingRecolor) this.recolor();
  }

  onunload(): void {
    this.opened = false;
    this.pendingDraw = undefined;
    this.pendingRecolor = false;
    this.labels = [];
    this.owner.native.unlink(this);
    this.inner?.destroy();
    this.inner = undefined;
    if (this.owner.native.explorer === this) this.owner.native.explorer = undefined;
    this.owner.native.renderPanel();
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
    this.drawLegend();
    if ((operation !== 'refresh' && operation !== 'settings') || !this.inner || !this.owner.model) return;
    if (this.opened && !this.isVisible()) {
      this.pendingDraw = this.pendingDraw === 'refresh' || operation === 'refresh' ? 'refresh' : operation;
      return;
    }
    this.pendingDraw = undefined;
    this.pendingRecolor = false;
    const documents: DatedNote[] = this.app.vault.getMarkdownFiles().map(file => ({ path: file.path, mtime: file.stat.mtime }));
    this.inner.update({
      sourceKey: this.app.vault.getName(),
      model: this.owner.model,
      documents,
      settings: this.owner.settings,
      fallbackAccent: this.owner.tagColor(),
    });
    this.inner.setSelected(this.owner.native.selectedTag ?? null);
    this.syncRecenter();
  }

  refreshLocale(): void {
    for (const update of this.labels) update();
    this.syncModes();
    this.drawLegend();
    this.inner?.refreshLocale();
  }

  paint(): void {
    this.inner?.setSelected(this.owner.native.selectedTag ?? null);
    this.syncRecenter();
  }

  private syncRecenter(): void {
    if (!this.recenter) return;
    this.recenter.hidden = !(this.inner?.canRecenter(this.owner.native.selectedTag ?? null) ?? false);
  }

  has(tag: string): boolean { return !!this.owner.model?.entries.has(tag); }
  focusOn(tag: string): void { this.inner?.addTag(tag); }
  fit(): void { this.inner?.fit(); }
  renamed(from: string, to: string): void { this.inner?.renameTag(from, to); }
  groupNotes(tag: string): DatedNote[] | undefined { return this.inner?.groupNotes(tag); }
  takeOut(tag: string, paths: string[]): void { this.inner?.takeOut(tag, paths); }

  private recolor(): void {
    if (!this.inner) return;
    if (this.opened && !this.isVisible()) { this.pendingRecolor = true; return; }
    this.pendingRecolor = false;
    this.inner.refreshTheme();
  }

  private button(parent: HTMLElement, icon: string, label: () => string, action: () => void, placement: 'right' | 'top' = 'right') {
    const button = parent.createEl('button', { cls: 'clickable-icon tag-ontology-icon' });
    setIcon(button, icon);
    const sync = () => setTooltip(button, label(), { placement });
    sync();
    this.labels.push(sync);
    button.addEventListener('click', action);
    return button;
  }
}
