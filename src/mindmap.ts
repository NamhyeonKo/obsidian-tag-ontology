import type { App } from 'obsidian';
import type { Suggestion } from 'tag-ontology';
import { MindMapCanvas, type MindMapRenderData } from '@tag-ontology/ui/mindmap';
import { TagSuggest } from './search.ts';

export interface MindMapNode {
  id: string;
  tag?: string;
  name: string;
  x: number;
  y: number;
  color?: string;
  expandable: boolean;
  expanded: boolean;
}

export interface MindMapStart {
  app: App;
  suggest(query: string): Suggestion[];
  choose(tag?: string): void;
  color(tag: string): string | undefined;
  onMove?(): void;
}

export interface MindMapData {
  root?: string;
  roots?: string[];
  startFrom?: string;
  nodes: MindMapNode[];
  edges: { source: string; target: string; related: boolean }[];
  selected?: string;
  anchor?: string;
  bright?: ReadonlySet<string>;
}

/** Thin Obsidian wrapper around the shared `@tag-ontology/ui/mindmap` canvas, supplying Obsidian's native TagSuggest. */
export class MindMap {
  private readonly inner: MindMapCanvas;
  readonly el: HTMLElement;

  constructor(
    parent: HTMLElement,
    select: (tag: string) => void,
    toggle: (tag: string) => void,
    startActions: MindMapStart,
  ) {
    this.inner = new MindMapCanvas(
      parent,
      {
        select,
        toggle,
        choose: tag => startActions.choose(tag),
        suggest: query => startActions.suggest(query),
        color: tag => startActions.color(tag),
        onMove: () => startActions.onMove?.(),
      },
      {
        attachSearchSuggest: (input, source, choose) => {
          const suggest = new TagSuggest(startActions.app, input, source, choose);
          return () => { suggest.close(); };
        },
      },
    );
    this.el = this.inner.el;
  }

  draw(data: MindMapData): void {
    const mapped: MindMapRenderData = {
      root: data.root,
      roots: data.roots,
      startFrom: data.startFrom,
      nodes: data.nodes,
      edges: data.edges,
      selectedId: data.selected,
      anchor: data.anchor,
      bright: data.bright,
    };
    this.inner.draw(mapped);
  }

  paint(selected?: string, bright?: ReadonlySet<string>): void {
    this.inner.paint(selected, bright);
  }

  fit(): void {
    this.inner.fit();
  }

  requestFit(): void {
    this.inner.requestFit();
  }

  focusOn(id: string): void {
    this.inner.focusOn(id);
  }

  refreshLocale(): void {
    this.inner.refreshLocale();
  }

  destroy(): void {
    this.inner.destroy();
  }
}
