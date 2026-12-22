# Troubleshooting Guide

Common issues and solutions for **Tag Ontology for Obsidian** (desktop and mobile). For installation steps see [Installation](installation.md); for exact settings see [Reference](reference.md).

## Dictionary Is Not Syncing Across Devices (Obsidian Sync)

- **Cause:** Obsidian Sync ignores hidden dot-folders other than `.obsidian`, so `.tow/tag-dictionary.json` will not sync between devices.
- **Fix:** Move your dictionary to the visible path `tow/tag-dictionary.json` (the default auto-discovered location) or set a visible custom path under **Settings → Tag Ontology → Dictionary**.

## Core Graph View Does Not Show Tag Ontology Edges

- **Cause:** Starting in v1.0, Tag Ontology opens its own standalone graph view by default instead of modifying Obsidian's built-in Graph view.
- **Fix:**
  - Use **Open tag ontology** (ribbon icon) or **`Tag Ontology: Open graph`** for the standalone 2D, Tree, Mind map, 3D, and Explorer views (desktop and mobile).
  - If you prefer layering onto Obsidian's built-in Graph view on desktop, enable **Settings → Tag Ontology → Additional views → Integrate with Obsidian core graph**, and ensure **Graph settings → Filters → Tags** is toggled **ON**.

## Dictionary Failed to Load (Broken JSON or Validation Error)

- **Cause:** Syntax error or schema violation (such as a cycle in `broader` or invalid JSON) in the dictionary file.
- **Fix:** Open the **Tag dictionary** sidebar to inspect the exact parse/validation message. Tag Ontology keeps the previous valid graph loaded while reporting the error so you can fix the JSON and run **`Tag Ontology: Reload dictionary`**.

## Save Refused Due to External Edit Conflict

- **Cause:** Another device (via sync) or tool (VS Code, CLI, TOW) modified the dictionary file after Obsidian loaded it.
- **Fix:** Tag Ontology keeps your unsaved edits in the form rather than silently overwriting external changes. Reload the dictionary, check the updated entry, and save again.

## 3D View Is Blank or Sluggish on Mobile / Older GPUs

- **Cause:** WebGL context limitations or very large vaults on mobile GPUs.
- **Fix:**
  1. Toggle **Notes** off in the left toolbar or narrow the view with **Filters** / **Focus mode**.
  2. Switch to **Force (2D)**, **Mind map** (uses viewport culling), or **Ontology explorer** for lower GPU usage.

## BRAT or Community Plugin Update Did Not Take Effect

- **Cause:** Obsidian caches loaded plugin code in memory until toggled or reloaded.
- **Fix:** Run **`Reload app without saving`** from the Command Palette, or toggle Tag Ontology off and back on under **Settings → Community plugins**.
