import { renderDepthLegend } from './legend.ts';
import { Component, ItemView, Menu, TFile, setIcon, setTooltip, type WorkspaceLeaf } from 'obsidian';
import { graphModeBar } from './graph-modes.ts';
import type { CollectionReturnValue, Core, EventObject, NodeSingular, StylesheetJson } from 'cytoscape';
import type { Ontology } from 'tag-ontology';
import type TagOntologyPlugin from './main.ts';
import type { ExplorerPanel, LinkedGraph } from './native.ts';
import { TagSuggest } from './search.ts';
import { cssColorToHex } from './settings.ts';
import { cardHeight, cardImage, type Card, type CardTheme } from './explorer-card.ts';
import { TAKE_OUT, canvasEdges, facetColors, groupPaths, grouped, placeAside, placeColumn, pruneCanvas, relativeTime, searchAround, type Box, type OnCanvas, type Point, type Size } from './explorer-layout.ts';
import { t, tPlural } from './i18n/index.ts';

export const VIEW_EXPLORER = 'tag-ontology-explorer';

// Keep previously saved workspace tabs readable; new mode switches stay inside the core graph tab.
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

// Used when a theme leaves a color unset or in a format cssColorToHex can't read.
const FALLBACK = { tag: '#55c26a', muted: '#9a9a9a', line: '#5a5a5a', card: '#262626', border: '#3a3a3a', text: '#dadada', accent: '#8b6cef' };
const WIDTH = { tag: 230, note: 210, group: 220 };
type Expand = 'children' | 'parents' | 'related';
type Dated = { path: string; mtime: number };
const basename = (path: string) => path.split('/').at(-1)!.replace(/\.md$/, '');

// Palantir-style exploration: start from an empty canvas and bring tags, notes and note groups out one relation at a time.
// It shares the sidebar with the other graphs through NativeGraphs, but not their expansion or focus.
export class ExplorerCanvas extends Component implements LinkedGraph, ExplorerPanel {
  private cy?: Core;
  private closed = false;
  private stage?: HTMLElement; private status?: HTMLElement; private legend?: HTMLElement; private start?: HTMLElement; private continueChip?: HTMLElement; private recenter?: HTMLElement;
  private startHeading?: HTMLElement; private startHint?: HTMLElement; private startSearch?: HTMLElement;
  private labels: (() => void)[] = [];
  private colors = FALLBACK; private theme: CardTheme = { card: FALLBACK.card, border: FALLBACK.border, title: FALLBACK.text, sub: FALLBACK.muted, row: FALLBACK.text, divider: FALLBACK.border, font: 'sans-serif' };
  private measurer?: CanvasRenderingContext2D;
  private facets?: { model: Ontology; colors: Map<string, string> };
  // A card to center once the tab has a size: one added while the tab was hidden would otherwise sit in its top-left corner.
  private pending?: string;
  private centeredTag?: string; private moved = false; private centering = false;

  private syncModes = () => {};
  private visible = false;
  private opened = false;
  private pendingDraw?: string;
  private pendingRecolor = false;
  private get app() { return this.owner.app; }
  constructor(readonly contentEl: HTMLElement, private owner: TagOntologyPlugin, private leaf: WorkspaceLeaf) { super(); }

  async open(): Promise<void> {
    const root = this.contentEl;
    root.empty(); root.addClass('tag-ontology-explorer');
    this.stage = root.createDiv('tag-ontology-explorer-stage');
    // The canvas has its own right-click menu.
    this.registerDomEvent(this.stage, 'contextmenu', event => event.preventDefault());
    const overlay = root.createDiv('tag-ontology-overlay'), tools = overlay.createDiv('tag-ontology-tools'), actions = overlay.createDiv('tag-ontology-actions'), recenter = this.recenter = overlay.createDiv('tag-ontology-recenter');
    recenter.hidden = true;
    this.labels = [];
    this.legend = overlay.createDiv('tag-ontology-legend');
    const stopLegend = this.drawLegend();
    this.register(() => stopLegend?.());
    this.status = overlay.createDiv('tag-ontology-status'); this.status.setAttribute('role', 'status');
    // The same buttons in the same places as the graph modes, so switching modes moves nothing; the ones the explorer has no
    // use for stay disabled.
    const unused = (button: HTMLElement) => { button.setAttribute('aria-disabled', 'true'); return button; };
    unused(this.button(actions, 'chevrons-down-up', () => t('explorer.notUsed'), () => {}, 'top'));
    unused(this.button(actions, 'chevrons-up-down', () => t('explorer.notUsed'), () => {}, 'top'));
    this.button(actions, 'scan', () => t('graph.fit'), () => this.fit(), 'top');
    // Clearing the canvas brings back the start screen, like the mind map's Change starting tag. A group the sidebar shows goes
    // with the canvas, so the sidebar draws again.
    this.button(actions, 'home', () => t('explorer.clearCanvas'), () => { this.cy?.elements().remove(); this.changed(); this.owner.native.renderPanel(); }, 'top')
      .addClass('tag-ontology-after-divider');
    this.button(recenter, 'locate-fixed', () => t('graph.centerSelected'), () => { const tag = this.owner.native.selectedTag; if (tag) this.centerOn(tag); }, 'top');
    for (const icon of ['file-text', 'link']) unused(this.button(tools, icon, () => t('explorer.notUsed'), () => {})).addClass('tag-ontology-toggle');
    tools.createDiv('tag-ontology-separator');
    this.button(tools, 'book-open-check', () => t('graph.dictionaryCheck'), () => this.owner.native.checkDictionary());
    tools.createDiv('tag-ontology-separator');
    this.syncModes = graphModeBar(tools, this.owner, this.leaf);
    this.buildStart(root);
    this.measurer = createEl('canvas').getContext('2d') ?? undefined;
    this.readTheme();
    this.owner.native.link(this);
    const { default: cytoscape } = await import('cytoscape');
    if (this.closed) return;
    // No textureOnViewport: zooming out a snapshot of the view leaves blank margins until the gesture ends. Cards are cached as
    // bitmaps anyway, so drawing them every frame stays cheap at canvas sizes people build by hand.
    const cy = this.cy = cytoscape({ container: this.stage, minZoom: 0.1, maxZoom: 3, style: this.style() });
    // The tab can still be laying out when Cytoscape measures its container, and a resized tab needs a new measure too.
    const resize = new ResizeObserver(() => this.onResize());
    resize.observe(this.stage);
    this.register(() => resize.disconnect());
    for (const type of ['pointerdown', 'wheel'] as const) this.registerDomEvent(this.stage, type, () => { this.centering = false; }, { capture: true });
    cy.on('pan zoom', () => { if (!this.centering && !this.moved) { this.moved = true; this.syncRecenter(); } });
    cy.on('tap', 'node[type="tag"]', event => {
      this.owner.native.clickTag(this.tagOf(event), false, this.leaf);
      this.syncRecenter();
    });
    cy.on('dbltap', 'node[type="tag"]', event => this.expand(event.target as NodeSingular, 'children'));
    cy.on('cxttap', 'node[type="tag"]', event => this.tagMenu(event));
    cy.on('tap', 'node[type="note"]', event => this.owner.native.showNote(this.pathOf(event)));
    cy.on('dbltap', 'node[type="note"]', event => this.owner.native.openNote(this.pathOf(event)));
    cy.on('cxttap', 'node[type="note"]', event => this.menu(event, [[t('sidebar.openNote'), 'file-text', () => this.owner.native.openNote(this.pathOf(event))]]));
    cy.on('tap', 'node[type="group"]', event => this.owner.native.showGroup(this.tagOf(event), this));
    cy.on('dbltap', 'node[type="group"]', event => this.takeLatest(this.tagOf(event)));
    cy.on('cxttap', 'node[type="group"]', event => this.menu(event, [[t('sidebar.takeOutLatest', { count: TAKE_OUT }), 'arrow-down-to-line', () => this.takeLatest(this.tagOf(event))]]));
    this.registerEvent(this.app.workspace.on('css-change', () => this.recolor(false)));
    // Obsidian's accent color setting only rewrites the accent variables on <body>, with no css-change, so <body> is watched too.
    const accentWatch = new MutationObserver(() => this.recolor(false));
    accentWatch.observe(this.contentEl.doc.body, { attributes: true, attributeFilter: ['style'] });
    this.register(() => accentWatch.disconnect());
    // A renamed note keeps its card, its place in a group and its sidebar view; deleted ones go on the refresh that follows.
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {
      this.owner.native.noteRenamed(oldPath, file.path);
      if (!this.cy) return;
      this.replace(this.cy.getElementById('note:' + oldPath), 'note:' + file.path, { path: file.path });
      this.changed(false);
    }));
    this.opened = true;
    this.changed();
  }

  // Obsidian calls this when the tab changes size; the observer in onOpen covers the first layout too.
  onResize(): void {
    if (this.isVisible()) this.owner.native.explorer = this;
    const cy = this.cy;
    if (!cy) return;
    cy.resize();
    this.flushPending();
    const node = this.pending ? cy.getElementById(this.pending) : undefined;
    if (!node || !cy.width()) return;
    this.pending = undefined;
    if (node.nonempty()) { this.centering = true; cy.center(node); this.centering = false; }
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    if (visible) this.onResize();
    else if (this.owner.native.explorer === this) this.owner.native.explorer = undefined;
    this.syncModes();
  }

  isVisible() { return this.visible && (this.contentEl.isShown?.() ?? true); }

  private flushPending() {
    if (!this.isVisible()) return;
    if (this.pendingDraw) {
      const operation = this.pendingDraw;
      this.pendingDraw = undefined;
      this.draw(operation);
      return;
    }
    if (this.pendingRecolor) this.recolor(false);
  }

  onunload(): void {
    this.closed = true;
    this.opened = false;
    this.pendingDraw = undefined;
    this.pendingRecolor = false;
    this.labels = [];
    this.owner.native.unlink(this);
    this.cy?.destroy(); this.cy = undefined;
    if (this.owner.native.explorer === this) this.owner.native.explorer = undefined;
    this.owner.native.renderPanel();
    this.contentEl.empty();
  }

  private drawLegend() {
    if (!this.legend) return;
    return renderDepthLegend(this.legend, this.owner.settings, { color: (depth, color) => { void this.owner.setPaletteColor(depth, color); },
      choose: key => { void this.owner.choosePalette(key); }, save: () => this.owner.promptSavePalette() });
  }

  // A dictionary or note edit, or a settings change such as the tag color: cards that lost their place go, groups keep the notes
  // that still carry their tag, and every card says what is true now. Nothing moves.
  draw(operation: string): void {
    this.syncModes();
    const cy = this.cy, model = this.owner.model;
    this.drawLegend();
    if ((operation !== 'refresh' && operation !== 'settings') || !cy || !model) return;
    if (this.opened && !this.isVisible()) {
      this.pendingDraw = this.pendingDraw === 'refresh' || operation === 'refresh' ? 'refresh' : operation;
      return;
    }
    this.pendingDraw = undefined;
    const pruned = pruneCanvas(model, path => this.exists(path), this.onCanvas());
    for (const id of [...pruned.tags.map(tag => 'tag:' + tag), ...pruned.notes.map(path => 'note:' + path), ...pruned.groups.map(tag => 'group:' + tag)]) cy.getElementById(id).remove();
    // Redrawing every card ends in changed(), which refills the groups.
    this.recolor(true);
  }

  refreshLocale(): void {
    for (const update of this.labels) update();
    this.syncModes();
    this.drawLegend();
    this.syncStartText();
    this.cy?.nodes().forEach(node => this.redraw(node));
    this.changed(false);
  }

  // The sidebar's tag is selected on the canvas when its card is there; the start screen offers to continue from it.
  paint(): void {
    this.updateStart();
    const tag = this.owner.native.selectedTag, node = tag ? this.cy?.getElementById('tag:' + tag) : undefined;
    if (node?.nonempty() && !node.selected()) { this.cy!.elements().unselect(); node.select(); }
    this.syncRecenter();
  }

  private syncRecenter() {
    if (!this.recenter) return;
    const tag = this.owner.native.selectedTag, visible = !!tag && !!this.cy?.getElementById('tag:' + tag).nonempty();
    this.recenter.hidden = !visible || (!this.moved && this.centeredTag === tag);
  }

  // Any dictionary tag can be brought onto the canvas.
  has(tag: string): boolean { return !!this.owner.model?.entries.has(tag); }
  // A tag picked in the sidebar search or its links joins the canvas, or comes into view if it is there.
  focusOn(tag: string): void { this.addTag(tag); }
  fit(): void {
    const cy = this.cy;
    if (!cy || cy.nodes().empty()) return;
    this.centering = false; this.moved = true; this.syncRecenter();
    cy.animate({ fit: { eles: cy.elements(), padding: 40 } }, { duration: 300 });
  }

  // The editor renamed a tag: its card and group take the new name where they stand. The reload that follows redraws them.
  renamed(from: string, to: string): void {
    const cy = this.cy;
    if (!cy) return;
    this.replace(cy.getElementById('tag:' + from), 'tag:' + to, { tag: to });
    this.replace(cy.getElementById('group:' + from), 'group:' + to, { tag: to });
    this.changed(false);
  }

  // Cytoscape ids can't change, so a renamed card is a new node with the old one's place, data and selection.
  private replace(old: CollectionReturnValue, id: string, data: Record<string, unknown>) {
    if (old.empty()) return;
    const node = old[0] as NodeSingular, selected = node.selected(), position = { ...node.position() }, kept = { ...node.data() as Record<string, unknown> };
    node.remove();
    const added = this.cy!.add({ group: 'nodes', data: { ...kept, ...data, id }, position });
    if (selected) added.select();
  }

  // The start screen fills an empty canvas: a search, the sidebar's tag to continue from, and the root tags.
  private buildStart(root: HTMLElement) {
    const start = this.start = root.createDiv('tag-ontology-explorer-start');
    this.startHeading = start.createEl('h3');
    this.startHint = start.createEl('p', { cls: 'tag-ontology-muted' });
    const search = this.startSearch = start.createEl('input', { type: 'search' });
    this.syncStartText();
    new TagSuggest(this.app, search, query => (this.owner.model?.suggest(query) ?? []).filter(item => this.owner.model?.entries.has(item.tag)), tag => this.addTag(tag));
    this.continueChip = start.createDiv('tag-ontology-tags');
    start.createDiv('tag-ontology-explorer-roots');
  }

  private syncStartText() {
    this.startHeading?.setText(t('graph.startHeading'));
    this.startHint?.setText(t('graph.startHint'));
    if (!this.startSearch) return;
    const placeholder = t('sidebar.searchPlaceholder');
    this.startSearch.setAttribute('placeholder', placeholder);
    this.startSearch.setAttribute('aria-label', placeholder);
  }

  private updateStart() {
    const start = this.start, model = this.owner.model;
    if (!start || !this.continueChip) return;
    start.hidden = !!this.cy && this.cy.nodes().nonempty();
    this.continueChip.empty();
    const selected = this.owner.native.selectedTag;
    if (model && selected && model.entries.has(selected)) this.chip(this.continueChip, t('graph.continueFrom', { tag: selected }), selected);
    const roots = start.querySelector<HTMLElement>('.tag-ontology-explorer-roots');
    if (!roots) return;
    roots.empty();
    if (!model) return;
    roots.createDiv({ text: t('graph.startRoots'), cls: 'tag-ontology-muted' });
    const list = roots.createDiv('tag-ontology-tags');
    for (const tag of model.roots) this.chip(list, '#' + tag, tag);
  }

  private chip(parent: HTMLElement, text: string, tag: string) {
    const chip = parent.createEl('a', { href: '#', text, cls: 'tag' });
    if (this.owner.settings.customColors) chip.setCssProps({ '--tag-ontology-tags': this.owner.tagColor(tag) });
    chip.addEventListener('click', event => { event.preventDefault(); this.addTag(tag); });
  }

  // Everything that changes what is on the canvas ends here.
  // Rename callbacks pass false: the model is reloaded only after them, and regrouping against the old one would drop a group
  // whose tag or last note was just renamed. The refresh that follows regroups.
  private changed(regroup = true) {
    if (regroup) this.regroup();
    this.syncEdges();
    this.updateStart();
    this.syncRecenter();
    const on = this.onCanvas(), status = this.status;
    if (status) status.textContent = t('explorer.statusLine', {
      tags: tPlural('explorer.countTags', on.tags.size),
      notes: tPlural('sidebar.suggestionNotes', on.notes.size),
      groups: tPlural('explorer.countGroups', on.groups.size),
    });
  }

  // Every group holds its tag's notes that aren't cards on the canvas (groupPaths). A group left empty goes; the sidebar draws
  // again when a group changed, as it may be showing it.
  private regroup() {
    const cy = this.cy, model = this.owner.model;
    if (!cy || !model) return;
    const on = this.onCanvas();
    let moved = false;
    cy.nodes('[type="group"]').forEach(group => {
      // Edits change modified times too, so the order and the times are compared, not only who is in the group.
      const notes = groupPaths(model, group.data('tag') as string, on, path => this.exists(path))
        .map(path => ({ path, mtime: this.mtime(path) })).sort((a, b) => b.mtime - a.mtime);
      const held = group.data('notes') as Dated[];
      if (notes.length === held.length && notes.every((note, i) => note.path === held[i].path && note.mtime === held[i].mtime)) return;
      moved = true;
      if (!notes.length) { group.remove(); return; }
      group.data('notes', notes);
      this.redraw(group);
    });
    if (moved) this.owner.native.renderPanel();
  }

  private exists(path: string) { return this.app.vault.getAbstractFileByPath(path) instanceof TFile; }

  private onCanvas(): OnCanvas {
    const of = (type: string, key: string) => new Set((this.cy?.nodes(`[type="${type}"]`) ?? []).map(node => node.data(key) as string));
    return { tags: of('tag', 'tag'), notes: of('note', 'path'), groups: of('group', 'tag') };
  }

  private taken(): Box[] {
    return (this.cy?.nodes() ?? []).map(node => { const p = node.position(), w = node.data('w') as number, h = node.data('h') as number; return { x1: p.x - w / 2, y1: p.y - h / 2, x2: p.x + w / 2, y2: p.y + h / 2 }; });
  }

  private tagOf(event: EventObject) { return (event.target as NodeSingular).data('tag') as string; }
  private pathOf(event: EventObject) { return (event.target as NodeSingular).data('path') as string; }

  groupNotes(tag: string): Dated[] | undefined {
    const node = this.cy?.getElementById('group:' + tag);
    return node?.nonempty() ? node.data('notes') as Dated[] : undefined;
  }

  // Notes leave the group for cards in a column beside it; a group left empty goes.
  // The notes become cards in a column beside the group, which shrinks by them (see regroup); a group left empty goes.
  takeOut(tag: string, paths: string[]) {
    const cy = this.cy, group = cy?.getElementById('group:' + tag);
    if (!cy || !group?.nonempty()) return;
    const held = new Set((group.data('notes') as Dated[]).map(note => note.path));
    const fresh = paths.filter(path => held.has(path) && cy.getElementById('note:' + path).empty());
    const cards = fresh.map(path => this.noteCard(path));
    const spots = placeColumn(group.position(), 1, cards.map(card => this.size(card)), this.taken());
    this.reveal(fresh.reduce((all, path, i) => all.union(this.addNode('note:' + path, cards[i], { type: 'note', path }, spots[i])), cy.collection()));
  }

  private takeLatest(tag: string) { this.takeOut(tag, (this.groupNotes(tag) ?? []).slice(0, TAKE_OUT).map(note => note.path)); }

  // A tag's own notes: cards beside it, or one group card when there are too many (see grouped).
  private showNotes(node: NodeSingular) {
    const model = this.owner.model, cy = this.cy;
    if (!model || !cy) return;
    const tag = node.data('tag') as string, paths = searchAround(model, tag, this.onCanvas()).notes;
    if (grouped(paths.length)) {
      const notes = paths.map(path => ({ path, mtime: this.mtime(path) })).sort((a, b) => b.mtime - a.mtime);
      const card = this.groupCard(tag, notes), [spot] = placeColumn(node.position(), 1, [this.size(card)], this.taken());
      this.reveal(this.addNode('group:' + tag, card, { type: 'group', tag, notes }, spot));
      return;
    }
    const cards = paths.map(path => this.noteCard(path));
    const spots = placeColumn(node.position(), 1, cards.map(card => this.size(card)), this.taken());
    this.reveal(paths.reduce((all, path, i) => all.union(this.addNode('note:' + path, cards[i], { type: 'note', path }, spots[i])), cy.collection()));
  }

  private mtime(path: string) {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file.stat.mtime : 0;
  }

  // The menu of a note or group card: its own items, then removing it.
  private menu(event: EventObject, items: [title: string, icon: string, action: () => void][]) {
    const node = event.target as NodeSingular, menu = new Menu();
    for (const [title, icon, action] of items) menu.addItem(item => item.setTitle(title).setIcon(icon).onClick(action));
    menu.addSeparator();
    menu.addItem(item => item.setTitle(t('explorer.removeFromCanvas')).setIcon('x').onClick(() => this.remove(node)));
    menu.showAtMouseEvent(event.originalEvent);
  }

  // A removed card takes its lines along; the cards brought out of it stay.
  private remove(node: NodeSingular) {
    const group = node.data('type') === 'group';
    node.remove();
    this.changed();
    if (group) this.owner.native.renderPanel();
  }

  // A card on its own, from the start screen or the sidebar: beside everything else, then in view and selected.
  private addTag(tag: string) {
    const cy = this.cy;
    if (!cy || !this.owner.model?.entries.has(tag)) return;
    let node = cy.getElementById('tag:' + tag);
    if (node.empty()) {
      const card = this.tagCard(tag), first = cy.nodes().empty();
      node = this.addNode('tag:' + tag, card, { type: 'tag', tag }, placeAside(this.taken(), this.size(card)));
      this.changed();
      if (first) { this.centering = true; cy.zoom(1); cy.center(node); this.centering = false; }
    }
    cy.elements().unselect(); node.select();
    this.centerOn(tag, node);
  }

  private centerOn(tag: string, node = this.cy?.getElementById('tag:' + tag)) {
    const cy = this.cy;
    if (!cy || !node?.nonempty()) return;
    this.centeredTag = tag; this.moved = false; this.syncRecenter();
    if (!cy.width()) { this.pending = node.id(); return; }
    this.centering = true;
    cy.animate({ center: { eles: node } }, { duration: 250, complete: () => { this.centering = false; } });
  }

  private expand(node: NodeSingular, kind: Expand) {
    const model = this.owner.model;
    if (!model || !this.cy) return;
    const tags = searchAround(model, node.data('tag') as string, this.onCanvas())[kind];
    const cards = tags.map(tag => this.tagCard(tag));
    const spots = placeColumn(node.position(), kind === 'parents' ? -1 : 1, cards.map(card => this.size(card)), this.taken());
    this.reveal(tags.reduce((added, tag, i) => added.union(this.addNode('tag:' + tag, cards[i], { type: 'tag', tag }, spots[i])), this.cy.collection()));
  }

  // New cards join their lines, and the view moves to them if any landed outside it; the zoom stays.
  private reveal(added: CollectionReturnValue) {
    const cy = this.cy;
    this.changed();
    if (!cy || added.empty()) return;
    const view = cy.extent(), box = added.boundingBox();
    if (box.x1 < view.x1 || box.x2 > view.x2 || box.y1 < view.y1 || box.y2 > view.y2) { this.centering = false; cy.animate({ center: { eles: added } }, { duration: 250 }); }
  }

  private tagMenu(event: EventObject) {
    const model = this.owner.model, node = event.target as NodeSingular;
    if (!model) return;
    const around = searchAround(model, node.data('tag') as string, this.onCanvas()), menu = new Menu();
    const items: [Expand, string, string][] = [
      ['children', t('explorer.expandChildren', { count: around.children.length }), 'git-branch'],
      ['parents', t('explorer.expandParents', { count: around.parents.length }), 'arrow-up-circle'],
      ['related', t('explorer.expandRelated', { count: around.related.length }), 'link'],
    ];
    for (const [kind, title, icon] of items) {
      if (around[kind].length) menu.addItem(item => item.setTitle(title).setIcon(icon).onClick(() => this.expand(node, kind)));
    }
    const notes = around.notes.length;
    if (notes) {
      menu.addSeparator();
      menu.addItem(item => item.setTitle(t('explorer.showNotes', { count: notes })).setIcon('file-text').onClick(() => this.showNotes(node)));
    }
    menu.addSeparator();
    menu.addItem(item => item.setTitle(t('explorer.removeFromCanvas')).setIcon('x').onClick(() => this.remove(node)));
    menu.showAtMouseEvent(event.originalEvent);
  }

  private addNode(id: string, card: Card, data: Record<string, unknown>, position: Point): CollectionReturnValue {
    const image = cardImage(card, this.theme, (text, px, bold) => this.measure(text, px, bold));
    return this.cy!.add({ group: 'nodes', data: { id, ...data, img: image.uri, w: image.width, h: image.height }, position });
  }

  private size(card: Card): Size { return { w: card.width, h: cardHeight(card.rows.length) }; }

  private measure(text: string, px: number, bold: boolean) {
    const ctx = this.measurer;
    if (!ctx) return text.length * px * 0.6;
    ctx.font = `${bold ? '600 ' : ''}${px}px ${this.theme.font}, -apple-system, "Segoe UI", sans-serif`;
    return ctx.measureText(text).width;
  }

  private tagCard(tag: string): Card {
    const model = this.owner.model!, entry = model.entries.get(tag), counts = model.counts(tag);
    if (!this.owner.settings.customColors && entry?.facet && this.facets?.model !== model) {
      this.facets = { model, colors: facetColors([...model.entries.values()].flatMap(each => each.facet ?? [])) };
    }
    const color = this.owner.settings.customColors ? this.owner.tagColor(tag)
      : entry?.facet ? this.facets!.colors.get(entry.facet)! : this.colors.tag;
    return { icon: 'tag', color, title: '#' + tag, sub: t('explorer.cardSub', { detail: entry?.facet ?? t('explorer.conceptFallback'), kind: t('explorer.kindTag') }), width: WIDTH.tag,
      rows: [[t('explorer.rowDirectNotes'), String(counts.direct)], [t('explorer.rowIncludingDescendants'), String(counts.rollup)], [t('explorer.rowChildren'), String(model.children.get(tag)?.length ?? 0)]] };
  }

  private noteCard(path: string): Card {
    const folder = path.split('/').slice(0, -1).join('/') || '/';
    return { icon: 'note', color: this.colors.muted, title: basename(path), sub: t('explorer.cardSub', { detail: folder, kind: t('explorer.kindNote') }), width: WIDTH.note, rows: [[t('explorer.rowModified'), relativeTime(this.mtime(path), Date.now())]] };
  }

  private groupCard(tag: string, notes: Dated[]): Card {
    return { icon: 'group', color: this.colors.accent, title: tPlural('sidebar.suggestionNotes', notes.length), sub: t('explorer.cardSub', { detail: '#' + tag, kind: t('explorer.kindGroup') }), width: WIDTH.group, stacked: true,
      rows: [[t('explorer.rowLatest'), relativeTime(notes[0]?.mtime ?? 0, Date.now())]] };
  }

  private cardOf(node: NodeSingular): Card | undefined {
    const type = node.data('type') as string;
    if (type === 'tag' && this.owner.model?.entries.has(node.data('tag') as string)) return this.tagCard(node.data('tag') as string);
    if (type === 'note') return this.noteCard(node.data('path') as string);
    if (type === 'group') return this.groupCard(node.data('tag') as string, node.data('notes') as Dated[]);
    return undefined;
  }

  private redraw(node: NodeSingular) {
    const card = this.cardOf(node);
    if (!card) return;
    const image = cardImage(card, this.theme, (text, px, bold) => this.measure(text, px, bold));
    node.data({ img: image.uri, w: image.width, h: image.height });
  }

  // Lines follow the dictionary: whatever brought two cards out, the relations between them are drawn.
  private syncEdges() {
    const cy = this.cy, model = this.owner.model;
    if (!cy || !model) return;
    const wanted = new Map(canvasEdges(model, this.onCanvas()).map(edge => [edge.id, edge]));
    cy.edges().filter(edge => !wanted.has(edge.id())).remove();
    for (const edge of wanted.values()) {
      if (cy.getElementById(edge.id).nonempty()) continue;
      cy.add({ group: 'edges', data: { ...edge } });
    }
  }

  private readTheme() {
    const style = getComputedStyle(this.contentEl), read = (name: string, fallback: string) => cssColorToHex(style.getPropertyValue(name)) ?? fallback;
    this.colors = {
      tag: read('--graph-node-tag', FALLBACK.tag), muted: read('--text-muted', FALLBACK.muted), line: read('--graph-line', FALLBACK.line),
      card: read('--background-secondary', FALLBACK.card),
      border: read('--background-modifier-border', FALLBACK.border), text: read('--text-normal', FALLBACK.text), accent: read('--interactive-accent', FALLBACK.accent),
    };
    const { card, border, text, muted } = this.colors;
    this.theme = { card, border, title: text, sub: muted, row: text, divider: border, font: style.getPropertyValue('--font-interface').trim() || 'sans-serif' };
  }

  // A theme, accent or tag color change redraws every card and line style.
  private recolor(force = false) {
    const cy = this.cy;
    if (!cy) return;
    if (this.opened && !this.isVisible()) { this.pendingRecolor = true; return; }
    this.pendingRecolor = false;
    const prevColors = this.colors, prevFont = this.theme.font;
    this.readTheme();
    if (!force && this.colors.tag === prevColors.tag && this.colors.muted === prevColors.muted
      && this.colors.line === prevColors.line && this.colors.card === prevColors.card
      && this.colors.border === prevColors.border && this.colors.text === prevColors.text
      && this.colors.accent === prevColors.accent && this.theme.font === prevFont) {
      return;
    }
    cy.style(this.style());
    cy.nodes().forEach(node => this.redraw(node));
    this.changed();
  }

  private style(): StylesheetJson {
    // Lines carry no labels: the arrow and the dashes say which relation it is, as in the 2D and 3D graphs.
    const { line, accent } = this.colors;
    return [
      { selector: 'node', style: { shape: 'round-rectangle', width: 'data(w)', height: 'data(h)', 'background-image': 'data(img)', 'background-fit': 'none', 'background-clip': 'none', 'background-opacity': 0, 'border-width': 0 } },
      { selector: 'node:selected', style: { 'overlay-color': accent, 'overlay-opacity': 0.18, 'overlay-padding': 4, 'overlay-shape': 'round-rectangle' } },
      { selector: 'node:active', style: { 'overlay-opacity': 0 } },
      { selector: 'edge', style: { width: 1, 'line-color': line, 'curve-style': 'bezier', opacity: 0.8 } },
      { selector: 'edge[kind="broader"]', style: { width: 2, 'line-color': line, 'target-arrow-shape': 'triangle', 'target-arrow-color': line, opacity: 1 } },
      { selector: 'edge[kind="related"]', style: { width: 1.6, 'line-style': 'dashed', 'line-dash-pattern': [6, 4], 'line-color': accent, opacity: 1 } },
    ];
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
