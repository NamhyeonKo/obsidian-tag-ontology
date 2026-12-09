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

test('plugin settings are the view settings plus the two Obsidian-only fields', () => {
  const legacy = { highlightColor: '#8b6cef', tagColor: '#8b6cef', layout: 'radial', customHierarchyPalette: ['#112233'],
    dictionaryPath: 'Tag-Dictionary.json', locationNoticeShown: true };
  assert.deepEqual(sanitizeSettings(legacy, '.obsidian'),
    { ...sanitizeViewSettings(legacy, '.obsidian'), dictionaryPathExplicit: false, locationNoticeShown: true });
  assert.deepEqual(DEFAULT_SETTINGS, { ...DEFAULT_VIEW_SETTINGS, dictionaryPathExplicit: false, locationNoticeShown: false });
  assert.deepEqual(sanitizeSettings(null, '.obsidian'), DEFAULT_SETTINGS);
});
