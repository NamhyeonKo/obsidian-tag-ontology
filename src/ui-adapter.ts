import { Menu, Notice, Platform, setIcon, setTooltip } from 'obsidian';
import {
  readDefaultGraphTheme,
  type ContextMenuItem,
  type ContextMenuTrigger,
  type GraphHostAdapter,
  type ResolvedTheme,
  type TooltipPlacement,
  type UiIconName,
} from '@tag-ontology/ui/adapter';
import type TagOntologyPlugin from './main.ts';
import { TagSuggest } from './search.ts';

/** Thin Obsidian host adapter bridging shared `@tag-ontology/ui` views to Obsidian native APIs and theme variables. */
export function createObsidianGraphAdapter(owner: TagOntologyPlugin, container?: HTMLElement): GraphHostAdapter {
  return {
    get isMobile(): boolean {
      return Boolean(Platform?.isMobile);
    },
    renderIcon(target: HTMLElement, name: UiIconName): void {
      setIcon(target, name === 'chevron-down' ? 'right-triangle' : name);
    },
    setTooltip(target: HTMLElement, text: string, placement: TooltipPlacement = 'right'): void {
      setTooltip(target, text, { placement });
    },
    showContextMenu(trigger: ContextMenuTrigger, items: readonly ContextMenuItem[]): void {
      const menu = new Menu();
      for (const entry of items) {
        if (entry.separatorBefore) menu.addSeparator();
        menu.addItem(item => {
          item.setTitle(entry.label);
          if (entry.icon) item.setIcon(entry.icon);
          item.onClick(() => { void entry.action(); });
        });
      }
      menu.showAtPosition({ x: trigger.clientX, y: trigger.clientY });
    },
    attachSearchSuggest(input, source, choose): () => void {
      const suggest = new TagSuggest(owner.app, input, source, choose);
      return () => { suggest.close(); };
    },
    readTheme(doc: Document): ResolvedTheme {
      return readDefaultGraphTheme(doc, container);
    },
    openNote(path: string): void {
      owner.native.openNote(path);
    },
    onOpenCheck(): void {
      owner.native.checkDictionary();
    },
    onOpenInNewTab(mode): void {
      void owner.openView(mode, true);
    },
    notify(message: string): void {
      new Notice(message);
    },
    suggestTags(query: string) {
      return owner.model?.suggest(query) ?? [];
    },
  };
}
