import { paletteGroups, paletteSelection } from 'tag-ontology/view';
import type { Settings } from './settings.ts';

export function fillPaletteSelect(select: HTMLSelectElement, settings: Settings): void {
  select.empty();
  for (const group of paletteGroups(settings)) {
    if (!group.options.length) continue;
    const el = select.createEl('optgroup', { attr: { label: group.label } });
    for (const option of group.options) el.createEl('option', { text: option.label, value: option.value });
  }
  select.value = paletteSelection(settings);
}
