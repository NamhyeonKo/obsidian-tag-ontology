import assert from 'node:assert/strict';
import test from 'node:test';
import { applySettingsPatch, applyStatePatch, sharedGraphState } from '../src/controls3d.ts';
import { DEFAULT_SETTINGS, type Settings } from '../src/settings.ts';

const fresh = (): Settings => structuredClone(DEFAULT_SETTINGS);

test('2D and 3D panels read the same settings fields', () => {
  const s = fresh();
  s.display3d.nodeSize = 2;
  s.forces3d.repel = 5;
  s.dragTension3d = false;
  s.labelSize = 1.3;
  for (const layout of ['force', '3d'] as const) {
    const state = sharedGraphState(s, layout);
    assert.equal(state.layout, layout);
    assert.equal(state.display.nodeSize, 2);
    assert.equal(state.display.labelSize, 1.3);
    assert.equal(state.forces.repel, 5);
    assert.equal(state.forces.dragTension, false);
  }
});

test('a single panel change writes its field and names the matching redraw', () => {
  const s = fresh();
  assert.deepEqual(applyStatePatch(s, { filters: { orphans: false } }), ['filters']);
  assert.equal(s.filters3d.orphans, false);
  assert.deepEqual(applyStatePatch(s, { display: { textFadeThreshold: 1 } }), ['fade']);
  assert.equal(s.display3d.textFadeThreshold, 1);
  assert.deepEqual(applyStatePatch(s, { display: { labelSize: 1.2 } }), ['labels']);
  assert.equal(s.labelSize, 1.2);
  assert.deepEqual(applyStatePatch(s, { display: { perspectiveLabels: false } }), ['labels']);
  assert.equal(s.perspectiveLabels, false);
  assert.deepEqual(applyStatePatch(s, { forces: { dragTension: false } }), ['dragTension']);
  assert.equal(s.dragTension3d, false);
  assert.deepEqual(applyStatePatch(s, { forces: { link: 0.5 } }), ['forces']);
  assert.equal(s.forces3d.link, 0.5);
  assert.equal('dragTension' in s.forces3d, false, 'dragTension stays out of forces3d');
});

test('section and full resets map to displayReset and reset', () => {
  const s = fresh();
  s.display3d.nodeSize = 3;
  const d = DEFAULT_SETTINGS;
  const display = { ...d.display3d, perspectiveLabels: d.perspectiveLabels, labelSize: d.labelSize };
  assert.deepEqual(applyStatePatch(s, { display }), ['displayReset']);
  assert.equal(s.display3d.nodeSize, d.display3d.nodeSize);
  s.forces3d.repel = 9;
  assert.deepEqual(applyStatePatch(s, { forces: { ...d.forces3d, dragTension: true } }), ['dragTension', 'forces']);
  assert.equal(s.forces3d.repel, d.forces3d.repel);
  s.filters3d.search = 'x';
  assert.deepEqual(applyStatePatch(s, { filters: { ...d.filters3d }, display, forces: { ...d.forces3d, dragTension: true } }), ['reset']);
  assert.equal(s.filters3d.search, '');
});

test('sizing and focus settings patches', () => {
  const s = fresh();
  assert.deepEqual(applySettingsPatch(s, { tagSizeMode: 'visible' }), ['tagSizing']);
  assert.equal(s.tagSizeMode, 'visible');
  assert.deepEqual(applySettingsPatch(s, { focusMode: 'neighbors' }), ['focus']);
  assert.equal(s.focusMode, 'neighbors');
  assert.deepEqual(applySettingsPatch(s, { tagSizeBasis: 'tag', noteLinkSize: true, focusMode: 'off' }), ['tagSizing', 'focus']);
});
