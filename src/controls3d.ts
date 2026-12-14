import { Setting, debounce, setIcon, setTooltip, type Debouncer } from 'obsidian';
import { FORCES, LABEL_SIZE, LINK_THICKNESS, NODE_SIZE, TEXT_FADE, focusFlagsFromMode, t, type FocusMode, type Forces, type StringMessageKey, type TagSizeBasis, type TagSizeMode } from 'tag-ontology/view';
import { DEFAULT_SETTINGS, type Settings } from './settings.ts';

export type DisplayChangeKind = 'arrows' | 'fade' | 'nodeSize' | 'linkThickness' | 'labels' | 'tagSizing' | 'focus' | 'reset';
export type Sync3dChange = 'filters' | 'forces' | 'dragTension' | 'displayReset' | DisplayChangeKind;
type SectionKey = 'filters' | 'display' | 'forces';
type FilterToggleKey = 'attachments' | 'existingOnly' | 'orphans';

export interface ControlsOwner {
  settings: Settings;
  saveState(): Promise<void> | void;
}

export interface Controls3DCallbacks {
  onFilters(): void;
  onDisplay(kind: DisplayChangeKind): void;
  onForces(): void;
  onDragTension(): void;
  onResetAll(): void;
}

const FORCE_LABELS: Record<keyof Forces, StringMessageKey> = {
  center: 'controls3d.centerForce',
  repel: 'controls3d.repelForce',
  link: 'controls3d.linkForce',
  distance: 'controls3d.linkDistance',
};

const FILTER_TOGGLES: readonly [FilterToggleKey, StringMessageKey, StringMessageKey][] = [
  ['attachments', 'controls3d.attachments', 'controls3d.attachmentsTooltip'],
  ['existingOnly', 'controls3d.existingOnly', 'controls3d.existingOnlyTooltip'],
  ['orphans', 'controls3d.orphans', 'controls3d.orphansTooltip'],
];

/** 2D-style collapsible gear settings panel for 3D graph views. */
export class Controls3D {
  private readonly panel: HTMLElement;
  private readonly owner: ControlsOwner;
  private readonly callbacks: Controls3DCallbacks;
  private readonly collapsed = new Set<SectionKey>();
  private readonly debouncedFilter: Debouncer<[], void>;
  private readonly debouncedSave: Debouncer<[], void>;
  private syncs: Array<() => void> = [];

  constructor(root: HTMLElement, owner: ControlsOwner, callbacks: Controls3DCallbacks) {
    this.owner = owner;
    this.callbacks = callbacks;
    this.panel = root.createDiv('graph-controls is-close tag-ontology-3d-controls');
    this.debouncedFilter = debounce(() => this.callbacks.onFilters(), 150, true);
    this.debouncedSave = debounce(() => { void this.owner.saveState(); }, 500, true);
    this.render();
  }

  /** Sync every control value from the latest owner settings (for tabs sharing state). */
  sync() {
    for (const update of this.syncs) update();
  }

  /** Re-render labels and tooltips in the current locale while keeping open and collapsed state. */
  refreshLocale() {
    this.render();
  }

  /** Flush pending state saves and cancel pending debounced filter redraws on teardown. */
  destroy() {
    this.debouncedFilter.cancel();
    this.debouncedSave.run();
  }

  private saveNow() {
    this.debouncedSave.cancel();
    void this.owner.saveState();
  }

  private resetDefaults(section: SectionKey | 'all') {
    if (section === 'filters' || section === 'all') {
      this.debouncedFilter.cancel();
      this.owner.settings.filters3d = { ...DEFAULT_SETTINGS.filters3d };
    }
    if (section === 'display' || section === 'all') {
      this.owner.settings.display3d = { ...DEFAULT_SETTINGS.display3d };
      this.owner.settings.perspectiveLabels = DEFAULT_SETTINGS.perspectiveLabels;
      this.owner.settings.labelSize = DEFAULT_SETTINGS.labelSize;
      this.owner.settings.tagSizeMode = DEFAULT_SETTINGS.tagSizeMode;
      this.owner.settings.tagSizeBasis = DEFAULT_SETTINGS.tagSizeBasis;
      this.owner.settings.noteLinkSize = DEFAULT_SETTINGS.noteLinkSize;
      this.owner.settings.focusMode = DEFAULT_SETTINGS.focusMode;
      this.owner.settings.focus = DEFAULT_SETTINGS.focus;
      this.owner.settings.focusDescendants = DEFAULT_SETTINGS.focusDescendants;
      this.owner.settings.focusNotes = DEFAULT_SETTINGS.focusNotes;
    }
    if (section === 'forces' || section === 'all') {
      this.owner.settings.forces3d = { ...DEFAULT_SETTINGS.forces3d };
      this.owner.settings.dragTension3d = DEFAULT_SETTINGS.dragTension3d;
    }
    this.sync();
    if (section === 'all') this.callbacks.onResetAll();
    else if (section === 'filters') this.callbacks.onFilters();
    else if (section === 'display') this.callbacks.onDisplay('reset');
    else { this.callbacks.onDragTension(); this.callbacks.onForces(); }
    this.saveNow();
  }

  private render() {
    const panel = this.panel;
    panel.empty();
    this.syncs = [];

    const reset = panel.createEl('button', { cls: 'clickable-icon graph-controls-button mod-reset' });
    const close = panel.createEl('button', { cls: 'clickable-icon graph-controls-button mod-close' });
    const open = panel.createEl('button', { cls: 'clickable-icon graph-controls-button mod-open' });
    setIcon(reset, 'rotate-ccw');
    setTooltip(reset, t('controls3d.restoreAll'));
    setIcon(close, 'x');
    setTooltip(close, t('controls3d.close'));
    setIcon(open, 'settings');
    setTooltip(open, t('controls3d.openSettings'));

    const section = (key: SectionKey, title: string) => {
      const el = panel.createDiv('tree-item graph-control-section');
      const heading = el.createDiv('tree-item-self mod-collapsible');
      const icon = heading.createDiv('tree-item-icon collapse-icon');
      setIcon(icon, 'right-triangle');
      heading.createDiv('tree-item-inner').createEl('header', { cls: 'graph-control-section-header', text: title });
      const body = el.createDiv('tree-item-children');
      const applyCollapsed = (isCollapsed: boolean) => {
        el.toggleClass('is-collapsed', isCollapsed);
        icon.toggleClass('is-collapsed', isCollapsed);
        body.toggle(!isCollapsed);
      };
      applyCollapsed(this.collapsed.has(key));
      heading.addEventListener('click', () => {
        const isCollapsed = !el.hasClass('is-collapsed');
        if (isCollapsed) this.collapsed.add(key); else this.collapsed.delete(key);
        applyCollapsed(isCollapsed);
      });
      return body;
    };

    const addToggle = (
      parent: HTMLElement,
      nameKey: StringMessageKey,
      tooltipKey: StringMessageKey,
      get: () => boolean,
      set: (value: boolean) => void,
    ) => {
      const row = new Setting(parent).setName(t(nameKey)).addToggle(c => {
        c.setValue(get()).onChange(value => { if (value !== get()) set(value); });
        this.syncs.push(() => { c.setValue(get()); });
      });
      row.settingEl.addClass('mod-toggle');
      setTooltip(row.nameEl, t(tooltipKey));
    };

    const addSlider = (
      parent: HTMLElement,
      nameKey: StringMessageKey,
      range: { min: number; max: number; step: number },
      get: () => number,
      set: (value: number) => void,
    ) => {
      const row = new Setting(parent).setName(t(nameKey)).addSlider(c => {
        c.setLimits(range.min, range.max, range.step).setInstant(true).setValue(get()).onChange(value => {
          if (value !== get()) set(value);
        });
        this.syncs.push(() => { c.setValue(get()); });
      });
      row.settingEl.addClass('mod-slider');
    };

    const addDropdown = (
      parent: HTMLElement,
      nameKey: StringMessageKey,
      tooltipKey: StringMessageKey,
      options: Record<string, string>,
      get: () => string,
      set: (value: string) => void,
    ) => {
      const row = new Setting(parent).setName(t(nameKey)).addDropdown(c => {
        for (const [key, label] of Object.entries(options)) c.addOption(key, label);
        c.setValue(get()).onChange(value => { if (value !== get()) set(value); });
        this.syncs.push(() => { c.setValue(get()); });
      });
      setTooltip(row.nameEl, t(tooltipKey));
    };

    const addReset = (parent: HTMLElement, action: () => void) => {
      const row = new Setting(parent).addButton(btn => btn.setButtonText(t('common.restoreDefaults')).onClick(action));
      row.settingEl.addClass('tag-ontology-3d-reset');
    };

    // Filters section
    const filters = section('filters', t('controls3d.filtersSection'));
    const searchRow = new Setting(filters).addSearch(c => {
      c.setPlaceholder(t('controls3d.searchPlaceholder')).setValue(this.owner.settings.filters3d.search).onChange(value => {
        const next = value.slice(0, 500);
        if (next === this.owner.settings.filters3d.search) return;
        this.owner.settings.filters3d = { ...this.owner.settings.filters3d, search: next };
        this.debouncedFilter();
        this.debouncedSave();
      });
      this.syncs.push(() => { c.setValue(this.owner.settings.filters3d.search); });
    });
    searchRow.settingEl.addClass('mod-search-setting');

    for (const [key, labelKey, tooltipKey] of FILTER_TOGGLES) {
      addToggle(
        filters,
        labelKey,
        tooltipKey,
        () => this.owner.settings.filters3d[key],
        value => {
          this.debouncedFilter.cancel();
          this.owner.settings.filters3d = { ...this.owner.settings.filters3d, [key]: value };
          this.callbacks.onFilters();
          this.saveNow();
        },
      );
    }
    addReset(filters, () => this.resetDefaults('filters'));

    // Display section
    const display = section('display', t('controls3d.displaySection'));
    addToggle(
      display,
      'controls3d.arrows',
      'controls3d.arrowsTooltip',
      () => this.owner.settings.display3d.arrows,
      value => {
        this.owner.settings.display3d = { ...this.owner.settings.display3d, arrows: value };
        this.callbacks.onDisplay('arrows');
        this.saveNow();
      },
    );
    const setDisplayNum = (key: 'textFadeThreshold' | 'nodeSize' | 'linkThickness', kind: DisplayChangeKind, value: number) => {
      this.owner.settings.display3d = { ...this.owner.settings.display3d, [key]: value };
      this.callbacks.onDisplay(kind);
      this.debouncedSave();
    };
    addSlider(display, 'controls3d.textFadeThreshold', TEXT_FADE, () => this.owner.settings.display3d.textFadeThreshold, v => setDisplayNum('textFadeThreshold', 'fade', v));
    addSlider(display, 'controls3d.nodeSize', NODE_SIZE, () => this.owner.settings.display3d.nodeSize, v => setDisplayNum('nodeSize', 'nodeSize', v));
    addSlider(display, 'controls3d.linkThickness', LINK_THICKNESS, () => this.owner.settings.display3d.linkThickness, v => setDisplayNum('linkThickness', 'linkThickness', v));
    addToggle(
      display,
      'controls3d.perspectiveLabels',
      'controls3d.perspectiveLabelsTooltip',
      () => this.owner.settings.perspectiveLabels,
      value => {
        this.owner.settings.perspectiveLabels = value;
        this.callbacks.onDisplay('labels');
        this.saveNow();
      },
    );
    addSlider(
      display,
      'controls3d.labelSize',
      LABEL_SIZE,
      () => this.owner.settings.labelSize,
      value => {
        this.owner.settings.labelSize = value;
        this.callbacks.onDisplay('labels');
        this.debouncedSave();
      },
    );
    addDropdown(
      display,
      'settings.graph.tagSizeMode.name',
      'settings.graph.tagSizeMode.desc',
      {
        visible: t('settings.graph.tagSizeMode.visible'),
        cumulative: t('settings.graph.tagSizeMode.cumulative'),
        expanded: t('settings.graph.tagSizeMode.expanded'),
      } satisfies Record<TagSizeMode, string>,
      () => this.owner.settings.tagSizeMode,
      value => {
        this.owner.settings.tagSizeMode = value as TagSizeMode;
        this.callbacks.onDisplay('tagSizing');
        this.saveNow();
      },
    );
    addDropdown(
      display,
      'settings.graph.tagSizeBasis.name',
      'settings.graph.tagSizeBasis.desc',
      {
        tag: t('settings.graph.tagSizeBasis.tag'),
        link: t('settings.graph.tagSizeBasis.link'),
        'tag+link': t('settings.graph.tagSizeBasis.tagLink'),
      } satisfies Record<TagSizeBasis, string>,
      () => this.owner.settings.tagSizeBasis,
      value => {
        this.owner.settings.tagSizeBasis = value as TagSizeBasis;
        this.callbacks.onDisplay('tagSizing');
        this.saveNow();
      },
    );
    addToggle(
      display,
      'settings.graph.noteLinkSize.name',
      'settings.graph.noteLinkSize.desc',
      () => this.owner.settings.noteLinkSize,
      value => {
        this.owner.settings.noteLinkSize = value;
        this.callbacks.onDisplay('tagSizing');
        this.saveNow();
      },
    );
    addDropdown(
      display,
      'settings.focus.mode.name',
      'settings.focus.mode.desc',
      {
        off: t('settings.focus.mode.off'),
        neighbors: t('settings.focus.mode.neighbors'),
        'direct+notes': t('settings.focus.mode.directNotes'),
        branch: t('settings.focus.mode.branch'),
        'branch+direct-notes': t('settings.focus.mode.branchDirectNotes'),
        'branch+notes': t('settings.focus.mode.branchNotes'),
      } satisfies Record<FocusMode, string>,
      () => this.owner.settings.focusMode,
      value => {
        const mode = value as FocusMode;
        Object.assign(this.owner.settings, { focusMode: mode, ...focusFlagsFromMode(mode) });
        this.callbacks.onDisplay('focus');
        this.saveNow();
      },
    );
    addReset(display, () => this.resetDefaults('display'));

    // Forces section
    const forces = section('forces', t('controls3d.forcesSection'));
    addToggle(
      forces,
      'controls3d.dragTension',
      'controls3d.dragTensionTooltip',
      () => this.owner.settings.dragTension3d,
      value => {
        this.owner.settings.dragTension3d = value;
        this.callbacks.onDragTension();
        this.saveNow();
      },
    );
    for (const key of Object.keys(FORCES) as (keyof Forces)[]) {
      addSlider(
        forces,
        FORCE_LABELS[key],
        FORCES[key],
        () => this.owner.settings.forces3d[key],
        value => {
          this.owner.settings.forces3d = { ...this.owner.settings.forces3d, [key]: value };
          this.callbacks.onForces();
          this.debouncedSave();
        },
      );
    }
    addReset(forces, () => this.resetDefaults('forces'));

    reset.addEventListener('click', () => this.resetDefaults('all'));
    open.addEventListener('click', () => {
      this.sync();
      panel.removeClass('is-close');
    });
    close.addEventListener('click', () => panel.addClass('is-close'));
  }
}
