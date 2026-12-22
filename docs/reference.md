# Reference: Commands, Settings & Dictionary Rules

Complete command, setting, graph control, and dictionary path reference for **Tag Ontology for Obsidian**. For interactive workflows and gestures see [Usage](usage.md); for local builds and mobile testing see [Development](development.md).

## Commands

Open the Command Palette (`Ctrl+P` / `Cmd+P`):

| Command | Availability | Description |
| --- | --- | --- |
| `Tag Ontology: Open graph` | Always | Open the standalone graph view (or Obsidian core Graph view when **Integrate with Obsidian core graph** is enabled). Reuses an open tab. |
| `Tag Ontology: Open 3D graph` | When **Enable 3D view (beta)** is on | Switch the open graph tab to 3D, or open a new 3D graph tab. |
| `Tag Ontology: Open ontology explorer` | When **Enable ontology explorer (beta)** is on | Switch the open graph tab to Ontology Explorer, or open a new tab. |
| `Tag Ontology: Reload dictionary` | Always | Reload the dictionary JSON file and rescan vault note metadata. |

## Plugin Settings

Settings are organized under six sections in **Settings → Tag Ontology**:

| Section | Setting | Purpose |
| --- | --- | --- |
| **General** | Language | Follow Obsidian automatically or pick one of 11 languages (`en`, `ko`, `ja`, `zh-CN`, `zh-TW`, `es`, `fr`, `de`, `pt-BR`, `ru`, `it`) with live refresh. |
| **Dictionary** | Dictionary path | Auto-discovers `tow/tag-dictionary.json`, `.tow/tag-dictionary.json`, then `Tag-Dictionary.json`, or uses a custom `.json` path. |
| **Dictionary** | Kebab-case names | Enforce lowercase letters and digits joined by hyphens when creating or renaming tags (matches TOW conventions). |
| **Colors** | Color mode & Palettes | Choose Obsidian default, Single color, or **Hierarchy depth** (longest root-to-tag path). Supports built-in presets, per-level `#rrggbb` editing, and saved **My palettes**. |
| **Sidebar** | Tag lists | Render tag lists as wrapped chips or one tag per line. |
| **Focus** | Focus mode | Highlight the selected tag and its neighbors, direct notes, or full descendant branch while fading unrelated nodes (6 scopes). |
| **Additional views** | Integrate with Obsidian core graph | Desktop only (off by default). Layer Tag Ontology onto Obsidian's built-in Graph view instead of the standalone 2D view. |
| **Additional views** | Enable vertical tree / horizontal tree / 3D view (beta) / ontology explorer (beta) | Toggle individual mode buttons and commands. |

## Shared Graph Settings Panel (`⚙`)

2D, tree, and 3D views share one 3-section gear panel whose state persists across open tabs:

- **Filters:** Search query (`path:`, `file:`, `tag:`, `-` negation, quoted phrases), Attachments, Existing files only, Orphans.
- **Display:** Arrows on note links, Text fade threshold, Node size, Link thickness, Tag size mode (`visible`, `cumulative`, `expanded`) & basis (`tag`, `link`, `tag+link`), Scale note size by links, Focus mode, 3D perspective labels, and Label size.
- **Forces:** Drag tension, Center force, Repel force, Link force, Link distance.
- **Resets:** Section-level `↺` icons on **Display** and **Forces** reset only that section; the top-right `↺` restores all defaults.

## Dictionary Discovery & Sync Rules

Tag Ontology writes only to the dictionary JSON file and never edits Markdown notes.

1. `tow/tag-dictionary.json` *(recommended for Obsidian Sync—dot-folders other than `.obsidian` are not synced by Obsidian Sync)*
2. `.tow/tag-dictionary.json`
3. `Tag-Dictionary.json` *(legacy compatibility)*

For the complete JSON schema, validation rules, and CLI contract, see [`tag-ontology/docs/cli.md`](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md). A working 12-tag sample lives in [`examples/sample-vault/tow/tag-dictionary.json`](../examples/sample-vault/tow/tag-dictionary.json).
