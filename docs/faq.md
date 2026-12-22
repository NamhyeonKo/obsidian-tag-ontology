# Frequently Asked Questions (FAQ)

## Does Tag Ontology ever edit my Markdown note files?

Never. Creating, renaming, reparenting, or deleting tags in the sidebar updates **only** the dictionary JSON file (`tow/tag-dictionary.json`). Your Markdown notes and frontmatter are never modified.

## What happens to my notes if I rename or delete a tag in the dictionary?

- **Renaming:** Updates dictionary relationships (`broader`, `related`, aliases) without editing notes. Case-only renames (`ml` → `ML`) stay linked automatically.
- **Deleting:** Before confirming, Tag Ontology previews where child tags will move, which related links change, and which notes still carry that tag.

## Why does Tag Ontology default to `tow/tag-dictionary.json` instead of `.tow/`?

Obsidian Sync does not sync dot-folders other than `.obsidian`. Storing the dictionary under visible `tow/tag-dictionary.json` works seamlessly across desktop, iOS, and Android with Obsidian Sync (while `.tow/tag-dictionary.json` and `Tag-Dictionary.json` remain supported as fallbacks).

## Does it work on mobile (iOS and Android)?

Yes. Starting in v1.0, the standalone graph views powered by `@tag-ontology/ui` work out of the box on iOS and Android with one-finger pan, two-finger pinch zoom, tap selection, double-tap expand/collapse, and long-press context menus. Only **Integrate with Obsidian core graph** is desktop-only.

## Does the plugin send telemetry or connect to the internet?

No. Tag Ontology is 100% offline, makes zero network calls, and collects zero telemetry.

## Can I share the same dictionary with VS Code and AI agents (TOW)?

Yes. [Tag Ontology for VS Code](https://github.com/tag-ontology/vscode-tag-ontology), the [`tag-ontology` CLI](https://github.com/tag-ontology/tag-ontology), and [TOW](https://github.com/tag-ontology/tag-ontology-wiki) all read the exact same `tow/tag-dictionary.json` using the shared `tag-ontology` core.
