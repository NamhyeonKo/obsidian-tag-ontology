import { Menu, Notice, Platform, setIcon, setTooltip } from 'obsidian';
import {
  DEFAULT_GRAPH_THEME,
  type ContextMenuItem,
  type ContextMenuTrigger,
  type GraphHostAdapter,
  type ResolvedTheme,
  type TooltipPlacement,
  type UiIconName,
} from '@tag-ontology/ui/adapter';
import { cssColorToHex } from 'tag-ontology/view';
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
      const win = doc.defaultView;
      const el = container ?? doc.body;
      if (!win || typeof win.getComputedStyle !== 'function') {
        return { colors: { ...DEFAULT_GRAPH_THEME }, font: 'sans-serif' };
      }
      const style = win.getComputedStyle(el);
      const read = (name: string, fallback: string) => cssColorToHex(style.getPropertyValue(name)) ?? fallback;
      const note = read('--graph-node', DEFAULT_GRAPH_THEME.note);
      return {
        colors: {
          note,
          tag: read('--graph-node-tag', DEFAULT_GRAPH_THEME.tag),
          attachment: read('--graph-node-attachment', note),
          unresolved: read('--graph-node-unresolved', read('--text-faint', DEFAULT_GRAPH_THEME.unresolved!)),
          line: read('--graph-line', DEFAULT_GRAPH_THEME.line),
          text: read('--graph-text', DEFAULT_GRAPH_THEME.text),
          background: read('--background-primary', DEFAULT_GRAPH_THEME.background),
          accent: read('--interactive-accent', DEFAULT_GRAPH_THEME.accent),
        },
        font: style.fontFamily || (() => {
          const raw = style.getPropertyValue('--font-interface').trim();
          return raw && !raw.includes('var(') ? raw : 'sans-serif';
        })(),
      };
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
