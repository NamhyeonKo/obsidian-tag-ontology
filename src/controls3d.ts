import type { SharedGraphSettingsPatch, SharedGraphState, SharedGraphStatePatch } from '@tag-ontology/ui/adapter';
import { focusFlagsFromMode, type GraphMode } from 'tag-ontology/view';
import type { Settings } from './settings.ts';

export type DisplayChangeKind = 'arrows' | 'fade' | 'nodeSize' | 'linkThickness' | 'labels' | 'tagSizing' | 'focus' | 'reset';
export type Sync3dChange = 'filters' | 'forces' | 'dragTension' | 'displayReset' | DisplayChangeKind;

const DISPLAY_KINDS = {
  arrows: 'arrows',
  textFadeThreshold: 'fade',
  nodeSize: 'nodeSize',
  linkThickness: 'linkThickness',
  perspectiveLabels: 'labels',
  labelSize: 'labels',
} as const satisfies Record<keyof SharedGraphState['display'], Sync3dChange>;

/** The settings panel state shared by the 2D and 3D views: both read and write the same fields. */
export function sharedGraphState(s: Settings, layout: GraphMode): SharedGraphState {
  return {
    layout,
    expanded: [...s.expanded],
    showNotes: s.showNotes,
    showRelated: s.showRelated,
    filters: { search: s.filters3d.search, orphans: s.filters3d.orphans, attachments: s.filters3d.attachments, existingOnly: s.filters3d.existingOnly },
    display: { ...s.display3d, perspectiveLabels: s.perspectiveLabels, labelSize: s.labelSize },
    forces: { ...s.forces3d, dragTension: s.dragTension3d },
  };
}

/** Writes a panel change into the settings and returns what the views have to redo for it. */
export function applyStatePatch(s: Settings, patch: SharedGraphStatePatch): Sync3dChange[] {
  if (patch.filters && patch.display && patch.forces) {
    applyFields(s, patch);
    return ['reset'];
  }
  const changes = new Set<Sync3dChange>();
  if (patch.filters) changes.add('filters');
  const displayKeys = Object.keys(patch.display ?? {}) as (keyof SharedGraphState['display'])[];
  if (displayKeys.length > 1) changes.add('displayReset');
  else for (const key of displayKeys) changes.add(DISPLAY_KINDS[key]);
  if (patch.forces) {
    if (patch.forces.dragTension !== undefined) changes.add('dragTension');
    if (Object.keys(patch.forces).some(key => key !== 'dragTension')) changes.add('forces');
  }
  applyFields(s, patch);
  return [...changes];
}

export function applySettingsPatch(s: Settings, patch: SharedGraphSettingsPatch): Sync3dChange[] {
  const changes: Sync3dChange[] = [];
  if (patch.tagSizeMode !== undefined) s.tagSizeMode = patch.tagSizeMode;
  if (patch.tagSizeBasis !== undefined) s.tagSizeBasis = patch.tagSizeBasis;
  if (patch.noteLinkSize !== undefined) s.noteLinkSize = patch.noteLinkSize;
  if (patch.tagSizeMode !== undefined || patch.tagSizeBasis !== undefined || patch.noteLinkSize !== undefined) changes.push('tagSizing');
  if (patch.focusMode !== undefined) {
    Object.assign(s, { focusMode: patch.focusMode, ...focusFlagsFromMode(patch.focusMode) });
    changes.push('focus');
  }
  return changes;
}

function applyFields(s: Settings, patch: SharedGraphStatePatch): void {
  if (patch.filters) s.filters3d = { ...s.filters3d, ...patch.filters };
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
}
