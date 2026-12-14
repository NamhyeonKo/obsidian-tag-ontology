import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { SourceTextModule, SyntheticModule, createContext } from 'node:vm';
import { transform } from 'esbuild';
import * as THREE from 'three';
import { Ontology } from 'tag-ontology';
import * as view from 'tag-ontology/view';
import * as settings from '../src/settings.ts';
import * as focusMode from '../src/focus-mode.ts';
import * as nodeSizing from '../src/node-sizing.ts';

interface Node { id: string; x: number; y: number; z: number; degree?: number; weight?: number; radius: number }
interface Renderer {
  three: typeof THREE; graph: { scene(): THREE.Scene; pauseAnimation(): void; graphData?(data: unknown): void }; nodes: Map<string, Node>;
  status?: { setText(text: string): void };
  draw(operation: string): void; setVisible(visible: boolean): void; pendingDraw?: string;
  links: { source: string | Node; target: string | Node; kind: string }[];
  lines: THREE.LineSegments; dashes: THREE.LineSegments; cone: THREE.ConeGeometry; arrowMaterial: THREE.MeshLambertMaterial;
  arrows: THREE.InstancedMesh; pointed?: unknown[]; thickLinks?: THREE.InstancedMesh;
  cylinder?: THREE.CylinderGeometry; thickLinkMaterial?: THREE.MeshLambertMaterial;
  dotsDirty?: boolean; linksDirty?: boolean;
  buildLinks(): void; placeLinks(): void; colorLinks(): void; frame(): void; sync3d(change: string): void; onunload(): void;
}
async function setup(owner: object = {}) {
  const context = createContext({ performance: { now: () => 0 }, window: { setTimeout: () => 0, clearTimeout: () => {} } });
  const code = await transform(readFileSync(new URL('../src/graph3d.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm', target: 'es2022' });
  const module = new SourceTextModule(code.code, { context });
  await module.link(specifier => {
    const exports = specifier === 'obsidian' ? { Component: class {}, ItemView: class {}, Setting: class {}, TFile: class {}, debounce: () => Object.assign(() => {}, { cancel() {}, run() {} }), setIcon() {}, setTooltip() {} }
      : specifier === './legend.ts' ? { renderDepthLegend() {} }
      : specifier === './graph-modes.ts' ? { graphModeBar() {} }
      : specifier === './controls3d.ts' ? { Controls3D: class { sync() {} refreshLocale() {} destroy() {} } }
      : specifier === './native.ts' ? { DOUBLE_CLICK_MS: 200 }
      : specifier === './settings.ts' ? { ...settings }
      : specifier === './focus-mode.ts' ? { ...focusMode }
      : specifier === './node-sizing.ts' ? { ...nodeSizing }
      : specifier === 'tag-ontology/view' ? { ...view }
      : {};
    return new SyntheticModule(Object.keys(exports), function () { for (const [name, value] of Object.entries(exports)) this.setExport(name, value); }, { context });
  });
  await module.evaluate();
  const Canvas = (module.namespace as unknown as { Graph3DCanvas: new(root: object, owner: object, leaf: object) => Renderer }).Graph3DCanvas;
  const canvas = new Canvas({ isShown: () => true }, owner, {}), scene = new THREE.Scene();
  canvas.three = THREE; canvas.graph = { scene: () => scene, pauseAnimation() {}, graphData() {} };
  canvas.status = { setText() {} };
  canvas.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial());
  canvas.dashes = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineDashedMaterial());
  canvas.cone = new THREE.ConeGeometry(1, 1, 8); canvas.arrowMaterial = new THREE.MeshLambertMaterial();
  canvas.nodes = new Map([['a', { id: 'a', x: 0, y: 0, z: 0, radius: 1 }], ['b', { id: 'b', x: 20, y: 10, z: 5, radius: 1 }]]);
  canvas.links = [{ source: 'a', target: 'b', kind: 'broader' }, { source: 'b', target: 'a', kind: 'related' }];
  canvas.buildLinks();
  return canvas;
}

test('camera-only frames do not rebuild or upload stationary 3D link geometry', async () => {
  const c = await setup(), position = c.lines.geometry.getAttribute('position') as THREE.BufferAttribute;
  const version = position.version, arrows = c.arrows.instanceMatrix.version;
  for (let frame = 0; frame < 120; frame++) c.placeLinks();
  assert.equal(position.version, version); assert.equal(c.arrows.instanceMatrix.version, arrows);
  c.nodes.get('b')!.x = 30; c.placeLinks();
  assert.equal(position.version, version + 1); assert.equal(position.array[3], 30);
  assert.equal(c.arrows.instanceMatrix.version, arrows + 1);
});

test('changing topology refreshes 3D link buffers even when all positions are unchanged', async () => {
  const c = await setup();
  c.links = [{ source: 'b', target: 'a', kind: 'broader' }]; c.buildLinks();
  assert.deepEqual([...c.lines.geometry.getAttribute('position').array], [20, 10, 5, 0, 0, 0]);
  assert.equal(c.dashes.geometry.getAttribute('position').count, 0);
});

test('hidden 3D updates are coalesced and a full refresh is flushed on return', async () => {
  const c = await setup(), nodes = c.nodes;
  c.draw('refresh'); c.draw('filter');
  assert.equal(c.pendingDraw, 'refresh'); assert.equal(c.nodes, nodes);
  const operations: string[] = [];
  c.draw = operation => { operations.push(operation); };
  c.setVisible(true);
  assert.deepEqual(operations, ['refresh']); assert.equal(c.pendingDraw, undefined);
  c.setVisible(false); c.setVisible(true);
  assert.deepEqual(operations, ['refresh'], 'unchanged visibility must not force another redraw');
});

test('settings redraws reuse base graphData and do not drop queued vault refreshes', async () => {
  let baseBuilds = 0;
  const model = new Ontology({ root: { description: '', broader: [] } }, [{ path: 'A.md', tags: ['root'] }]);
  const owner = {
    model,
    settings: { ...settings.DEFAULT_SETTINGS },
    native: { selectedTag: undefined },
    tagColor: () => '#123456',
    graphData: () => { baseBuilds++; return { nodes: { 'A.md': { type: '', links: { '#root': true } }, '#root': { type: 'tag', links: {} } }, numLinks: 0 }; },
  };
  const c = await setup(owner);
  c.setVisible(true);
  c.draw('refresh');
  assert.equal(baseBuilds, 1);

  c.draw('settings');
  assert.equal(baseBuilds, 1, 'settings redraws do not rebuild vault graphData');

  c.setVisible(false);
  c.draw('refresh');
  c.draw('settings');
  assert.equal(c.pendingDraw, 'refresh', 'pending note/vault refresh is preserved across subsequent settings redraw');
  c.setVisible(true);
  assert.equal(baseBuilds, 2);
});

class El {
  children: El[] = []; classes = new Set<string>(); attrs: Record<string, string> = {}; hidden = false; text = '';
  events = new Map<string, ((e?: unknown) => void)[]>();
  doc = { body: { style: '' }, addEventListener() {} };
  createDiv(cls = '') { const child = new El(); for (const c of cls.split(' ')) if (c) child.classes.add(c); this.children.push(child); return child; }
  createEl(_tag: string, opts?: { cls?: string; text?: string }) { const child = this.createDiv(opts?.cls); if (opts?.text !== undefined) child.text = opts.text; return child; }
  setText(t: string) { this.text = t; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; }
  setCssProps() {}
  querySelectorAll() { return []; } querySelector() { return null; }
  addClass(cls: string) { this.classes.add(cls); } removeClass(cls: string) { this.classes.delete(cls); }
  hasClass(cls: string) { return this.classes.has(cls); }
  toggleClass(cls: string, on: boolean) { if (on) this.classes.add(cls); else this.classes.delete(cls); }
  toggle(show: boolean) { this.hidden = !show; }
  empty() { this.children = []; } isShown() { return true; }
  get clientWidth() { return 800; } get clientHeight() { return 600; }
  addEventListener(type: string, fn: (e?: unknown) => void) { const list = this.events.get(type) ?? []; list.push(fn); this.events.set(type, list); }
  removeEventListener(type: string, fn: (e?: unknown) => void) { const list = this.events.get(type); if (list) this.events.set(type, list.filter(item => item !== fn)); }
  all(): El[] { return [this, ...this.children.flatMap(c => c.all())]; }
}

async function openCanvas(opts: {
  owner: object;
  fakeGraph: object | (() => object);
  visible?: boolean;
  now?: () => number;
  cssVar?: (name: string) => string;
  onMutationObserver?: (cb: () => void) => void;
  SpriteText?: unknown;
}) {
  const root = new El();
  const context = createContext({
    performance: { now: () => opts.now?.() ?? 0 },
    window: { setTimeout: () => 0, clearTimeout: () => {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    MutationObserver: class { constructor(cb: () => void) { opts.onMutationObserver?.(cb); } observe() {} disconnect() {} },
    getComputedStyle: () => ({ getPropertyValue: (name: string) => opts.cssVar?.(name) ?? '' }),
    createEl: () => ({ getContext: () => ({ fillRect() {}, measureText: () => ({ width: 20 }) }) }),
  });
  const code = await transform(readFileSync(new URL('../src/graph3d.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm', target: 'es2022' });
  const threeMock = { ...THREE, ...(opts.SpriteText ? { SpriteText: opts.SpriteText } : {}), ForceGraph3D: class { constructor() { return typeof opts.fakeGraph === 'function' ? (opts.fakeGraph as () => object)() : opts.fakeGraph; } } };
  const module = new SourceTextModule(code.code, {
    context,
    importModuleDynamically: async () => {
      const m = new SyntheticModule(Object.keys(threeMock), function () { for (const [k, v] of Object.entries(threeMock)) this.setExport(k, v); }, { context });
      await m.link(() => { throw new Error('unexpected'); }); await m.evaluate(); return m;
    },
  });
  const toggles = new Map<string, (value: unknown) => void>(), toggleValues = new Map<string, unknown>(), buttons = new Map<string, () => void>(), resetButtons: (() => void)[] = [];
  const control = (name: string) => {
    const api = {
      setPlaceholder() { return api; },
      addOption() { return api; },
      setValue(value: unknown) { toggleValues.set(name, value); return api; },
      setLimits() { return api; }, setInstant() { return api; },
      onChange(fn: (value: unknown) => void) { toggles.set(name, fn); return api; },
      setButtonText(label: string) { name = label; return api; },
      onClick(fn: () => void) { buttons.set(name, fn); if (name === 'Restore defaults') resetButtons.push(fn); return api; },
    };
    return api;
  };
  class TFile { path = ''; extension = ''; }
  const obsidianExports = {
    Component: class { register() {} registerEvent() {} registerDomEvent(el: El, type: string, fn: (e?: unknown) => void) { el.addEventListener(type, fn); } },
    ItemView: class {},
    TFile,
    Setting: class {
      name = ''; nameEl = new El(); settingEl = new El();
      setName(name: string) { this.name = name; return this; }
      addSearch(fn: (c: ReturnType<typeof control>) => void) { fn(control(this.name || 'search')); return this; }
      addToggle(fn: (c: ReturnType<typeof control>) => void) { fn(control(this.name)); return this; }
      addSlider(fn: (c: ReturnType<typeof control>) => void) { fn(control(this.name)); return this; }
      addDropdown(fn: (c: ReturnType<typeof control>) => void) { fn(control(this.name)); return this; }
      addButton(fn: (c: ReturnType<typeof control>) => void) { fn(control(this.name)); return this; }
    },
    debounce: (fn: () => void) => Object.assign(() => fn(), { cancel() {}, run() {} }),
    setIcon(el: El, id: string) { el.attrs.icon = id; },
    setTooltip(el: El, text: string) { el.attrs['aria-label'] = text; },
  };
  const controlsCode = await transform(readFileSync(new URL('../src/controls3d.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm', target: 'es2022' });
  const controlsModule = new SourceTextModule(controlsCode.code, { context });
  await controlsModule.link(specifier => {
    const exports = specifier === 'obsidian' ? obsidianExports
      : specifier === './settings.ts' ? { ...settings }
      : specifier === './focus-mode.ts' ? { ...focusMode }
      : specifier === './node-sizing.ts' ? { ...nodeSizing }
      : specifier === 'tag-ontology/view' ? { ...view }
      : {};
    return new SyntheticModule(Object.keys(exports), function () { for (const [k, v] of Object.entries(exports)) this.setExport(k, v); }, { context });
  });
  await controlsModule.evaluate();
  await module.link(specifier => {
    const exports = specifier === 'obsidian' ? obsidianExports
      : specifier === './legend.ts' ? { renderDepthLegend() {} }
      : specifier === './graph-modes.ts' ? { graphModeBar() { return () => {}; } }
      : specifier === './controls3d.ts' ? controlsModule.namespace as Record<string, unknown>
      : specifier === './native.ts' ? { DOUBLE_CLICK_MS: 200 }
      : specifier === './settings.ts' ? { ...settings }
      : specifier === './focus-mode.ts' ? { ...focusMode }
      : specifier === './node-sizing.ts' ? { ...nodeSizing }
      : specifier === 'tag-ontology/view' ? { ...view }
      : {};
    return new SyntheticModule(Object.keys(exports), function () { for (const [k, v] of Object.entries(exports)) this.setExport(k, v); }, { context });
  });
  await module.evaluate();
  const Canvas = (module.namespace as unknown as {
    Graph3DCanvas: new(root: El, owner: object, leaf: object) => Renderer & { ball: THREE.SphereGeometry; open(): Promise<void>; focusOn(tag: string): void; fit(): void; paint(): void; unload?(): void; onunload(): void };
  }).Graph3DCanvas;
  const canvas = new Canvas(root, opts.owner, {});
  canvas.setVisible(opts.visible ?? true);
  await canvas.open();
  return { canvas, root, toggles, toggleValues, buttons, resetButtons, TFile };
}

test('recenter button tracks 3D focus, tween arrival, user camera change, wheel interrupt, fit, and expand', async () => {
  const controlListeners = new Map<string, Set<() => void>>();
  let camPos = { x: 0, y: 0, z: 200 }, lastTarget: { x: number; y: number; z: number } | undefined;
  let alphaMin = 0, cooldownTicks = Infinity;
  let onDrag: ((item: unknown, translate: { x: number; y: number; z: number }) => void) | undefined, onDragEnd: ((item: unknown) => void) | undefined, onTick: (() => void) | undefined;
  const fakeGraph = {
    backgroundColor() { return this; }, showNavInfo() { return this; }, nodeLabel() { return this; }, nodeRelSize() { return this; },
    nodeVal() { return this; }, nodeThreeObject() { return this; }, linkVisibility() { return this; }, onNodeHover() { return this; },
    onNodeClick() { return this; },
    onNodeDrag(fn: (item: unknown, translate: { x: number; y: number; z: number }) => void) { onDrag = fn; return this; },
    onNodeDragEnd(fn: (item: unknown) => void) { onDragEnd = fn; return this; },
    onEngineTick(fn: () => void) { onTick = fn; return this; },
    cooldownTime() { return this; },
    cooldownTicks(v?: number) { if (v === undefined) return cooldownTicks; cooldownTicks = v; return this; },
    d3AlphaMin(v?: number) { if (v === undefined) return alphaMin; alphaMin = v; return this; },
    width() { return this; }, height() { return this; },
    d3Force: () => ({ strength() { return this; }, distance() { return this; } }),
    d3ReheatSimulation() {}, pauseAnimation() {}, resumeAnimation() {},
    scene: () => Object.assign(new THREE.Scene(), { fog: undefined, onBeforeRender: undefined }),
    camera: () => ({ position: camPos, fov: 45, aspect: 1.33, matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] } }),
    controls: () => ({
      target: { x: 0, y: 0, z: 0 },
      addEventListener(type: string, fn: () => void) { const s = controlListeners.get(type) ?? new Set(); s.add(fn); controlListeners.set(type, s); },
      removeEventListener(type: string, fn: () => void) { controlListeners.get(type)?.delete(fn); },
    }),
    cameraPosition(pos?: { x: number; y: number; z: number }, lookAt?: { x: number; y: number; z: number }) {
      if (!pos) return { ...camPos };
      lastTarget = pos; void lookAt; return this;
    },
    graphData() { return this; },
    renderer: () => ({ forceContextLoss() {}, dispose() {} }), _destructor() {},
  };
  let now = 0;
  let saved = 0;
  const model = new Ontology({ root: { description: '', broader: [] }, leaf: { description: '', broader: ['root'] } }, []);
  const owner = {
    model,
    settings: { ...settings.DEFAULT_SETTINGS },
    saveState() { saved++; },
    native: { selectedTag: 'root' as string | undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({ nodes: { '#root': { type: 'tag', links: {} }, '#leaf': { type: 'tag', links: {} } }, numLinks: 0 }),
  };
  const { canvas: c, root, toggles, toggleValues, buttons } = await openCanvas({ owner, fakeGraph, now: () => now });
  const recenter = root.all().find(el => el.classes.has('tag-ontology-recenter'))!;
  const recenterBtn = root.all().find(el => el.attrs['aria-label'] === 'Center on selected tag')!;
  const emitChange = () => controlListeners.get('change')?.forEach(fn => fn());

  assert.equal(recenter.hidden, false, 'shown initially when a tag is already selected without focusing');
  c.nodes.get('#root')!.x = 0; c.nodes.get('#root')!.y = 0; c.nodes.get('#root')!.z = 0;
  recenterBtn.events.get('click')![0]();
  assert.equal(recenter.hidden, true, 'hides when clicking recenter flies to selected tag');

  // Simulate mid-flight tween updates even past nominal duration until destination arrival.
  now = 1500;
  emitChange();
  assert.equal(recenter.hidden, true, 'ignores late tween frames while still away from destination');
  camPos = { ...lastTarget! };
  emitChange();
  assert.equal(recenter.hidden, true, 'arriving at destination completes flight without marking moved');

  camPos = { x: camPos.x + 15, y: camPos.y, z: camPos.z };
  emitChange();
  assert.equal(recenter.hidden, false, 'user orbit or pan shows recenter');

  c.focusOn('root');
  assert.equal(recenter.hidden, true);
  const stage = root.all().find(el => el.classes.has('tag-ontology-3d-stage'))!;
  stage.events.get('wheel')![0]();
  emitChange();
  assert.equal(recenter.hidden, false, 'wheel clears active flight target and shows recenter');

  c.focusOn('root');
  assert.equal(recenter.hidden, true);
  c.draw('expand:root');
  assert.equal(recenter.hidden, false, 'sidebar expand marks layout moved');

  owner.native.selectedTag = 'leaf';
  c.paint();
  assert.equal(recenter.hidden, true, 'hides when the selected tag is collapsed out of view');

  // With dragTension3d on (default), dragging lifts alphaMin so settled layouts wake up and restores it on post-drag tick.
  const dragged = c.nodes.get('#root')! as Node & { fx?: number };
  assert.equal(alphaMin, 0.001);
  onDrag!(dragged, { x: 10, y: 0, z: 0 });
  assert.equal(alphaMin, 0);
  assert.equal(cooldownTicks, Infinity);
  onTick!();
  assert.equal(alphaMin, 0, 'keeps alphaMin off while dragging');
  onDragEnd!(dragged);
  assert.equal(alphaMin, 0, 'waits for a physics tick to raise alpha before restoring alphaMin');
  onTick!();
  assert.equal(alphaMin, 0.001, 'restores alphaMin after post-drag tick');

  const sections = root.all().filter(el => el.classes.has('graph-control-section'));
  assert.equal(sections.length, 3);
  assert.ok(sections.every(el => !el.classes.has('is-collapsed')), 'Filters, Display, and Forces sections open expanded by default');
  // With dragTension3d off, dragging stops the simulation and pins the released node to spring back cleanly.
  toggles.get('Drag tension')!(false);
  assert.equal(owner.settings.dragTension3d, false);
  assert.equal(saved, 1);
  onDrag!(dragged, { x: 10, y: 0, z: 0 });
  assert.equal(cooldownTicks, 0);
  onDragEnd!(dragged);
  assert.equal(cooldownTicks, Infinity);
  assert.equal(dragged.fx, dragged.x);
  buttons.get('Restore defaults')!();
  assert.equal(owner.settings.dragTension3d, true);
  assert.equal(toggleValues.get('Drag tension'), true);
  assert.equal(dragged.fx, undefined, 're-enabling drag tension clears active return springs cleanly');
  assert.equal(saved, 2);

  // Turning tension off before release skips spring-back when no home was recorded, and turning it back on mid-drag restores cooldown.
  const state = c as unknown as { homes: Map<unknown, unknown>; springs: Map<unknown, unknown> };
  dragged.fx = undefined;
  onDrag!(dragged, { x: 10, y: 0, z: 0 });
  assert.equal(alphaMin, 0);
  toggles.get('Drag tension')!(false);
  assert.equal(alphaMin, 0.001);
  onDragEnd!(dragged);
  assert.equal(dragged.fx, undefined);
  assert.equal(state.springs.size, 0, 'does not queue a spring without a pre-drag home');

  onDrag!(dragged, { x: 10, y: 0, z: 0 });
  assert.equal(cooldownTicks, 0);
  toggles.get('Drag tension')!(true);
  assert.equal(cooldownTicks, Infinity, 'restores cooldown even when tension turns on before release');
  assert.equal(state.homes.size, 0, 'clears off-mode drag homes when tension turns on');
  onDragEnd!(dragged);

  lastTarget = undefined;
  c.fit();
  assert.ok(lastTarget, 'public fit() frames 3D graph for Home action');
  c.onunload();
});

test('3D node labels are created lazily when visible, ignore pointer raycasts, and dispose on removal', async () => {
  const model = new Ontology({ tag: { description: '', broader: [] }, far: { description: '', broader: [] } }, [{ path: 'Note.md', tags: ['tag'] }]);
  const owner = {
    model,
    settings: { ...settings.DEFAULT_SETTINGS, focus: false },
    native: { selectedTag: undefined },
    tagColor: () => '#123456',
    graphData: () => ({
      nodes: {
        '#tag': { type: 'tag', links: {} },
        '#far': { type: 'tag', links: {} },
        'Note.md': { type: '', links: { '#tag': true } },
      },
      numLinks: 1,
    }),
  };
  const c = await setup(owner);
  const internal = c as unknown as {
    ball: THREE.SphereGeometry;
    pickMaterial: THREE.MeshBasicMaterial;
    litDotMaterial: THREE.MeshLambertMaterial;
    fadedDotMaterial: THREE.MeshLambertMaterial;
    litDots?: THREE.InstancedMesh;
    fadedDots?: THREE.InstancedMesh;
    forward: THREE.Vector3;
    nodes: Map<string, { id: string; type: string; tag?: string; name: string; degree: number; radius: number; x?: number; y?: number; z?: number; dot?: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; label?: THREE.Sprite }>;
    nodeObject(item: { id: string; type: string; tag?: string; name: string; degree: number; radius: number; dot?: THREE.Mesh; label?: THREE.Sprite }): THREE.Object3D;
    buildDots(): void;
    frame(): void;
  };
  let createdLabels = 0;
  let disposedMaps = 0, disposedLabelMaterials = 0;
  class SpriteTextStub extends THREE.Sprite {
    fontFace = ''; fontSize = 0;
    private _color = '';
    get color() { return this._color; }
    set color(value: string) { this._color = value; }
    constructor(_text = '', _height = 1, color = '') {
      const mat = new THREE.SpriteMaterial();
      mat.map = { dispose() { disposedMaps++; } } as unknown as THREE.Texture;
      const origDispose = mat.dispose.bind(mat);
      mat.dispose = () => { disposedLabelMaterials++; origDispose(); };
      super(mat);
      this._color = color;
      createdLabels++;
    }
  }
  c.three = { ...THREE, SpriteText: SpriteTextStub } as unknown as typeof THREE;
  internal.ball = new THREE.SphereGeometry(1, 16, 12);
  internal.pickMaterial = new THREE.MeshBasicMaterial({ visible: false });
  internal.litDotMaterial = new THREE.MeshLambertMaterial();
  internal.fadedDotMaterial = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.2 });
  internal.forward = new THREE.Vector3();

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
  camera.position.set(0, 0, 50);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  Object.assign(c.graph, {
    camera: () => camera,
    controls: () => ({ target: new THREE.Vector3(0, 0, 0) }),
    height: () => 600,
  });

  type TestNode = { id: string; type: string; tag?: string; name: string; degree: number; radius: number; x?: number; y?: number; z?: number; dot?: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; label?: THREE.Sprite };
  const nearTag: TestNode = { id: '#tag', type: 'tag', tag: 'tag', name: '#tag', degree: 1, radius: 1.5, x: 0, y: 0, z: 0 };
  const nearNote: TestNode = { id: 'Note.md', type: 'note', name: 'Note', degree: 1, radius: 1.2, x: 0, y: 0, z: 0 };
  const farTag: TestNode = { id: '#far', type: 'tag', tag: 'far', name: '#far', degree: 1, radius: 1.5, x: 0, y: 0, z: -900 };
  const groups = new Map<string, THREE.Object3D>();
  internal.nodes = new Map([nearTag, nearNote, farTag].map(item => {
    groups.set(item.id, internal.nodeObject(item));
    return [item.id, item];
  }));
  internal.buildDots();

  assert.equal(createdLabels, 0, 'nodeObject does not eagerly build SpriteText canvases');
  internal.frame();
  assert.equal(internal.litDots!.count, 3, 'all nodes draw in a single instanced mesh when unlit');
  assert.equal(internal.fadedDots!.count, 0);
  assert.equal(createdLabels, 2, 'frame builds SpriteText only for visible near nodes');
  assert.ok(nearTag.label && nearNote.label, 'near nodes receive lazy labels');
  assert.equal(farTag.label, undefined, 'far unlit nodes keep no SpriteText texture');

  // Stationary frames reuse instanced dot buffers without re-uploading.
  const dotVersion = internal.litDots!.instanceMatrix.version;
  internal.frame();
  assert.equal(internal.litDots!.instanceMatrix.version, dotVersion, 'camera-only frame skips instanced dot upload');

  for (const item of [nearTag, nearNote]) {
    const group = groups.get(item.id)!;
    item.label!.scale.set(12, 2.2, 1);
    group.updateMatrixWorld(true);

    const ray = new THREE.Raycaster();
    // Aiming at the invisible pick sphere still hits the mesh while instanced render spheres ignore raycasts.
    const dotNdc = new THREE.Vector3(0, 0, 0).project(camera);
    ray.setFromCamera(new THREE.Vector2(dotNdc.x, dotNdc.y), camera);
    const dotHits = ray.intersectObject(group, true);
    assert.equal(dotHits[0]?.object, item.dot, `${item.type} invisible pick sphere is clickable`);
    assert.deepEqual(ray.intersectObject(internal.litDots!, true), [], 'instanced render dots ignore raycasts');

    // Aiming at the hanging label hits nothing (passes through).
    const labelPos = new THREE.Vector3(0, -(item.radius + 1.5), 0).project(camera);
    ray.setFromCamera(new THREE.Vector2(labelPos.x, labelPos.y), camera);
    assert.deepEqual(ray.intersectObject(group, true), [], `${item.type} label ignores raycasts`);
  }

  // Focus splits nodes between lit and faded instanced meshes and updates fadedDots.instanceColor cleanly.
  const painted = c as unknown as { paint(): void };
  owner.settings.focusMode = 'branch+notes';
  (owner.native as { selectedTag?: string }).selectedTag = 'tag';
  c.setVisible(true);
  c.draw('refresh');
  // Simulate ThreeDigest's recursive child deallocation when a node leaves graphData().
  let disposedBall = 0, disposedPickMaterials = 0;
  const origBallDispose = internal.ball.dispose.bind(internal.ball);
  internal.ball.dispose = () => { disposedBall++; origBallDispose(); };
  const origPickDispose = internal.pickMaterial.dispose.bind(internal.pickMaterial);
  internal.pickMaterial.dispose = () => { disposedPickMaterials++; origPickDispose(); };
  const removedGroup = groups.get('Note.md')!;
  c.graph.graphData = () => {
    removedGroup.traverse(obj => {
      const mesh = obj as THREE.Object3D & { geometry?: { dispose(): void }; material?: { dispose(): void } };
      mesh.geometry?.dispose(); mesh.material?.dispose();
    });
  };
  // Put coordinates back on the freshly mapped nodes so paint()/placeDots() populates both instanced meshes.
  for (const [id, pos] of [['#tag', [0, 0, 0]], ['Note.md', [0, 0, 0]], ['#far', [0, 0, -900]]] as const) {
    const node = internal.nodes.get(id)!; node.x = pos[0]; node.y = pos[1]; node.z = pos[2];
  }
  painted.paint();
  assert.equal(internal.litDots!.count, 2, 'focused tag and its note stay in litDots');
  assert.equal(internal.fadedDots!.count, 1, 'unfocused node moves to fadedDots');
  assert.ok(internal.fadedDots!.instanceColor, 'fadedDots acquires instanceColor when populated');
  owner.settings.focusMode = 'off';
  painted.paint();
  assert.equal(internal.litDots!.count, 3);
  assert.equal(internal.fadedDots!.count, 0, 'clearing focus empties fadedDots');

  // Removing a node detaches dot/label before graphData() so ThreeDigest never disposes shared geometry/material.
  owner.settings.showNotes = false;
  c.draw('filter');
  assert.equal(removedGroup.children.length, 0, 'removed node detaches pick sphere and label before graphData');
  assert.equal(disposedBall, 0, 'shared sphere geometry stays alive across node removals');
  assert.equal(disposedPickMaterials, 0, 'shared pick material stays alive across node removals');
  assert.equal(disposedMaps, 1, 'removed node label texture is disposed');
  assert.equal(disposedLabelMaterials, 1, 'removed node label material is disposed');
  assert.equal(internal.litDots!.count, 2, 'instanced dots rebuild to match remaining nodes');
});

test('3D uses lightweight sphere geometry, defers hidden recolors, skips redundant label redraws, and handles WebGL context loss', async () => {
  const canvasEl = new El();
  let paused = 0, resumed = 0, bgCalls = 0, mutationCb: (() => void) | undefined;
  let cssVars: Record<string, string> = {
    '--graph-node': '#b8b8b8', '--graph-node-tag': '#55c26a', '--graph-line': '#5a5a5a',
    '--graph-text': '#dadada', '--background-primary': '#1e1e1e', '--interactive-accent': '#8b6cef', '--font-interface': 'Inter',
  };
  let labelColorSets = 0, labelFontSets = 0;
  class SpriteTextStub extends THREE.Sprite {
    private _color = ''; private _fontFace = ''; fontSize = 0;
    get color() { return this._color; }
    set color(value: string) { labelColorSets++; this._color = value; }
    get fontFace() { return this._fontFace; }
    set fontFace(value: string) { labelFontSets++; this._fontFace = value; }
    constructor(_text = '', _height = 1, color = '') { super(new THREE.SpriteMaterial()); this._color = color; }
  }
  const fakeGraph = {
    backgroundColor() { bgCalls++; return this; }, showNavInfo() { return this; }, nodeLabel() { return this; }, nodeRelSize() { return this; },
    nodeVal() { return this; }, nodeThreeObject() { return this; }, linkVisibility() { return this; }, onNodeHover() { return this; },
    onNodeClick() { return this; }, onNodeDrag() { return this; }, onNodeDragEnd() { return this; }, onEngineTick() { return this; },
    cooldownTime() { return this; }, cooldownTicks() { return this; }, d3AlphaMin() { return this; },
    width() { return this; }, height() { return this; },
    d3Force: () => ({ strength() { return this; }, distance() { return this; } }),
    d3ReheatSimulation() {},
    pauseAnimation() { paused++; }, resumeAnimation() { resumed++; },
    scene: () => Object.assign(new THREE.Scene(), { fog: undefined, onBeforeRender: undefined }),
    camera: () => ({ position: { x: 0, y: 0, z: 200 }, fov: 45, aspect: 1.33, matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] } }),
    controls: () => ({ target: { x: 0, y: 0, z: 0 }, addEventListener() {}, removeEventListener() {} }),
    cameraPosition: () => ({ x: 0, y: 0, z: 200 }),
    graphData() { return this; },
    renderer: () => ({
      domElement: canvasEl,
      forceContextLoss() {
        for (const fn of canvasEl.events.get('webglcontextlost') ?? []) fn({ preventDefault() { unloadPrevented = true; } });
      },
      dispose() {},
    }),
    _destructor() {},
  };
  let unloadPrevented = false;
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const owner = {
    model, settings: { ...settings.DEFAULT_SETTINGS },
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({ nodes: { '#root': { type: 'tag', links: {} } }, numLinks: 0 }),
  };
  const { canvas: c } = await openCanvas({
    owner, fakeGraph, SpriteText: SpriteTextStub,
    cssVar: name => cssVars[name] ?? '',
    onMutationObserver: cb => { mutationCb = cb; },
  });

  // Lightweight sphere tessellation (~8.5x fewer triangles than 48x32).
  assert.ok(c.ball.parameters.widthSegments <= 16 && c.ball.parameters.heightSegments <= 12, 'uses lightweight sphere segments');

  // Attach a label to #root and verify accent-only body style changes do not regenerate label canvases.
  const rootNode = c.nodes.get('#root')! as Node & { label?: SpriteTextStub };
  rootNode.label = new SpriteTextStub('#root', 2.2, '#dadada');
  const bgBefore = bgCalls;
  cssVars = { ...cssVars, '--interactive-accent': '#ff0000' };
  mutationCb!();
  assert.equal(labelColorSets, 0, 'accent-only change does not redraw SpriteText canvases');
  assert.equal(labelFontSets, 0, 'unchanged font does not redraw SpriteText canvases');
  assert.equal(bgCalls, bgBefore, 'unchanged background does not reset renderer background');

  // Hidden recolor is deferred until visible again.
  c.setVisible(false);
  cssVars = { ...cssVars, '--graph-text': '#ffffff', '--background-primary': '#000000' };
  mutationCb!();
  assert.equal(labelColorSets, 0, 'hidden 3D defers recolor until shown');
  assert.equal(bgCalls, bgBefore);
  c.setVisible(true);
  assert.equal(labelColorSets, 1, 'deferred recolor updates text color once visible');
  assert.equal(bgCalls, bgBefore + 1);

  // Font change updates fontFace and refreshes unscaled label base size without touching text color.
  rootNode.label.scale.set(9, 2.5, 1);
  cssVars = { ...cssVars, '--font-interface': 'Pretendard' };
  mutationCb!();
  assert.equal(labelFontSets, 1, 'font change updates existing SpriteText fontFace');
  assert.equal(labelColorSets, 1, 'font-only change does not re-set text color');
  assert.deepEqual({ ...(rootNode.label.userData.base as { x: number; y: number }) }, { x: 9, y: 2.5 });

  // WebGL context loss prevents default and pauses animation; restore resumes only when visible.
  let prevented = false;
  const lostListeners = canvasEl.events.get('webglcontextlost') ?? [];
  const restoredListeners = canvasEl.events.get('webglcontextrestored') ?? [];
  assert.equal(lostListeners.length, 1, 'registers webglcontextlost listener');
  assert.equal(restoredListeners.length, 1, 'registers webglcontextrestored listener');
  const pausedBefore = paused, resumedBefore = resumed;
  lostListeners[0]({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(paused, pausedBefore + 1);
  restoredListeners[0]();
  assert.equal(resumed, resumedBefore + 1);

  c.setVisible(false);
  const resumedHidden = resumed;
  restoredListeners[0]();
  assert.equal(resumed, resumedHidden, 'context restore while hidden does not resume animation');
  c.onunload();
  assert.equal(unloadPrevented, false, 'intentional forceContextLoss during onunload does not preventDefault');
});

test('3D fit frames all visible nodes at viewport center even when only a few roots share a link', async () => {
  let fittedPos: { x: number; y: number; z: number } | undefined;
  let fittedLookAt: { x: number; y: number; z: number } | undefined;
  const fakeGraph = {
    backgroundColor() { return this; }, showNavInfo() { return this; }, nodeLabel() { return this; }, nodeRelSize() { return this; },
    nodeVal() { return this; }, nodeThreeObject() { return this; }, linkVisibility() { return this; }, onNodeHover() { return this; },
    onNodeClick() { return this; }, onNodeDrag() { return this; }, onNodeDragEnd() { return this; }, onEngineTick() { return this; },
    cooldownTime() { return this; }, cooldownTicks() { return this; }, d3AlphaMin() { return this; },
    width() { return this; }, height() { return this; },
    d3Force: () => ({ strength() { return this; }, distance() { return this; } }),
    d3ReheatSimulation() {}, pauseAnimation() {}, resumeAnimation() {},
    scene: () => Object.assign(new THREE.Scene(), { fog: undefined, onBeforeRender: undefined }),
    camera: () => ({ position: { x: 0, y: 0, z: 200 }, fov: 90, aspect: 1, matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] } }),
    controls: () => ({ target: { x: 0, y: 0, z: 0 }, addEventListener() {}, removeEventListener() {} }),
    cameraPosition(pos?: { x: number; y: number; z: number }, lookAt?: { x: number; y: number; z: number }) {
      if (pos) fittedPos = pos;
      if (lookAt) fittedLookAt = lookAt;
      return { x: 0, y: 0, z: 200 };
    },
    graphData() { return this; },
    renderer: () => ({ forceContextLoss() {}, dispose() {} }),
    _destructor() {},
  };
  const roots = Object.fromEntries([...Array(18)].map((_, i) => [`r${i}`, { description: '', broader: [] as string[], ...(i === 0 ? { related: ['r1'] } : {}) }]));
  const model = new Ontology(roots, []);
  const owner = {
    model, settings: { ...settings.DEFAULT_SETTINGS, showNotes: false, showRelated: true },
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({ nodes: Object.fromEntries(Object.keys(roots).map(tag => [`#${tag}`, { type: 'tag', links: {} }])), numLinks: 0 }),
  };
  const { canvas: c } = await openCanvas({ owner, fakeGraph });
  let i = 0;
  for (const node of c.nodes.values()) {
    if (i < 2) { node.x = i === 0 ? -5 : 5; node.y = 0; node.z = 0; }
    else { const angle = (i - 2) * Math.PI / 8; node.x = Math.cos(angle) * 150; node.y = Math.sin(angle) * 150; node.z = 0; }
    i++;
  }
  c.fit();
  assert.ok(fittedPos && fittedPos.z > 100, `expected camera distance to frame all 18 roots, got z=${fittedPos?.z}`);
  assert.ok(fittedLookAt && Math.abs(fittedLookAt.x) < 1e-12 && Math.abs(fittedLookAt.y) < 1e-12 && fittedLookAt.z === 0, '3D fit looks directly at the graph center');
  c.onunload();
});

test('3D control panel localizes labels and preserves open/collapsed state across refreshLocale', async () => {
  const fakeGraph = {
    backgroundColor() { return this; }, showNavInfo() { return this; }, nodeLabel() { return this; }, nodeRelSize() { return this; },
    nodeVal() { return this; }, nodeThreeObject() { return this; }, linkVisibility() { return this; }, onNodeHover() { return this; },
    onNodeClick() { return this; }, onNodeDrag() { return this; }, onNodeDragEnd() { return this; }, onEngineTick() { return this; },
    cooldownTime() { return this; }, cooldownTicks() { return this; }, d3AlphaMin() { return this; },
    width() { return this; }, height() { return this; },
    d3Force: () => ({ strength() { return this; }, distance() { return this; } }),
    d3ReheatSimulation() {}, pauseAnimation() {}, resumeAnimation() {},
    scene: () => Object.assign(new THREE.Scene(), { fog: undefined, onBeforeRender: undefined }),
    camera: () => ({ position: { x: 0, y: 0, z: 200 }, fov: 90, aspect: 1, matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] } }),
    controls: () => ({ target: { x: 0, y: 0, z: 0 }, addEventListener() {}, removeEventListener() {} }),
    cameraPosition() { return { x: 0, y: 0, z: 200 }; },
    graphData() { return this; },
    renderer: () => ({ forceContextLoss() {}, dispose() {} }),
    _destructor() {},
  };
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const owner = {
    model, settings: { ...settings.DEFAULT_SETTINGS }, saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456', app: { workspace: { on: () => () => {} } },
    graphData: () => ({ nodes: { '#root': { type: 'tag', links: {} } }, numLinks: 0 }),
  };
  try {
    const { canvas, root } = await openCanvas({ owner, fakeGraph });
    const panel = root.all().find(el => el.classes.has('tag-ontology-3d-controls'))!;
    // Open the panel and collapse the first section before switching locale.
    panel.all().find(el => el.classes.has('mod-open'))!.events.get('click')?.[0]?.();
    assert.equal(panel.hasClass('is-close'), false);
    const firstSection = panel.all().find(el => el.classes.has('graph-control-section'))!;
    firstSection.all().find(el => el.classes.has('mod-collapsible'))!.events.get('click')?.[0]?.();
    assert.equal(firstSection.hasClass('is-collapsed'), true);

    assert.equal(root.all().find(el => el.classes.has('tag-ontology-status'))!.text, '1 / 1 tags · 0 notes · 1 root');
    view.setLocale('ko');
    (canvas as unknown as { refreshLocale(): void }).refreshLocale();
    assert.equal(panel.hasClass('is-close'), false, 'open panel stays open across locale switches');
    const sections = panel.all().filter(el => el.classes.has('graph-control-section'));
    assert.equal(sections.length, 3);
    assert.equal(sections[0]!.hasClass('is-collapsed'), true, 'collapsed section stays collapsed');
    assert.equal(sections[0]!.all().find(el => el.classes.has('graph-control-section-header'))!.text, '필터');
    assert.equal(sections[1]!.all().find(el => el.classes.has('graph-control-section-header'))!.text, '표시');
    assert.equal(sections[2]!.all().find(el => el.classes.has('graph-control-section-header'))!.text, '장력');
    assert.ok(root.all().some(el => el.attrs['aria-label'] === '모두 접기'));
    assert.ok(root.all().some(el => el.attrs['aria-label'] === '모두 펼치기'));
    assert.ok(root.all().some(el => el.attrs['aria-label'] === '화면에 맞추기'));
    assert.ok(root.all().some(el => el.attrs['aria-label'] === '사전 검사'));
    assert.ok(root.all().some(el => el.attrs['aria-label'] === '노트: 표시됨'));
    const status = root.all().find(el => el.classes.has('tag-ontology-status'))!;
    assert.equal(status.text, '태그 1 / 1개 · 노트 0개 · 루트 1개');
    canvas.onunload();

    const linked = new Set<{ refreshLocale?(): void }>();
    const baseOwner = {
      ...owner,
      native: { ...owner.native, link(v: { refreshLocale?(): void }) { linked.add(v); }, unlink(v: { refreshLocale?(): void }) { linked.delete(v); } },
    };
    const hidden = await openCanvas({ owner: baseOwner, fakeGraph, visible: false });
    view.setLocale('en');
    (hidden.canvas as unknown as { refreshLocale(): void }).refreshLocale();
    assert.equal(hidden.root.all().find(el => el.classes.has('tag-ontology-status'))!.text, 'Loading the graph…');
    assert.ok(hidden.root.all().some(el => el.attrs['aria-label'] === 'Notes: shown'));
    view.setLocale('ko');
    (hidden.canvas as unknown as { refreshLocale(): void }).refreshLocale();
    assert.equal(hidden.root.all().find(el => el.classes.has('tag-ontology-status'))!.text, '그래프 불러오는 중…');
    assert.ok(hidden.root.all().some(el => el.attrs['aria-label'] === '노트: 표시됨'));
    hidden.canvas.onunload();

    const origError = console.error;
    console.error = () => {};
    try {
      const failed = await openCanvas({ owner: baseOwner, fakeGraph: () => { throw new Error('no webgl'); }, visible: false });
      assert.equal(linked.has(failed.canvas as unknown as { refreshLocale?(): void }), true);
      (failed.canvas as unknown as { refreshLocale(): void }).refreshLocale();
      assert.match(failed.root.all().find(el => el.classes.has('tag-ontology-status'))!.text, /하드웨어 가속/);
      failed.canvas.onunload();
    } finally {
      console.error = origError;
    }
  } finally {
    view.setLocale('en');
  }
});

function stubGraph() {
  const scene = Object.assign(new THREE.Scene(), { fog: undefined as THREE.Fog | undefined, onBeforeRender: undefined as (() => void) | undefined });
  let onClick: ((item: unknown) => void) | undefined;
  const graph = {
    backgroundColor() { return this; }, showNavInfo() { return this; }, nodeLabel() { return this; }, nodeRelSize() { return this; },
    nodeVal() { return this; }, nodeThreeObject() { return this; }, linkVisibility() { return this; }, onNodeHover() { return this; },
    onNodeClick(fn: (item: unknown) => void) { onClick = fn; return this; },
    onNodeDrag() { return this; }, onNodeDragEnd() { return this; }, onEngineTick() { return this; },
    cooldownTime() { return this; }, cooldownTicks() { return this; }, d3AlphaMin() { return this; },
    width() { return this; }, height() { return this; },
    d3Force: () => ({ strength() { return this; }, distance() { return this; } }),
    d3ReheatSimulation() {}, pauseAnimation() {}, resumeAnimation() {},
    scene: () => scene,
    camera: () => ({ position: new THREE.Vector3(0, 0, 450), fov: 90, aspect: 1, matrixWorld: { elements: [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1] }, getWorldDirection: (v: THREE.Vector3) => v.set(0, 0, -1) }),
    controls: () => ({ target: new THREE.Vector3(0, 0, 0), addEventListener() {}, removeEventListener() {} }),
    cameraPosition() { return { x: 0, y: 0, z: 450 }; },
    graphData() { return this; },
    renderer: () => ({ forceContextLoss() {}, dispose() {} }),
    _destructor() {},
  };
  return { graph, scene, triggerClick: (item: unknown) => onClick?.(item) };
}

test('display3d.arrows includes note links in pointed arrows while keeping related links arrowless', async () => {
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const { graph } = stubGraph();
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {}, getLeaf: () => ({ openFile: async () => {} }) }, vault: { getAbstractFileByPath: () => null } },
    graphData: () => ({
      nodes: {
        'A.md': { type: '', links: { '#root': true, 'B.md': true } },
        'B.md': { type: '', links: {} },
        '#root': { type: 'tag', links: {} },
      },
      numLinks: 0,
    }),
  };
  owner.settings.expanded = ['root'];
  const { canvas, toggles } = await openCanvas({ owner, fakeGraph: graph });
  canvas.links = [
    { source: { id: '#root', x: 0, y: 0, z: 0, radius: 1 }, target: { id: '#child', x: 20, y: 0, z: 0, radius: 1 }, kind: 'broader' },
    { source: { id: 'A.md', x: 0, y: 0, z: 0, radius: 1 }, target: { id: '#root', x: 15, y: 5, z: 0, radius: 1 }, kind: 'note' },
    { source: { id: '#root', x: 0, y: 0, z: 0, radius: 1 }, target: { id: '#other', x: 10, y: 10, z: 0, radius: 1 }, kind: 'related' },
  ];
  canvas.nodes = new Map([
    ['#root', { id: '#root', x: 0, y: 0, z: 0, radius: 1 }],
    ['#child', { id: '#child', x: 20, y: 0, z: 0, radius: 1 }],
    ['A.md', { id: 'A.md', x: 0, y: 0, z: 0, radius: 1 }],
    ['#other', { id: '#other', x: 10, y: 10, z: 0, radius: 1 }],
  ]);
  canvas.buildLinks();
  assert.equal(canvas.arrows.count, 1, 'default arrows=false points only broader links');

  toggles.get('Arrows')!(true);
  assert.equal(owner.settings.display3d.arrows, true);
  assert.equal(canvas.arrows.count, 2, 'arrows=true includes note links and excludes related links');
  canvas.onunload();
});

test('display3d.linkThickness switches between thin line opacity and InstancedMesh cylinders, and disposes resources', async () => {
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const { graph } = stubGraph();
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({ nodes: { '#root': { type: 'tag', links: {} } }, numLinks: 0 }),
  };
  const { canvas, toggles } = await openCanvas({ owner, fakeGraph: graph });
  canvas.nodes = new Map([
    ['a', { id: 'a', x: 0, y: 0, z: 0, radius: 1 }],
    ['b', { id: 'b', x: 20, y: 0, z: 0, radius: 1 }],
    ['c', { id: 'c', x: 0, y: 20, z: 0, radius: 1 }],
  ]);
  canvas.links = [
    { source: 'a', target: 'b', kind: 'broader' },
    { source: 'b', target: 'c', kind: 'related' },
  ];
  canvas.buildLinks();
  canvas.colorLinks();
  let placeCalls = 0, colorCalls = 0;
  const origPlace = canvas.placeLinks.bind(canvas), origColor = canvas.colorLinks.bind(canvas);
  canvas.placeLinks = () => { placeCalls++; origPlace(); };
  canvas.colorLinks = () => { colorCalls++; origColor(); };
  assert.equal(canvas.lines.visible, true);
  assert.equal(canvas.dashes.visible, true);
  assert.equal(canvas.thickLinks?.visible, false);
  assert.equal((canvas.lines.material as THREE.LineBasicMaterial).opacity, 0.8);

  toggles.get('Link thickness')!(0.25);
  assert.equal((canvas.lines.material as THREE.LineBasicMaterial).opacity, 0.25);
  assert.equal(canvas.thickLinks?.visible, false);
  assert.equal(placeCalls, 0, 'thin-to-thin linkThickness skips placeLinks geometry update');
  assert.equal(colorCalls, 0, 'thin-to-thin linkThickness skips colorLinks upload');
  assert.equal(Boolean(canvas.linksDirty), false, 'thin-to-thin linkThickness does not dirty links');

  toggles.get('Link thickness')!(3);
  assert.equal(placeCalls, 1, 'crossing > 1 updates thick cylinder geometry once');
  assert.equal(colorCalls, 1, 'crossing > 1 uploads thick cylinder colors once');
  assert.equal(canvas.lines.visible, false);
  assert.equal(canvas.dashes.visible, false);
  assert.equal(canvas.thickLinks?.visible, true);
  assert.equal(canvas.thickLinks?.count, 2);
  const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();
  const s0 = new THREE.Vector3(), s1 = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion();
  canvas.thickLinks!.getMatrixAt(0, m0); m0.decompose(p, q, s0);
  canvas.thickLinks!.getMatrixAt(1, m1); m1.decompose(p, q, s1);
  assert.ok(Math.abs(s1.x / s0.x - 0.65) < 1e-5, 'related links use 0.65 radius factor when thick');
  const arrowM = new THREE.Matrix4(), arrowS = new THREE.Vector3();
  canvas.arrows.getMatrixAt(0, arrowM); arrowM.decompose(p, q, arrowS);
  assert.ok(Math.abs(arrowS.x - (1 + (3 - 1) * 0.15)) < 1e-5, 'arrows scale up gently for thick links');
  assert.equal(canvas.arrowMaterial.opacity, 1);

  toggles.get('Link thickness')!(0.5);
  assert.equal(placeCalls, 2, 'exiting thick mode updates thin link geometry');
  assert.equal(colorCalls, 2, 'exiting thick mode uploads link colors');
  assert.equal(canvas.thickLinks?.visible, false);
  assert.equal(canvas.lines.visible, true);
  assert.equal(canvas.dashes.visible, true);
  assert.equal(canvas.arrowMaterial.opacity, 0.5);
  canvas.arrows.getMatrixAt(0, arrowM); arrowM.decompose(p, q, arrowS);
  assert.ok(Math.abs(arrowS.x - 1) < 1e-5, 'arrows reset to unit scale when switching thick -> thin');

  const disposed = new Set<object>();
  for (const res of [canvas.cylinder, canvas.thickLinkMaterial, canvas.thickLinks]) {
    if (!res) continue;
    const orig = res.dispose.bind(res);
    res.dispose = () => { disposed.add(res); orig(); };
  }
  canvas.onunload();
  assert.equal(disposed.size, 3, 'onunload disposes cylinder geometry, material, and InstancedMesh');
});

test('display3d.nodeSize updates radii live and display3d.textFadeThreshold scales label visibility distance', async () => {
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const { graph } = stubGraph();
  class SpriteTextStub extends THREE.Sprite {
    text: string; fontSize = 48; fontFace = 'sans-serif'; color = '#fff';
    center = new THREE.Vector2();
    constructor(text: string) { super(new THREE.SpriteMaterial()); this.text = text; }
  }
  let graphDataCalls = 0;
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => { graphDataCalls++; return { nodes: { '#root': { type: 'tag', links: {} } }, numLinks: 0 }; },
  };
  const { canvas, toggles } = await openCanvas({ owner, fakeGraph: graph, SpriteText: SpriteTextStub });
  const node = canvas.nodes.get('#root')!;
  (canvas as unknown as { nodeObject(item: Node): unknown }).nodeObject(node);
  node.x = 0; node.y = 0; node.z = 0;
  const beforeRadius = node.radius;
  const beforeCalls = graphDataCalls;
  toggles.get('Node size')!(2.4);
  assert.equal(graphDataCalls, beforeCalls, 'nodeSize does not rebuild base graphData');
  assert.ok(Math.abs(node.radius - beforeRadius * 3) < 1e-6);

  // Camera is at z=450, so distance is 450 (inside default 300..650 range).
  // Threshold +1 shifts range to 150..325 (hides label at 450); -1 shifts to 600..1300 (fully visible).
  toggles.get('Text fade threshold')!(1);
  canvas.frame();
  const label = (node as Node & { label?: SpriteTextStub }).label;
  assert.equal(label?.visible ?? false, false);

  toggles.get('Text fade threshold')!(-1);
  canvas.frame();
  assert.equal((node as Node & { label?: SpriteTextStub }).label?.visible, true);
  assert.equal((node as Node & { label?: SpriteTextStub }).label?.material.opacity, 1);
  canvas.onunload();
});

test('filters3d filters nodes, requests attachments/unresolved from graphData, opens attachments on click, and ignores unresolved', async () => {
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const { graph, triggerClick } = stubGraph();
  const requests: unknown[] = [];
  const opened: unknown[] = [];
  let TFileCtor!: new () => { path: string };
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {}, openNote() {} },
    tagColor: () => '#123456',
    app: {
      workspace: { on: () => () => {}, getLeaf: () => ({ openFile: async (f: unknown) => { opened.push(f); } }) },
      vault: { getAbstractFileByPath: (path: string) => path === 'pic.png' ? Object.assign(new TFileCtor(), { path }) : null },
    },
    graphData: (opts?: unknown) => {
      requests.push(opts);
      return {
        nodes: {
          'notes/a.md': { type: '', links: { '#root': true, 'pic.png': true, 'Missing': true } },
          'notes/orphan.md': { type: '', links: {} },
          '#root': { type: 'tag', links: {} },
          ...(owner.settings.filters3d.attachments ? { 'pic.png': { type: 'attachment', links: {} } } : {}),
          ...(!owner.settings.filters3d.existingOnly ? { Missing: { type: 'unresolved', links: {} } } : {}),
        },
        numLinks: 0,
      };
    },
  };
  const { canvas, toggles, TFile } = await openCanvas({ owner, fakeGraph: graph });
  TFileCtor = TFile;

  toggles.get('Attachments')!(true);
  toggles.get('Existing files only')!(false);
  assert.equal(canvas.nodes.has('pic.png'), true);
  assert.equal(canvas.nodes.has('Missing'), true);
  assert.deepEqual(JSON.parse(JSON.stringify(requests.at(-1))), { attachments: true, existingOnly: false });

  toggles.get('Orphans')!(false);
  assert.equal(canvas.nodes.has('notes/orphan.md'), false, 'orphans=false hides unlinked notes');
  assert.equal(canvas.nodes.has('#root'), true);

  toggles.get('search')!('path:notes');
  assert.equal(canvas.nodes.has('notes/a.md'), true);
  toggles.get('search')!('-path:notes');
  assert.equal(canvas.nodes.has('notes/a.md'), false);
  assert.equal(canvas.nodes.has('#root'), false, 'negated path filter does not leak excluded note tags');

  toggles.get('search')!('');
  assert.equal(canvas.nodes.has('#root'), true);
  assert.equal(canvas.arrows.count, 0);
  canvas.setVisible(false);
  owner.settings.display3d = { ...owner.settings.display3d, arrows: true };
  canvas.sync3d('reset');
  canvas.setVisible(true);
  assert.equal(canvas.arrows.count, 3);

  triggerClick({ id: 'Missing', type: 'unresolved' });
  assert.equal(opened.length, 0, 'clicking unresolved node does nothing');

  triggerClick({ id: 'pic.png', type: 'attachment' });
  assert.equal(opened.length, 1, 'clicking attachment opens file in a tab');
  canvas.onunload();
});

test('background sync3d flushes dragTension, forces, and nodeSize without rebuilding links', async () => {
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const { graph } = stubGraph();
  let graphDataCalls = 0, reheatCalls = 0, alphaMinCalls = 0;
  graph.d3ReheatSimulation = () => { reheatCalls++; };
  const origAlphaMin = graph.d3AlphaMin.bind(graph);
  graph.d3AlphaMin = () => { alphaMinCalls++; return origAlphaMin(); };
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => {
      graphDataCalls++;
      return { nodes: { '#root': { type: 'tag', links: {} }, 'orphan.md': { type: '', links: {} } }, numLinks: 0 };
    },
  };
  const { canvas } = await openCanvas({ owner, fakeGraph: graph });
  const node = canvas.nodes.get('#root')!;
  (canvas as unknown as { nodeObject(item: Node): unknown }).nodeObject(node);
  const beforeRadius = node.radius;
  const beforeGraphData = graphDataCalls;
  let buildCalls = 0;
  const origBuild = canvas.buildLinks.bind(canvas);
  canvas.buildLinks = () => { buildCalls++; origBuild(); };

  canvas.setVisible(false);
  reheatCalls = 0; alphaMinCalls = 0;
  owner.settings.dragTension3d = false;
  canvas.sync3d('dragTension');
  owner.settings.forces3d = { ...owner.settings.forces3d, repel: 12 };
  canvas.sync3d('forces');
  owner.settings.display3d = { ...owner.settings.display3d, nodeSize: 1.6 };
  canvas.sync3d('nodeSize');
  canvas.setVisible(true);

  assert.equal(buildCalls, 0, 'dragTension + forces + nodeSize sync does not rebuild links');
  assert.equal(graphDataCalls, beforeGraphData, 'dragTension + forces + nodeSize sync does not rebuild base graphData');
  assert.equal(alphaMinCalls, 1, 'flushing queued dragTension syncs drag mode');
  assert.equal(reheatCalls, 1, 'flushing queued forces reheats simulation');
  assert.ok(Math.abs(node.radius - beforeRadius * 2) < 1e-6, 'flushing queued nodeSize scales node radii');

  assert.equal(canvas.nodes.has('orphan.md'), true);
  canvas.setVisible(false);
  owner.settings.filters3d = { ...owner.settings.filters3d, orphans: false };
  canvas.sync3d('filters');
  canvas.setVisible(true);
  assert.equal(canvas.nodes.has('orphan.md'), false, 'flushing queued filter change updates visible nodes');
  canvas.onunload();
});

test('Display section reset avoids reheating simulation, background arrows+nodeSize flush applies both, and idle frame() skips label work', async () => {
  const model = new Ontology({ root: { description: '', broader: [] } }, []);
  const { graph } = stubGraph();
  let reheatCalls = 0, graphDataCalls = 0, labelScaleChecks = 0;
  graph.d3ReheatSimulation = () => { reheatCalls++; };
  class SpriteTextStub extends THREE.Sprite {
    text: string; fontSize = 48; fontFace = 'sans-serif'; color = '#fff';
    center = new THREE.Vector2();
    constructor(text: string) { super(new THREE.SpriteMaterial()); this.text = text; }
  }
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {}, sync3d() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => { graphDataCalls++; return { nodes: { '#root': { type: 'tag', links: {} } }, numLinks: 0 }; },
  };
  const { canvas, toggles, resetButtons } = await openCanvas({ owner, fakeGraph: graph, SpriteText: SpriteTextStub });
  const node = canvas.nodes.get('#root')!;
  (canvas as unknown as { nodeObject(item: Node): unknown }).nodeObject(node);
  node.x = 0; node.y = 0; node.z = 0;

  // Mutate Display settings and reset Display section only (index 1).
  toggles.get('Node size')!(2.4);
  toggles.get('Arrows')!(true);
  const callsBeforeReset = graphDataCalls;
  reheatCalls = 0;
  resetButtons[1]!();
  assert.equal(reheatCalls, 0, 'Display reset must not reheat physics simulation');
  assert.equal(graphDataCalls, callsBeforeReset, 'Display reset must not rebuild base graphData');
  assert.ok(Math.abs(node.radius - 1.4 * settings.DEFAULT_SETTINGS.display3d.nodeSize) < 1e-6);

  // Idle frame() skip: first frame populates label, second identical frame skips label updates.
  canvas.frame();
  const label = (node as Node & { label?: SpriteTextStub }).label!;
  assert.ok(label, 'first frame builds label');
  const origSet = label.scale.set.bind(label.scale);
  label.scale.set = (x: number, y: number, z: number) => { labelScaleChecks++; return origSet(x, y, z); };
  canvas.frame();
  assert.equal(labelScaleChecks, 0, 'idle frame() skips redundant label work when camera and state are unchanged');
  toggles.get('Label size')!(1.2);
  canvas.frame();
  assert.equal(labelScaleChecks, 1, 'labelSize change invalidates idle frame cache');

  // Background arrows + nodeSize queued together both apply when tab becomes visible.
  canvas.links = [{ source: '#root', target: '#root', kind: 'note' }];
  canvas.buildLinks();
  assert.equal(canvas.arrows.count, 0);
  canvas.setVisible(false);
  owner.settings.display3d = { ...owner.settings.display3d, arrows: true, nodeSize: 2.0 };
  canvas.sync3d('arrows');
  canvas.sync3d('nodeSize');
  canvas.setVisible(true);
  assert.equal(canvas.arrows.count, 1, 'queued arrows applies on show');
  assert.ok(Math.abs(node.radius - 1.4 * 2.0) < 1e-6, 'queued nodeSize is not skipped by arrows');
  canvas.onunload();
});

test('3D tag node sizing modes update node radii while keeping degree for linkForce', async () => {
  const raw = {
    ai: { description: '', broader: [] },
    llm: { description: '', broader: ['ai'] },
    rag: { description: '', broader: ['ai'] },
    ml: { description: '', broader: [], related: ['ai'] },
  };
  const notes = [
    { path: 'N1.md', tags: ['ai'] },
    { path: 'N2.md', tags: ['llm'] },
    { path: 'N3.md', tags: ['llm', 'rag'] },
    { path: 'N4.md', tags: ['ml'] },
  ];
  const model = new Ontology(raw, notes);
  const { graph } = stubGraph();
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: { selectedTag: undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {}, sync3d() {}, refresh() {} },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({
      nodes: {
        'N1.md': { type: '', links: { '#ai': true } },
        'N2.md': { type: '', links: { '#llm': true } },
        'N3.md': { type: '', links: { '#llm': true, '#rag': true } },
        'N4.md': { type: '', links: { '#ml': true } },
        '#ai': { type: 'tag', links: {} },
        '#llm': { type: 'tag', links: {} },
        '#rag': { type: 'tag', links: {} },
        '#ml': { type: 'tag', links: {} },
      },
      numLinks: 5,
    }),
  };
  const { canvas, toggles } = await openCanvas({ owner, fakeGraph: graph });
  const radiusFor = (w: number, nodeSize = owner.settings.display3d.nodeSize) => (1.4 + Math.sqrt(w) * 0.3) * nodeSize;

  // Default (visible + tag+link): #ai collapsed sees N1, N2, N3 + #ml = 4.
  const ai = () => canvas.nodes.get('#ai')!;
  assert.equal(ai().degree, 4);
  assert.equal(ai().weight, 4);
  assert.ok(Math.abs(ai().radius - radiusFor(4)) < 1e-6);

  // Switch to expanded + link without changing shape: weight drops to direct note N1 (1), degree stays 4, radius updates immediately.
  owner.settings.tagSizeMode = 'expanded';
  owner.settings.tagSizeBasis = 'link';
  canvas.draw('settings');
  assert.equal(ai().degree, 4);
  assert.equal(ai().weight, 1);
  assert.ok(Math.abs(ai().radius - radiusFor(1)) < 1e-6);

  // Expand ai: weight jumps to deduped subtree notes (N1, N2, N3 = 3); degree is 4 (N1 + #llm + #rag + #ml).
  owner.settings.expanded = ['ai'];
  canvas.draw('expand:ai');
  assert.equal(ai().degree, 4);
  assert.equal(ai().weight, 3);
  assert.ok(Math.abs(ai().radius - radiusFor(3)) < 1e-6);

  // Switch to cumulative + tag+link: weight = 3 notes + 2 descendants + 1 related = 6, degree stays 4.
  owner.settings.tagSizeMode = 'cumulative';
  owner.settings.tagSizeBasis = 'tag+link';
  canvas.draw('settings');
  assert.equal(ai().degree, 4);
  assert.equal(ai().weight, 6);
  assert.ok(Math.abs(ai().radius - radiusFor(6)) < 1e-6);

  // Adjusting nodeSize slider scales radius using weight (6), not degree (4).
  toggles.get('Node size')!(2.0);
  assert.ok(Math.abs(ai().radius - radiusFor(6, 2.0)) < 1e-6);
  canvas.onunload();
});

test('3D Controls3D tagSizing change syncs 3D tabs, 2D reweight2d, skips graphData rebuild, and draw(settings) syncs Controls3D', async () => {
  const model = new Ontology({
    ai: { description: '', broader: [] },
    llm: { description: '', broader: ['ai'] },
  }, [{ path: 'N1.md', tags: ['ai'] }, { path: 'N2.md', tags: ['llm'] }]);
  const { graph } = stubGraph();
  let graphDataCalls = 0;
  const origGraphData = graph.graphData;
  graph.graphData = () => { graphDataCalls++; return origGraphData(); };
  const syncCalls: unknown[] = [];
  const redraw2dCalls: string[] = [];
  let reweight2dCalls = 0;
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: {
      selectedTag: undefined, renderPanel() {}, link() {}, unlink() {},
      isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {},
      sync3d(source: unknown, change: string) { syncCalls.push([source, change]); },
      redraw2d(op: string) { redraw2dCalls.push(op); },
      reweight2d() { reweight2dCalls++; },
    },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({
      nodes: {
        'N1.md': { type: '', links: { '#ai': true } },
        'N2.md': { type: '', links: { '#llm': true } },
        '#ai': { type: 'tag', links: {} },
        '#llm': { type: 'tag', links: {} },
      },
      numLinks: 2,
    }),
  };
  const { canvas, toggles, toggleValues } = await openCanvas({ owner, fakeGraph: graph });
  const radiusFor = (w: number) => (1.4 + Math.sqrt(w) * 0.3) * owner.settings.display3d.nodeSize;
  const graphDataAfterOpen = graphDataCalls;

  // Initial visible + tag+link: #ai weight = 2 (N1, N2).
  assert.equal(canvas.nodes.get('#ai')?.weight, 2);

  // User changes Tag size mode via Controls3D Display panel -> expanded.
  toggles.get('Tag size mode')!('expanded');
  assert.equal(owner.settings.tagSizeMode, 'expanded');
  assert.equal(canvas.nodes.get('#ai')?.weight, 1);
  assert.ok(Math.abs(canvas.nodes.get('#ai')!.radius - radiusFor(1)) < 1e-6);
  assert.equal(syncCalls.length, 1);
  assert.equal((syncCalls[0] as [unknown, string])[1], 'tagSizing');
  assert.equal(reweight2dCalls, 1);
  assert.deepEqual(redraw2dCalls, [], 'tagSizing uses fast-path reweight2d instead of redraw2d');
  assert.equal(graphDataCalls, graphDataAfterOpen, 'tagSizing does not rebuild graphData');

  // draw('settings') (from Plugin Settings) syncs Controls3D dropdown values and reuses existing topology.
  owner.settings.tagSizeMode = 'cumulative';
  owner.settings.tagSizeBasis = 'tag';
  canvas.draw('settings');
  assert.equal(toggleValues.get('Tag size mode'), 'cumulative');
  assert.equal(toggleValues.get('Tag size basis'), 'tag');
  assert.equal(canvas.nodes.get('#ai')?.weight, 1); // 1 descendant (llm)
  assert.equal(graphDataCalls, graphDataAfterOpen, 'draw(settings) with unchanged shape skips graphData');

  // Hidden 3D tab receiving sync3d('tagSizing') syncs controls and flushes new weights on setVisible(true).
  canvas.setVisible(false);
  owner.settings.tagSizeBasis = 'tag+link';
  canvas.sync3d('tagSizing');
  assert.equal(toggleValues.get('Tag size basis'), 'tag+link');
  canvas.setVisible(true);
  assert.equal(canvas.nodes.get('#ai')?.weight, 3); // 1 descendant + 2 notes
  canvas.onunload();
});

test('3D focusMode fixes unfocused center edge highlight, avoids collapsed rollup leak, calls repaint2d, and supports noteLinkSize toggle', async () => {
  const model = new Ontology({
    ai: { description: '', broader: [] },
    llm: { description: '', broader: ['ai'] },
    ml: { description: '', broader: [], related: ['ai'] },
  }, [
    { path: 'Direct.md', tags: ['ai'] },
    { path: 'Child.md', tags: ['llm'] },
    { path: 'Other.md', tags: ['ml'] },
  ]);
  const { graph } = stubGraph();
  const syncCalls: string[] = [];
  const redraw2dCalls: string[] = [];
  let repaint2dCalls = 0;
  let reweight2dCalls = 0;
  const owner = {
    model,
    settings: structuredClone(settings.DEFAULT_SETTINGS),
    saveState() {},
    native: {
      selectedTag: 'ai' as string | undefined,
      renderPanel() {}, link() {}, unlink() {},
      isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {},
      sync3d(_src: unknown, change: string) { syncCalls.push(change); },
      redraw2d(op: string) { redraw2dCalls.push(op); },
      repaint2d() { repaint2dCalls++; },
      reweight2d() { reweight2dCalls++; },
    },
    tagColor: () => '#123456',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({
      nodes: {
        'Direct.md': { type: '', links: { '#ai': true } },
        'Child.md': { type: '', links: { '#llm': true } },
        'Other.md': { type: '', links: { '#ml': true } },
        '#ai': { type: 'tag', links: {} },
        '#llm': { type: 'tag', links: {} },
        '#ml': { type: 'tag', links: {} },
      },
      numLinks: 3,
    }),
  };
  const { canvas, toggles } = await openCanvas({ owner, fakeGraph: graph });
  const internal = canvas as unknown as { lit?: Set<string>; lineColor(l: { source: string; target: string; kind: string }): string };

  // Set focusMode = 'neighbors' via Controls3D: #ai + #ml are lit, notes are NOT lit.
  toggles.get('Focus mode')!('neighbors');
  assert.equal(owner.settings.focusMode, 'neighbors');
  assert.deepEqual([...internal.lit!].sort(), ['#ai', '#ml']);
  assert.deepEqual(syncCalls, ['focus']);
  assert.equal(repaint2dCalls, 1);
  assert.deepEqual(redraw2dCalls, [], 'focus uses fast-path repaint2d instead of redraw2d');

  // Regression: Direct.md -> #ai edge is faded (NOT accent) because Direct.md is not in lit!
  const directEdgeColor = internal.lineColor({ source: 'Direct.md', target: '#ai', kind: 'note' });
  const tagEdgeColor = internal.lineColor({ source: '#ai', target: '#ml', kind: 'related' });
  assert.notEqual(directEdgeColor, tagEdgeColor);
  assert.notEqual(directEdgeColor, '#8b6cef');

  // direct+notes when collapsed: only Direct.md is lit, NOT Child.md (no collapsed rollup leak).
  toggles.get('Focus mode')!('direct+notes');
  assert.deepEqual([...internal.lit!].sort(), ['#ai', '#ml', 'Direct.md']);

  // noteLinkSize toggle: true uses degree (1), false sets note weight = 0 and uniform radius.
  assert.equal(canvas.nodes.get('Direct.md')?.weight, 1);
  toggles.get('Scale note size by links')!(false);
  assert.equal(owner.settings.noteLinkSize, false);
  assert.equal(canvas.nodes.get('Direct.md')?.weight, 0);
  assert.ok(Math.abs(canvas.nodes.get('Direct.md')!.radius - 1.4 * owner.settings.display3d.nodeSize) < 1e-6);
  assert.ok(syncCalls.includes('tagSizing'));
  assert.equal(reweight2dCalls, 1);
  canvas.onunload();
});

test('3D frame() skips SpriteText creation for nodes behind the camera even when focused, while keeping far-away front focused labels visible', async () => {
  const model = new Ontology({
    behind: { description: '', broader: [] },
    frontFar: { description: '', broader: [] },
    frontNear: { description: '', broader: [] },
  }, []);
  const owner = {
    model,
    settings: { ...structuredClone(settings.DEFAULT_SETTINGS), focusMode: 'neighbors' as const },
    native: { selectedTag: 'behind' as string | undefined, renderPanel() {}, link() {}, unlink() {}, isDouble: () => false, clickTag() {}, toggleFilter() {}, checkDictionary() {}, collapseAll() {}, expandAll() {} },
    tagColor: () => '#55c26a',
    app: { workspace: { on: () => () => {} } },
    graphData: () => ({ nodes: {}, numLinks: 0 }),
  };
  const { graph } = stubGraph();
  const { canvas } = await openCanvas({ owner, fakeGraph: graph });
  let createdLabels = 0;
  class SpriteTextStub extends THREE.Sprite {
    fontFace = ''; fontSize = 0;
    private _color = '';
    get color() { return this._color; }
    set color(value: string) { this._color = value; }
    constructor(_text = '', _height = 1, color = '') {
      super(new THREE.SpriteMaterial());
      this._color = color;
      createdLabels++;
    }
  }
  const internal = canvas as unknown as {
    three: typeof THREE & { SpriteText: typeof SpriteTextStub };
    ball: THREE.SphereGeometry;
    pickMaterial: THREE.MeshBasicMaterial;
    litDotMaterial: THREE.MeshLambertMaterial;
    fadedDotMaterial: THREE.MeshLambertMaterial;
    forward: THREE.Vector3;
    lit?: Set<string>;
    labelsDirty: boolean;
    nodes: Map<string, { id: string; type: string; tag?: string; name: string; degree: number; weight: number; radius: number; x?: number; y?: number; z?: number; dot?: THREE.Mesh; label?: THREE.Sprite }>;
    nodeObject(item: { id: string; type: string; tag?: string; name: string; degree: number; weight: number; radius: number }): THREE.Object3D;
    buildDots(): void;
    frame(): void;
  };
  internal.three = { ...THREE, SpriteText: SpriteTextStub } as unknown as typeof THREE & { SpriteText: typeof SpriteTextStub };
  internal.ball = new THREE.SphereGeometry(1, 16, 12);
  internal.pickMaterial = new THREE.MeshBasicMaterial({ visible: false });
  internal.litDotMaterial = new THREE.MeshLambertMaterial();
  internal.fadedDotMaterial = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.2 });
  internal.forward = new THREE.Vector3();

  // Camera at (0, 0, 50) looking toward -Z (forward = (0, 0, -1)).
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
  camera.position.set(0, 0, 50);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  Object.assign(graph, {
    camera: () => camera,
    controls: () => ({ target: new THREE.Vector3(0, 0, 0) }),
    height: () => 600,
  });

  // behindNode at z = 100 has depth = -50 (behind camera), frontFar at z = -900 has depth = 950 (in front, far away), frontNear at z = 0 has depth = 50.
  const behindNode = { id: '#behind', type: 'tag', tag: 'behind', name: '#behind', degree: 1, weight: 1, radius: 1.5, x: 0, y: 0, z: 100 };
  const frontFarNode = { id: '#frontFar', type: 'tag', tag: 'frontFar', name: '#frontFar', degree: 1, weight: 1, radius: 1.5, x: 0, y: 0, z: -900 };
  const frontNearNode = { id: '#frontNear', type: 'tag', tag: 'frontNear', name: '#frontNear', degree: 1, weight: 1, radius: 1.5, x: 0, y: 0, z: 0 };
  internal.nodes = new Map([behindNode, frontFarNode, frontNearNode].map(item => {
    internal.nodeObject(item);
    return [item.id, item];
  }));
  internal.buildDots();

  // Focus all three nodes so opacity is 1 even for far nodes.
  internal.lit = new Set(['#behind', '#frontFar', '#frontNear']);
  internal.labelsDirty = true;
  internal.frame();

  assert.equal((behindNode as { label?: THREE.Sprite }).label, undefined, 'node behind camera (depth <= 0) must not create SpriteText even when focused');
  assert.ok((frontFarNode as { label?: THREE.Sprite }).label, 'far-away focused node in front of camera creates SpriteText');
  assert.equal((frontFarNode as { label?: THREE.Sprite }).label!.visible, true);
  assert.ok((frontNearNode as { label?: THREE.Sprite }).label, 'near focused node in front of camera creates SpriteText');
  assert.equal((frontNearNode as { label?: THREE.Sprite }).label!.visible, true);
  assert.equal(createdLabels, 2);

  // If a previously created front label moves behind the camera, it is hidden instead of staying visible.
  frontNearNode.z = 60; // depth = -10
  internal.labelsDirty = true;
  internal.frame();
  assert.equal((frontNearNode as { label?: THREE.Sprite }).label!.visible, false, 'existing label moved behind camera becomes hidden');
  assert.equal(createdLabels, 2);
  canvas.onunload();
});
