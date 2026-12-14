import type { Ontology } from 'tag-ontology';
import { getLocale, type Highlight, type NativeData, type Resolved, type Tone } from 'tag-ontology/view';

export type FocusMode = 'off' | 'neighbors' | 'direct+notes' | 'branch' | 'branch+direct-notes' | 'branch+notes';

export const FOCUS_MODES: readonly FocusMode[] = [
  'off',
  'neighbors',
  'direct+notes',
  'branch',
  'branch+direct-notes',
  'branch+notes',
];

export interface LegacyFocusFlags {
  focus: boolean;
  focusDescendants: boolean;
  focusNotes: boolean;
}

export interface FocusIdsInput {
  model: Ontology;
  base?: NativeData;
  layered: NativeData;
  resolved: Resolved;
  tag: string;
  mode: FocusMode;
}

export interface FocusModeLabels {
  name: string;
  desc: string;
  modes: Record<FocusMode, string>;
}

/** Convert legacy 3-boolean Focus flags to a unified `FocusMode`. */
export function focusModeFromLegacy(flags: LegacyFocusFlags): FocusMode {
  if (!flags.focus) return 'off';
  if (flags.focusNotes) return flags.focusDescendants ? 'branch+notes' : 'direct+notes';
  return flags.focusDescendants ? 'branch' : 'neighbors';
}

/** Expand a `FocusMode` back to the legacy 3-boolean flags for backwards compatibility. */
export function focusFlagsFromMode(mode: FocusMode): LegacyFocusFlags {
  return {
    focus: mode !== 'off',
    focusDescendants: mode === 'branch' || mode === 'branch+direct-notes' || mode === 'branch+notes',
    focusNotes: mode === 'direct+notes' || mode === 'branch+direct-notes' || mode === 'branch+notes',
  };
}

/**
 * Compute the set of visible node IDs kept bright by Focus for `tag` under `mode`.
 * Returns `undefined` when Focus is off or `tag` is not currently visible.
 */
export function focusIdsForMode(input: FocusIdsInput): Set<string> | undefined {
  const { model, base, layered, resolved, tag, mode } = input;
  if (mode === 'off' || !resolved.visible.has(tag)) return undefined;

  const visibleIds = (tags: Iterable<string>): string[] => {
    const out: string[] = [];
    for (const item of tags) {
      if (!resolved.visible.has(item)) continue;
      const id = resolved.idOf.get(item);
      if (id) out.push(id);
    }
    return out;
  };

  const includeDescendants = mode === 'branch' || mode === 'branch+direct-notes' || mode === 'branch+notes';
  const branch = new Set(visibleIds(includeDescendants ? [tag, ...model.descendants(tag)] : [tag]));
  const neighbors = [
    ...(model.entries.get(tag)?.broader ?? []),
    ...(model.children.get(tag) ?? []),
    ...model.related(tag),
  ];
  const ids = new Set([...branch, ...visibleIds(neighbors)]);

  if (mode === 'direct+notes' || mode === 'branch+direct-notes') {
    const tagId = resolved.idOf.get(tag);
    if (tagId) {
      const sourceData = base ?? layered;
      const tagLinks = sourceData.nodes[tagId]?.links;
      for (const [id, node] of Object.entries(layered.nodes)) {
        if (node.type === 'tag') continue;
        if (sourceData.nodes[id]?.links[tagId] || tagLinks?.[id]) ids.add(id);
      }
    }
  } else if (mode === 'branch+notes') {
    for (const [id, node] of Object.entries(layered.nodes)) {
      if (node.type !== 'tag') {
        if (Object.entries(node.links).some(([target, active]) => active && branch.has(target))) ids.add(id);
      } else if (branch.has(id)) {
        for (const [target, active] of Object.entries(node.links)) {
          if (active && layered.nodes[target] && layered.nodes[target].type !== 'tag') ids.add(target);
        }
      }
    }
  }

  return ids;
}

/**
 * Determine edge tone under Focus/hover highlighting.
 * Unlike `linkTone` in `tag-ontology/view`, when not hovering (`hovered: false`) an edge whose
 * endpoint is outside `lit` always fades even if the other endpoint is `center`.
 */
export function focusLinkTone(source: string, target: string, { center, lit, hovered }: Highlight): Tone {
  if (!lit) return 'normal';
  if (hovered) return source === center || target === center ? 'accent' : 'faded';
  return lit.has(source) && lit.has(target) ? 'accent' : 'faded';
}

const KO_LABELS: FocusModeLabels = {
  name: '포커스 모드',
  desc: '선택한 태그와 주변 맥락만 밝게 남기고 나머지는 흐리게 표시합니다.',
  modes: {
    off: '끔',
    neighbors: '인접 태그',
    'direct+notes': '인접 태그 + 인접 노트',
    branch: '하위 태그',
    'branch+direct-notes': '하위 태그 + 인접 노트',
    'branch+notes': '하위 태그 + 하위 노트',
  },
};

const EN_LABELS: FocusModeLabels = {
  name: 'Focus mode',
  desc: 'Keep the selected tag and its context bright while fading the rest of the graph.',
  modes: {
    off: 'Off',
    neighbors: 'Neighbor tags',
    'direct+notes': 'Neighbor tags and direct notes',
    branch: 'Descendant tags',
    'branch+direct-notes': 'Descendant tags and direct notes',
    'branch+notes': 'Descendant tags and descendant notes',
  },
};

/** Return localized labels for the unified Focus mode dropdown. */
export function focusModeLabels(locale = getLocale()): FocusModeLabels {
  return locale === 'ko' ? KO_LABELS : EN_LABELS;
}
