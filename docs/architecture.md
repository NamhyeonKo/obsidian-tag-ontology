# Architecture

**Tag Ontology for Obsidian** is a thin Obsidian host around the shared [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) core and [`@tag-ontology/ui`](https://github.com/tag-ontology/tag-ontology) browser graph engine, keeping plugin code compliant with Obsidian's community review rules (`eslint-plugin-obsidianmd`).

## Component & Data Flow

```text
Obsidian Vault (Markdown notes + tow/tag-dictionary.json)
  │  MetadataCache (tags, frontmatter, resolved links) + Vault file I/O
  ▼
Plugin Lifecycle & State (src/main.ts · src/settings.ts · src/dictionary-io.ts)
  │  • dictionary discovery & hash-checked conflict-safe writes
  │  • coalesced file-change watching (note edits skip unnecessary dictionary reads)
  │  • 11-language live locale refresh
  ▼
Shared Core & View Models (pinned `tag-ontology` + `tag-ontology/view`)
  │  • Ontology model, validation, descendant roll-up, check sections
  │  • 2D / Tree / Mind map / 3D / Explorer view-model builders
  │  • depth color palettes, node sizing, 6 focus modes, search filters
  ▼
UI Surfaces
  ├── Standalone Graph Tab  ──► @tag-ontology/ui (`graph2d`, `mindmap`, `graph3d`, `explorer`, `controls`)
  │                             via Obsidian `GraphHostAdapter` (desktop & mobile)
  ├── Tag Dictionary Sidebar ─► Visual search, tag inspector, CRUD form, Dictionary check
  └── Core Graph Integration ─► Optional desktop-only overlay on Obsidian's built-in Graph view
```

## Key Architectural Properties

1. **Shared Engine Parity:** Graph layouts, physics, focus modes, depth palettes, and 11-language translations come from pinned `tag-ontology` and `@tag-ontology/ui` packages so Obsidian and VS Code behave identically.
2. **Standalone Desktop & Mobile Graphs:** `@tag-ontology/ui` renders inside a dedicated Obsidian `ItemView` using CSS variables from the active Obsidian theme (dark and light), requiring no private core-graph internals on mobile.
3. **Lifecycle-Safe Async Loading:** Dictionary reads, graph attachment, and hidden-tab redraws are guarded against plugin unload and deferred while tabs are hidden (`ResizeObserver` + visibility guards).
4. **Plugin-Only Repository:** Every file bundled into `main.js` is runtime plugin code verified by `eslint-plugin-obsidianmd`, unit tests, and bundle checks.

For local builds, vault deploy scripts, and mobile emulation, see [Development](development.md).
