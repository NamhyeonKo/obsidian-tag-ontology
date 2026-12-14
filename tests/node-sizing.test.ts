import assert from 'node:assert/strict';
import test from 'node:test';
import { Ontology, type Note } from 'tag-ontology';
import { buildLayer, type NativeData } from 'tag-ontology/view';
import {
  TAG_SIZE_BASES,
  TAG_SIZE_MODES,
  computeTagWeights,
  isDefaultTagSizing,
  tagSizingLabels,
  type TagSizeBasis,
  type TagSizeMode,
} from '../src/node-sizing.ts';

function createFixture() {
  const raw = {
    ai: { description: 'Artificial intelligence', aliases: [], broader: [] },
    llm: { description: 'Large language models', aliases: [], broader: ['ai'] },
    rag: { description: 'Retrieval augmented generation', aliases: [], broader: ['ai'] },
    ml: { description: 'Machine learning', aliases: [], broader: [], related: ['ai'] },
    unplaced: { description: 'Unplaced tag', aliases: [] },
  };
  const notes: Note[] = [
    { path: 'n1.md', tags: ['ai'] },
    { path: 'n2.md', tags: ['ai'] },
    { path: 'n3.md', tags: ['llm'] },
    { path: 'n4.md', tags: ['llm'] },
    { path: 'shared.md', tags: ['llm', 'rag'] },
    { path: 'n5.md', tags: ['rag'] },
    { path: 'n6.md', tags: ['ml'] },
    { path: 'n7.md', tags: ['unplaced'] },
  ];
  const model = new Ontology(raw, notes);
  const base: NativeData = {
    nodes: {
      'n1.md': { type: '', links: { '#ai': true } },
      'n2.md': { type: '', links: { '#ai': true } },
      'n3.md': { type: '', links: { '#llm': true } },
      'n4.md': { type: '', links: { '#llm': true } },
      'shared.md': { type: '', links: { '#llm': true, '#rag': true } },
      'n5.md': { type: '', links: { '#rag': true } },
      'n6.md': { type: '', links: { '#ml': true } },
      'n7.md': { type: '', links: { '#unplaced': true } },
      '#ai': { type: 'tag', links: {} },
      '#llm': { type: 'tag', links: {} },
      '#rag': { type: 'tag', links: {} },
      '#ml': { type: 'tag', links: {} },
      '#unplaced': { type: 'tag', links: {} },
    },
    numLinks: 9,
  };
  return { model, base };
}

function undirectedDegrees(data: NativeData): Map<string, number> {
  const neighbors = new Map<string, Set<string>>();
  for (const id of Object.keys(data.nodes)) neighbors.set(id, new Set());
  for (const [id, node] of Object.entries(data.nodes)) {
    for (const [target, active] of Object.entries(node.links)) {
      if (!active || target === id || !Object.hasOwn(data.nodes, target)) continue;
      neighbors.get(id)!.add(target);
      neighbors.get(target)!.add(id);
    }
  }
  return new Map([...neighbors].map(([id, set]) => [id, set.size]));
}

test('visible + tag+link matches exact undirected degree for all tag nodes and excludes notes', () => {
  const { model, base } = createFixture();
  for (const expandedList of [[], ['ai'], ['ai', 'llm']]) {
    for (const showNotes of [true, false]) {
      for (const showRelated of [true, false]) {
        const expanded = new Set(expandedList);
        const layer = buildLayer(base, model, { expanded, showNotes, showRelated });
        const weights = computeTagWeights({
          model,
          base,
          layered: layer.data,
          resolved: layer.resolved,
          expanded,
          mode: 'visible',
          basis: 'tag+link',
        });
        const degrees = undirectedDegrees(layer.data);
        for (const [id, node] of Object.entries(layer.data.nodes)) {
          if (node.type === 'tag') {
            assert.equal(weights.get(id), degrees.get(id), `${id} (${expandedList.join(',')}, notes=${showNotes}, related=${showRelated})`);
          } else {
            assert.equal(weights.has(id), false, `note ${id} should not be in weights`);
          }
        }
      }
    }
  }
});

test('3x3 sizing matrix computes expected weights when #ai is collapsed vs expanded', () => {
  const { model, base } = createFixture();

  const expected: Record<TagSizeMode, Record<TagSizeBasis, { collapsed: Record<string, number>; expanded: Record<string, number> }>> = {
    visible: {
      tag: {
        collapsed: { '#ai': 0, '#ml': 0, '#unplaced': 0 },
        expanded: { '#ai': 2, '#llm': 1, '#rag': 1, '#ml': 0, '#unplaced': 0 },
      },
      link: {
        collapsed: { '#ai': 6, '#ml': 1, '#unplaced': 1 },
        expanded: { '#ai': 2, '#llm': 3, '#rag': 2, '#ml': 1, '#unplaced': 1 },
      },
      'tag+link': {
        collapsed: { '#ai': 6, '#ml': 1, '#unplaced': 1 },
        expanded: { '#ai': 4, '#llm': 4, '#rag': 3, '#ml': 1, '#unplaced': 1 },
      },
    },
    cumulative: {
      tag: {
        collapsed: { '#ai': 2, '#ml': 0, '#unplaced': 0 },
        expanded: { '#ai': 2, '#llm': 1, '#rag': 1, '#ml': 0, '#unplaced': 0 },
      },
      link: {
        collapsed: { '#ai': 6, '#ml': 1, '#unplaced': 1 },
        expanded: { '#ai': 6, '#llm': 3, '#rag': 2, '#ml': 1, '#unplaced': 1 },
      },
      'tag+link': {
        collapsed: { '#ai': 8, '#ml': 1, '#unplaced': 1 },
        expanded: { '#ai': 8, '#llm': 4, '#rag': 3, '#ml': 1, '#unplaced': 1 },
      },
    },
    expanded: {
      tag: {
        collapsed: { '#ai': 0, '#ml': 0, '#unplaced': 0 },
        expanded: { '#ai': 2, '#llm': 1, '#rag': 1, '#ml': 0, '#unplaced': 0 },
      },
      link: {
        collapsed: { '#ai': 2, '#ml': 1, '#unplaced': 1 },
        expanded: { '#ai': 6, '#llm': 3, '#rag': 2, '#ml': 1, '#unplaced': 1 },
      },
      'tag+link': {
        collapsed: { '#ai': 2, '#ml': 1, '#unplaced': 1 },
        expanded: { '#ai': 8, '#llm': 4, '#rag': 3, '#ml': 1, '#unplaced': 1 },
      },
    },
  };

  for (const mode of TAG_SIZE_MODES) {
    for (const basis of TAG_SIZE_BASES) {
      for (const state of ['collapsed', 'expanded'] as const) {
        const expanded = state === 'expanded' ? new Set(['ai']) : new Set<string>();
        const layer = buildLayer(base, model, { expanded, showNotes: true, showRelated: false });
        const weights = computeTagWeights({
          model,
          base,
          layered: layer.data,
          resolved: layer.resolved,
          expanded,
          mode,
          basis,
        });
        assert.deepEqual(Object.fromEntries(weights), expected[mode][basis][state], `${mode} x ${basis} (${state})`);
      }
    }
  }
});

test('showRelated adds related tag edges and hidden notes still count in cumulative/expanded link modes', () => {
  const { model, base } = createFixture();

  const collapsedRelated = buildLayer(base, model, { expanded: new Set(), showNotes: true, showRelated: true });
  assert.equal(computeTagWeights({
    model, base, layered: collapsedRelated.data, resolved: collapsedRelated.resolved,
    expanded: new Set(), mode: 'expanded', basis: 'tag+link',
  }).get('#ai'), 3); // 2 direct notes + 1 related (#ml)
  assert.equal(computeTagWeights({
    model, base, layered: collapsedRelated.data, resolved: collapsedRelated.resolved,
    expanded: new Set(), mode: 'cumulative', basis: 'tag+link',
  }).get('#ai'), 9); // 6 deduped subtree notes + 2 descendants + 1 related (#ml)

  const expandedRelated = buildLayer(base, model, { expanded: new Set(['ai']), showNotes: true, showRelated: true });
  assert.equal(computeTagWeights({
    model, base, layered: expandedRelated.data, resolved: expandedRelated.resolved,
    expanded: new Set(['ai']), mode: 'visible', basis: 'tag+link',
  }).get('#ai'), 5); // 2 direct notes + 2 children + 1 related

  // When showNotes = false (e.g. tree layouts), cumulative + link still counts base notes.
  const treeExpanded = new Set(['ai', 'llm']);
  const treeLayer = buildLayer(base, model, { expanded: treeExpanded, showNotes: false, showRelated: false });
  const treeCumulativeLink = computeTagWeights({
    model, base, layered: treeLayer.data, resolved: treeLayer.resolved,
    expanded: treeExpanded, mode: 'cumulative', basis: 'link',
  });
  assert.deepEqual(Object.fromEntries(treeCumulativeLink), {
    '#ai': 6,
    '#llm': 3,
    '#rag': 2,
    '#ml': 1,
    '#unplaced': 1,
  });

  // Leaf tag (#llm) and unplaced tag (#unplaced) stay at direct count even when listed in expanded.
  const leafWeights = computeTagWeights({
    model, base, layered: treeLayer.data, resolved: treeLayer.resolved,
    expanded: new Set(['ai', 'llm', 'unplaced']), mode: 'expanded', basis: 'tag+link',
  });
  assert.equal(leafWeights.get('#llm'), 4); // 1 parent (#ai) + 3 direct notes
  assert.equal(leafWeights.get('#unplaced'), 1); // 0 tag edges + 1 direct note
});

test('deduplicates bidirectional edges and ignores self-loops', () => {
  const { model, base } = createFixture();
  base.nodes['#ai']!.links['n1.md'] = true;
  base.nodes['#ai']!.links['#ai'] = true;
  const expanded = new Set(['ai']);
  const layer = buildLayer(base, model, { expanded, showNotes: true, showRelated: false });
  const weights = computeTagWeights({
    model, base, layered: layer.data, resolved: layer.resolved,
    expanded, mode: 'visible', basis: 'tag+link',
  });
  assert.equal(weights.get('#ai'), 4);
});

test('isDefaultTagSizing returns true only for visible + tag+link', () => {
  for (const mode of TAG_SIZE_MODES) {
    for (const basis of TAG_SIZE_BASES) {
      assert.equal(isDefaultTagSizing(mode, basis), mode === 'visible' && basis === 'tag+link');
    }
  }
});

test('tagSizingLabels returns non-empty labels for ko and en', () => {
  for (const locale of ['ko', 'en'] as const) {
    const labels = tagSizingLabels(locale);
    assert.ok(labels.modeName.length > 0);
    assert.ok(labels.modeDesc.length > 0);
    assert.ok(labels.basisName.length > 0);
    assert.ok(labels.basisDesc.length > 0);
    assert.ok(labels.noteLinkSizeName.length > 0);
    assert.ok(labels.noteLinkSizeDesc.length > 0);
    for (const mode of TAG_SIZE_MODES) assert.ok(labels.modes[mode].length > 0);
    for (const basis of TAG_SIZE_BASES) assert.ok(labels.bases[basis].length > 0);
  }
  assert.notEqual(tagSizingLabels('ko').modeName, tagSizingLabels('en').modeName);
  assert.notEqual(tagSizingLabels('ko').noteLinkSizeName, tagSizingLabels('en').noteLinkSizeName);
});

test('ignores note-to-note wikilinks when computing tag weights', () => {
  const { model, base } = createFixture();
  base.nodes['n1.md']!.links['n2.md'] = true;
  base.nodes['n3.md']!.links['n5.md'] = true;
  const expanded = new Set<string>();
  const layer = buildLayer(base, model, { expanded, showNotes: true, showRelated: false });
  const weights = computeTagWeights({
    model, base, layered: layer.data, resolved: layer.resolved,
    expanded, mode: 'cumulative', basis: 'tag+link',
  });
  assert.equal(weights.get('#ai'), 8);
});
