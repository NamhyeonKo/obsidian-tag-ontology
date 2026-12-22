<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

**English** | [한국어](docs/readme/README.ko.md) | [简体中文](docs/readme/README.zh-CN.md) | [繁體中文](docs/readme/README.zh-TW.md) | [日本語](docs/readme/README.ja.md) | [Español](docs/readme/README.es.md) | [Français](docs/readme/README.fr.md) | [Deutsch](docs/readme/README.de.md) | [Português (Brasil)](docs/readme/README.pt-BR.md) | [Русский](docs/readme/README.ru.md) | [Italiano](docs/readme/README.it.md)

**Link your tags the way you link notes — on desktop and mobile.**

## Why Tag Ontology?

**One index for people and AI to find the right book, not a snippet.** Instead of chunking or rewriting notes, Tag Ontology indexes only the **map**—concept tags, aliases, descriptions, and their `broader` / `related` hierarchy—in a plain JSON dictionary (`tow/tag-dictionary.json`) while leaving your Markdown files untouched. Like a textbook's index, **you** use this map to organize and visually explore your vault, and **AI agents** can navigate the exact same dictionary deterministically. Read the full [Philosophy](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md).

## Role in the Ecosystem

This plugin is the **Obsidian client** for the Tag Ontology ecosystem—giving you visual dictionary editing and six interactive graph views right inside your vault on both **desktop and mobile (iOS / Android)**.

| Repository | Role |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | Shared core library, CLI, and `@tag-ontology/ui` browser graph engine |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *(this repo)* | **Obsidian plugin (desktop & mobile) for vault tag management and interactive graphs** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | VS Code / Open VSX extension for project docs and connected Obsidian vaults |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | TOW agent skills for Claude Code, Codex, and Google Antigravity |

![Tag Ontology demo](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## Core Features

- **Standalone 2D, Tree, Mind Map, 3D & Explorer Views:** Six interactive modes in one tab powered by [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui)—collapse/expand tag branches, roll up descendant note counts, focus on the active tag, and right-click any mode to open a comparison tab.
- **Desktop & Mobile (iOS / Android):** Runs independently of Obsidian's core Graph view out of the box with touch panning, pinch zoom, long-press context menus, and a responsive overlay. Optionally enable **Integrate with Obsidian core graph** on desktop if you prefer working inside the built-in Graph view.
- **Visual Dictionary Sidebar & Check:** Add, edit, rename, or delete tags (with parents, children, related tags, aliases, and facets) without editing any note file. Run **Dictionary check** to spot unregistered, unused, non-canonical, or redundant tags.
- **Shared Graph Settings & Depth Colors:** One 3-section gear panel (**Filters**, **Display**, **Forces** with `↺` section-header resets) shared across 2D, trees, and 3D, plus customizable hierarchy-depth color palettes and saved presets.
- **11 Languages & Private by Design:** Live-localized UI across 11 languages; zero network calls, zero telemetry, and your Markdown notes are never modified.

## Quick Start

1. Open **Settings → Community plugins → Browse**, search for **Tag Ontology**, install, and enable it (or install from the [directory page](https://community.obsidian.md/plugins/tag-ontology)).
2. Click the **Open tag ontology** ribbon icon (or run **Tag Ontology: Open graph**) to open the standalone graph and sidebar dictionary.
3. Click **`+`** in the sidebar to register your first tags—or open [`examples/sample-vault`](examples/sample-vault) to try a ready-made 12-tag ontology.

## Documentation

| Guide | Contents |
| --- | --- |
| [Installation & Updating](docs/installation.md) | Community plugins, BRAT beta releases, manual install, and verification |
| [Usage & Features Guide](docs/usage.md) | Sidebar editing, all 6 graph modes, mobile gestures, and interactive walkthroughs |
| [Reference](docs/reference.md) | Commands, plugin settings, shared graph controls, and dictionary discovery rules |
| [Troubleshooting](docs/troubleshooting.md) | Obsidian Sync paths, core graph mode, conflicts, and mobile/WebGL fixes |
| [FAQ](docs/faq.md) | Note preservation, mobile support, offline privacy, and ecosystem sharing |
| [Architecture](docs/architecture.md) | Vault metadata flow, `@tag-ontology/ui` host adapter, and lifecycle guards |
| [Development Guide](docs/development.md) | Building, testing, local vault deploy, and mobile emulation |
| [Philosophy](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | “One index for people and AI to find the right book, not a snippet”: the core philosophy |
| [CLI & Dictionary Contract](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | Complete JSON schema, validation rules, and `tag-ontology` CLI reference |

## Support & License

- **Issues & Ideas:** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [Contributing](CONTRIBUTING.md)
- **Support:** Tag Ontology is free and open source. If it saves you time, you can [buy me a coffee](https://buymeacoffee.com/namhyunko).
- **License:** [Apache License 2.0](LICENSE) — Copyright (c) 2026 NamhyeonKo.
