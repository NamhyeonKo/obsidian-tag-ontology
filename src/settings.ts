import { DEFAULT_VIEW_SETTINGS, LEGACY_DICTIONARY, isValidDictionaryPath, sanitizeViewSettings, type ViewSettings } from 'tag-ontology/view';

export interface Settings extends ViewSettings {
  dictionaryPathExplicit: boolean;
  locationNoticeShown: boolean;
  // Opt-in desktop setting: layer 2D onto Obsidian's built-in Graph view instead of opening the standalone Tag Ontology graph view.
  integrateCoreGraph: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  ...DEFAULT_VIEW_SETTINGS,
  dictionaryPathExplicit: false,
  locationNoticeShown: false,
  integrateCoreGraph: false,
};

const recordOf = (raw: unknown): Record<string, unknown> =>
  raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};

export function sanitizeSettings(raw: unknown, configDir: string): Settings {
  const value = recordOf(raw);
  return {
    ...sanitizeViewSettings(raw, configDir),
    // Before 0.10.0, the legacy default was the only dictionary path treated as unchosen.
    dictionaryPathExplicit: typeof value.dictionaryPathExplicit === 'boolean' ? value.dictionaryPathExplicit
      : !Object.hasOwn(value, 'dictionaryPathExplicit') && typeof value.dictionaryPath === 'string' && value.dictionaryPath !== LEGACY_DICTIONARY
        && isValidDictionaryPath(value.dictionaryPath, configDir),
    locationNoticeShown: typeof value.locationNoticeShown === 'boolean' ? value.locationNoticeShown : DEFAULT_SETTINGS.locationNoticeShown,
    integrateCoreGraph: typeof value.integrateCoreGraph === 'boolean' ? value.integrateCoreGraph : DEFAULT_SETTINGS.integrateCoreGraph,
  };
}
