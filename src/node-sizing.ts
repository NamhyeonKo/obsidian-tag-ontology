import type { Ontology } from 'tag-ontology';
import { getLocale, type NativeData, type Resolved } from 'tag-ontology/view';

export type TagSizeMode = 'visible' | 'cumulative' | 'expanded';
export type TagSizeBasis = 'tag' | 'link' | 'tag+link';

export const TAG_SIZE_MODES: readonly TagSizeMode[] = ['visible', 'cumulative', 'expanded'];
export const TAG_SIZE_BASES: readonly TagSizeBasis[] = ['tag', 'link', 'tag+link'];

export interface TagWeightInput {
  model: Ontology;
  base: NativeData;
  layered: NativeData;
  resolved: Resolved;
  expanded: ReadonlySet<string>;
  mode: TagSizeMode;
  basis: TagSizeBasis;
}

export interface TagSizingLabels {
  modeName: string;
  modeDesc: string;
  modes: Record<TagSizeMode, string>;
  basisName: string;
  basisDesc: string;
  bases: Record<TagSizeBasis, string>;
  noteLinkSizeName: string;
  noteLinkSizeDesc: string;
}

const EMPTY_SET: ReadonlySet<string> = new Set();

function tagAdjacency(data: NativeData): Map<string, Set<string>> {
  const neighbors = new Map<string, Set<string>>();
  for (const [id, node] of Object.entries(data.nodes)) {
    if (node.type === 'tag') neighbors.set(id, new Set());
  }
  for (const [id, node] of Object.entries(data.nodes)) {
    const isTag = node.type === 'tag';
    for (const [target, active] of Object.entries(node.links)) {
      if (!active || target === id) continue;
      if (isTag) {
        if (!Object.hasOwn(data.nodes, target)) continue;
        neighbors.get(id)!.add(target);
        neighbors.get(target)?.add(id);
      } else {
        neighbors.get(target)?.add(id);
      }
    }
  }
  return neighbors;
}

function directNotesByTag(base: NativeData): Map<string, Set<string>> {
  const byTag = new Map<string, Set<string>>();
  for (const [id, node] of Object.entries(base.nodes)) {
    if (node.type === 'tag') byTag.set(id, new Set());
  }
  for (const [id, node] of Object.entries(base.nodes)) {
    const isTag = node.type === 'tag';
    for (const [target, active] of Object.entries(node.links)) {
      if (!active || target === id) continue;
      if (isTag) {
        const targetNode = base.nodes[target];
        if (targetNode && targetNode.type !== 'tag') byTag.get(id)!.add(target);
      } else {
        byTag.get(target)?.add(id);
      }
    }
  }
  return byTag;
}

function unionNoteCount(
  tags: readonly string[],
  idOf: ReadonlyMap<string, string>,
  directNotes: ReadonlyMap<string, Set<string>>,
): number {
  const seen = new Set<string>();
  for (const tag of tags) {
    const id = idOf.get(tag);
    if (!id) continue;
    for (const note of directNotes.get(id) ?? EMPTY_SET) seen.add(note);
  }
  return seen.size;
}

/**
 * Compute per-tag weights for all visible tag nodes in `layered.nodes`
 * under the selected `mode` and `basis`. Non-tag (note) nodes are omitted.
 */
export function computeTagWeights(input: TagWeightInput): Map<string, number> {
  const { model, base, layered, resolved, expanded, mode, basis } = input;
  const layeredAdj = tagAdjacency(layered);
  const directNotes = mode === 'visible' || basis === 'tag' ? undefined : directNotesByTag(base);
  const weights = new Map<string, number>();

  for (const [id, node] of Object.entries(layered.nodes)) {
    if (node.type !== 'tag') continue;

    const neighbors = layeredAdj.get(id) ?? EMPTY_SET;
    const visibleTagNeighbors: string[] = [];
    let visibleNotes = 0;
    for (const neighbor of neighbors) {
      if (layered.nodes[neighbor]?.type === 'tag') visibleTagNeighbors.push(neighbor);
      else visibleNotes++;
    }

    let tagCount: number;
    let linkCount: number;

    if (mode === 'visible') {
      tagCount = visibleTagNeighbors.length;
      linkCount = visibleNotes;
    } else {
      const tag = resolved.tagOf.get(id);
      if (!tag) {
        tagCount = visibleTagNeighbors.length;
        linkCount = directNotes?.get(id)?.size ?? 0;
      } else {
        const childrenInRange = (model.children.get(tag) ?? []).filter(child => resolved.range.has(child));
        const visibleChildIds = new Set(
          childrenInRange.filter(child => resolved.visible.has(child)).map(child => resolved.idOf.get(child)!),
        );
        const directTagEdges = visibleTagNeighbors.filter(neighbor => !visibleChildIds.has(neighbor)).length;
        const useSubtree = mode === 'cumulative' || (expanded.has(tag) && childrenInRange.length > 0);

        if (useSubtree) {
          const descendantsInRange = [...model.descendants(tag)].filter(desc => resolved.range.has(desc));
          tagCount = directTagEdges + descendantsInRange.length;
          linkCount = directNotes ? unionNoteCount([tag, ...descendantsInRange], resolved.idOf, directNotes) : 0;
        } else {
          tagCount = directTagEdges;
          linkCount = directNotes?.get(id)?.size ?? 0;
        }
      }
    }

    const weight = basis === 'tag' ? tagCount : basis === 'link' ? linkCount : tagCount + linkCount;
    weights.set(id, weight);
  }

  return weights;
}

/** Whether `(mode, basis)` matches the legacy visible-degree behavior. */
export function isDefaultTagSizing(mode: TagSizeMode, basis: TagSizeBasis): boolean {
  return mode === 'visible' && basis === 'tag+link';
}

const KO_LABELS: TagSizingLabels = {
  modeName: '태그 크기 모드',
  modeDesc: '하위 태그를 접거나 펼칠 때 태그 노드 크기가 반응하는 방식을 선택합니다.',
  modes: {
    visible: '화면 연결 (기본)',
    cumulative: '항상 크게 (하위 포함)',
    expanded: '펼치면 크게 (직접/하위 전환)',
  },
  basisName: '태그 크기 기준',
  basisDesc: '태그 노드 크기에 반영할 연결 종류를 선택합니다.',
  bases: {
    tag: '태그 연결만',
    link: '노트 연결만',
    'tag+link': '태그 + 노트 연결',
  },
  noteLinkSizeName: '연결 수에 따른 노트 크기',
  noteLinkSizeDesc: '끄면 일반 노트 노드를 모두 같은 크기로 표시합니다.',
};

const EN_LABELS: TagSizingLabels = {
  modeName: 'Tag size mode',
  modeDesc: 'Choose how tag node size responds to collapsing and expanding child tags.',
  modes: {
    visible: 'Visible links',
    cumulative: 'Always include descendants',
    expanded: 'Include descendants when expanded',
  },
  basisName: 'Tag size basis',
  basisDesc: 'Choose which connections count toward tag node size.',
  bases: {
    tag: 'Tag links only',
    link: 'Note links only',
    'tag+link': 'Tag and note links',
  },
  noteLinkSizeName: 'Scale note size by links',
  noteLinkSizeDesc: 'Size note nodes by their link count. Turn off to draw all notes at the same size.',
};

/** Return localized labels for the tag size mode and basis controls. */
export function tagSizingLabels(locale = getLocale()): TagSizingLabels {
  return locale === 'ko' ? KO_LABELS : EN_LABELS;
}
