import assert from 'node:assert/strict';
import test from 'node:test';
import { DICTIONARY_LOCATIONS } from 'tag-ontology';
import { AUTOMATIC_DICTIONARIES, LEGACY_DICTIONARY, TOW_DICTIONARY, TOW_FOLDER_DICTIONARY, sanitizeViewSettings, DEFAULT_VIEW_SETTINGS } from 'tag-ontology/view';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/settings.ts';

test('defaults to tow/ and treats only the legacy root default as unchosen', () => {
  assert.equal(DEFAULT_SETTINGS.dictionaryPath, 'tow/tag-dictionary.json');
  assert.equal(LEGACY_DICTIONARY, 'Tag-Dictionary.json');
  assert.deepEqual(AUTOMATIC_DICTIONARIES, DICTIONARY_LOCATIONS);
  assert.equal(TOW_FOLDER_DICTIONARY, 'tow/tag-dictionary.json');
  assert.equal(TOW_DICTIONARY, '.tow/tag-dictionary.json');
  assert.equal(sanitizeSettings({}, '.obsidian').dictionaryPathExplicit, false);
  // Settings from before 0.10.0 have no flag: only the old default counts as unchosen.
  assert.equal(sanitizeSettings({ dictionaryPath: 'Tag-Dictionary.json' }, '.obsidian').dictionaryPathExplicit, false);
  assert.equal(sanitizeSettings({ dictionaryPath: 'tow/tag-dictionary.json' }, '.obsidian').dictionaryPathExplicit, true);
  assert.equal(sanitizeSettings({ dictionaryPath: 'custom.json', dictionaryPathExplicit: true }, '.obsidian').dictionaryPathExplicit, true);
  assert.equal(sanitizeSettings({ locationNoticeShown: true }, '.obsidian').locationNoticeShown, true);
  assert.equal(sanitizeSettings({ locationNoticeShown: 'yes' }, '.obsidian').locationNoticeShown, false);
});

test('plugin settings are the view settings plus the Obsidian-only fields', () => {
  const legacy = { highlightColor: '#8b6cef', tagColor: '#8b6cef', layout: 'radial', customHierarchyPalette: ['#112233'],
    dictionaryPath: 'Tag-Dictionary.json', locationNoticeShown: true };
  assert.deepEqual(sanitizeSettings(legacy, '.obsidian'),
    { ...sanitizeViewSettings(legacy, '.obsidian'), dictionaryPathExplicit: false, locationNoticeShown: true, integrateCoreGraph: false });
  assert.deepEqual(DEFAULT_SETTINGS, { ...DEFAULT_VIEW_SETTINGS, dictionaryPathExplicit: false, locationNoticeShown: false, integrateCoreGraph: false });
  assert.deepEqual(sanitizeSettings(null, '.obsidian'), DEFAULT_SETTINGS);
  assert.equal(sanitizeSettings({ integrateCoreGraph: true }, '.obsidian').integrateCoreGraph, true);
  assert.equal(sanitizeSettings({ integrateCoreGraph: 'yes' }, '.obsidian').integrateCoreGraph, false);
});

test('sanitizes tagSizeMode and tagSizeBasis with defaults', () => {
  assert.equal(DEFAULT_SETTINGS.tagSizeMode, 'cumulative');
  assert.equal(DEFAULT_SETTINGS.tagSizeBasis, 'tag');
  assert.equal(sanitizeSettings({ tagSizeMode: 'visible', tagSizeBasis: 'link' }, '.obsidian').tagSizeMode, 'visible');
  assert.equal(sanitizeSettings({ tagSizeMode: 'visible', tagSizeBasis: 'link' }, '.obsidian').tagSizeBasis, 'link');
  assert.equal(sanitizeSettings({ tagSizeMode: 'expanded', tagSizeBasis: 'tag+link' }, '.obsidian').tagSizeMode, 'expanded');
  assert.equal(sanitizeSettings({ tagSizeMode: 'expanded', tagSizeBasis: 'tag+link' }, '.obsidian').tagSizeBasis, 'tag+link');
  const invalid = sanitizeSettings({ tagSizeMode: 'invalid', tagSizeBasis: 123 }, '.obsidian');
  assert.equal(invalid.tagSizeMode, 'cumulative');
  assert.equal(invalid.tagSizeBasis, 'tag');
});

test('sanitizes focusMode with legacy migration and noteLinkSize toggle', () => {
  assert.equal(DEFAULT_SETTINGS.focusMode, 'off');
  assert.equal(DEFAULT_SETTINGS.noteLinkSize, true);

  const migratedBranchNotes = sanitizeSettings({ focus: true, focusDescendants: true, focusNotes: true }, '.obsidian');
  assert.equal(migratedBranchNotes.focusMode, 'branch+notes');

  const migratedDirectNotes = sanitizeSettings({ focus: true, focusDescendants: false, focusNotes: true }, '.obsidian');
  assert.equal(migratedDirectNotes.focusMode, 'direct+notes');

  const explicitBranch = sanitizeSettings({ focusMode: 'branch' }, '.obsidian');
  assert.equal(explicitBranch.focusMode, 'branch');
  assert.equal(explicitBranch.focus, true);
  assert.equal(explicitBranch.focusDescendants, true);
  assert.equal(explicitBranch.focusNotes, false);

  const explicitOff = sanitizeSettings({ focusMode: 'off', focus: true }, '.obsidian');
  assert.equal(explicitOff.focusMode, 'off');
  assert.equal(explicitOff.focus, false);

  assert.equal(sanitizeSettings({ noteLinkSize: false }, '.obsidian').noteLinkSize, false);
  assert.equal(sanitizeSettings({ noteLinkSize: 'no' }, '.obsidian').noteLinkSize, true);
});
