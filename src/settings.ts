import { DEFAULT_VIEW_SETTINGS, LEGACY_DICTIONARY, isValidDictionaryPath, sanitizeViewSettings, type ViewSettings } from 'tag-ontology/view';
import { FOCUS_MODES, focusFlagsFromMode, focusModeFromLegacy, type FocusMode } from './focus-mode.ts';
import { TAG_SIZE_BASES, TAG_SIZE_MODES, type TagSizeBasis, type TagSizeMode } from './node-sizing.ts';

export interface Settings extends ViewSettings {
  dictionaryPathExplicit: boolean;
  locationNoticeShown: boolean;
  tagSizeMode: TagSizeMode;
  tagSizeBasis: TagSizeBasis;
  noteLinkSize: boolean;
  focusMode: FocusMode;
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_VIEW_SETTINGS,
  dictionaryPathExplicit: false,
  locationNoticeShown: false,
  tagSizeMode: 'visible',
  tagSizeBasis: 'tag+link',
  noteLinkSize: true,
  focusMode: 'off',
};

const recordOf = (raw: unknown): Record<string, unknown> =>
  raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};

const oneOf = <T extends string>(value: unknown, choices: readonly T[], fallback: T): T =>
  typeof value === 'string' && choices.includes(value as T) ? value as T : fallback;

export function sanitizeSettings(raw: unknown, configDir: string): Settings {
  const value = recordOf(raw);
  const view = sanitizeViewSettings(raw, configDir);
  const legacyMode = focusModeFromLegacy(view);
  const focusMode = Object.hasOwn(value, 'focusMode')
    ? oneOf(value.focusMode, FOCUS_MODES, legacyMode)
    : legacyMode;
  const focusFlags = focusMode === 'off' ? { focus: false } : focusFlagsFromMode(focusMode);
  return {
    ...view,
    ...focusFlags,
    // Before 0.10.0, the legacy default was the only dictionary path treated as unchosen.
    dictionaryPathExplicit: typeof value.dictionaryPathExplicit === 'boolean' ? value.dictionaryPathExplicit
      : !Object.hasOwn(value, 'dictionaryPathExplicit') && typeof value.dictionaryPath === 'string' && value.dictionaryPath !== LEGACY_DICTIONARY
        && isValidDictionaryPath(value.dictionaryPath, configDir),
    locationNoticeShown: typeof value.locationNoticeShown === 'boolean' ? value.locationNoticeShown : DEFAULT_SETTINGS.locationNoticeShown,
    tagSizeMode: oneOf(value.tagSizeMode, TAG_SIZE_MODES, DEFAULT_SETTINGS.tagSizeMode),
    tagSizeBasis: oneOf(value.tagSizeBasis, TAG_SIZE_BASES, DEFAULT_SETTINGS.tagSizeBasis),
    noteLinkSize: typeof value.noteLinkSize === 'boolean' ? value.noteLinkSize : DEFAULT_SETTINGS.noteLinkSize,
    focusMode,
  };
}
