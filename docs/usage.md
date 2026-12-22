# Usage & Features Guide

This guide covers Tag Ontology's sidebar, graph views, settings, and dictionary format in detail. For a quick overview and installation instructions, see the [README](../README.md) and [Installation Guide](installation.md).

## Sidebar Tab

Click the **Open tag ontology** ribbon icon or run **Tag Ontology: Open graph** to open the graph and bring the **Tag dictionary** tab forward in the sidebar.

- **Top bar:** Back, forward, and home on the left; **New tag**, **Edit tag**, and **Expand / collapse in graph** on the right.
- **Search tags or aliases:** Type part of a tag name or alias and pick a suggestion. Alias matches show the matched alias under the canonical tag. Choosing a tag expands down to it, zooms in, and centers it.
- **Tag details:** Shows description, aliases, direct and roll-up note counts, clickable `#tag` links (parents, children, related), and tagged notes.

### Editing the Dictionary

- **New tag (`+`):** Pick an unregistered tag found in your notes (ordered by note count) or enter a new name, then choose parents, children, and related tags.
- **Edit tag (pencil):** Edit name, description, aliases, facet, parents, children, and related tags. Renaming a tag never edits note files; case-only changes (`ml` → `ML`) remain linked.
- **Delete:** Previews where children move, which related links change, and which notes keep the tag.
- **Safe saving:** Edits stay in the form until you press **Save**, with conflict detection against external edits. The dictionary is written one entry per line while preserving LF/CRLF line endings.

## Graph Modes & Toolbar

All six modes share one graph tab; right-click any mode button to open a separate tab for side-by-side comparison.

| Mode | Purpose |
| --- | --- |
| **Force** | Full tag hierarchy together with Markdown note links on a batched Canvas 2D renderer |
| **Vertical tree / Horizontal tree** | Top-down or left-to-right hierarchy overview (hides notes; dragged nodes spring back) |
| **Mind map** | Focused branch exploration from a chosen starting tag (uses viewport culling for large trees) |
| **3D (beta)** | WebGL three-dimensional force graph with instanced meshes, depth fog, and camera flight |
| **Ontology explorer (beta)** | Palantir-style card canvas — bring out parents, children, related tags, and notes on demand |

### Toolbar & Gestures

- **Bottom row:** Collapse all, Expand all, Fit, Re-center on selected tag, and (in Mind map / Explorer) Change starting tag / Clear canvas.
- **Left column:** Toggle **Notes**, toggle **Related** links, open **Dictionary check**, and switch graph modes.
- **Desktop interactions:** Click a tag to select and center it; double-click to expand or collapse; right-click a node for quick actions.
- **Mobile interactions (iOS / Android):** One-finger pan, two-finger pinch zoom, tap to select, double-tap to expand/collapse, and long-press a node for the context menu.

## Shared Graph Settings Panel (`⚙`)

2D, tree, and 3D views share one 3-section gear panel and persist the same fields across open tabs:

- **Filters:** Search (`path:`, `file:`, `tag:`, `-` negation, quoted phrases), Attachments, Existing files only, Orphans.
- **Display:** Arrows on note links, Text fade threshold, Node size, Link thickness, Tag size mode & basis, Scale note size by links, Focus mode (6 modes), 3D perspective labels, and Label size.
- **Forces:** Drag tension, Center force, Repel force, Link force, Link distance.
- **Resets:** Compact `↺` icons on **Display** and **Forces** section headers reset that section without collapsing it; the top-right `↺` restores all defaults.

## Commands

| Command | Description |
| --- | --- |
| `Tag Ontology: Open graph` | Open the standalone graph view (or core Graph view when **Integrate with Obsidian core graph** is enabled). Reuses an open tab. |
| `Tag Ontology: Open 3D graph` | Switch the open graph tab to 3D, or open one. Offered while **Enable 3D view (beta)** is on. |
| `Tag Ontology: Open ontology explorer` | Switch the open graph tab to the explorer, or open one. Offered while **Enable ontology explorer (beta)** is on. |
| `Tag Ontology: Reload dictionary` | Reload the dictionary and rescan note metadata. |

## Plugin Settings

Settings are organized into six sections: **General**, **Dictionary**, **Colors**, **Sidebar**, **Focus**, and **Additional views**.

- **General → Language:** Follow Obsidian's language automatically or select one of 11 languages (`en`, `ko`, `ja`, `zh-CN`, `zh-TW`, `es`, `fr`, `de`, `pt-BR`, `ru`, `it`) with live refresh.
- **Dictionary → Dictionary path & Kebab-case names:** Auto-discovers `tow/tag-dictionary.json`, `.tow/tag-dictionary.json`, then `Tag-Dictionary.json`, or uses a custom `.json` path. Optional kebab-case validation matches TOW conventions.
- **Colors → Color mode & Palettes:** Choose Obsidian default, Single color, or **Hierarchy depth** (longest root-to-tag path). Edit level colors, switch built-in presets, or save named snapshots under **My palettes** from settings or the bottom-left depth legend.
- **Sidebar → Tag lists:** Display tags as wrapped chips or one per line.
- **Focus:** Highlight the selected tag and its neighbors, descendants, and/or notes while fading the rest.
- **Additional views:**
  - **Integrate with Obsidian core graph** *(desktop only, off by default)*: Opt in to layer Tag Ontology onto Obsidian's built-in Graph view instead of the standalone 2D view.
  - **Enable vertical tree / horizontal tree / 3D view (beta) / ontology explorer (beta):** Toggle individual mode buttons and commands.

## Dictionary File Format

Tag Ontology writes only to the dictionary JSON file (never to your Markdown notes). For the complete JSON schema, validation rules, and CLI contract, see the single source of truth in [`tag-ontology/docs/cli.md`](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md).

> **Obsidian Sync note:** Obsidian Sync does not sync dot-folders other than `.obsidian`. If you use Obsidian Sync, keep your dictionary at a visible path such as `tow/tag-dictionary.json`.

See [`examples/sample-vault/tow/tag-dictionary.json`](../examples/sample-vault/tow/tag-dictionary.json) for a working example.
