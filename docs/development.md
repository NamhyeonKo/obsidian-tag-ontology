# Development Guide

Requires **Node.js 22.18 or later**. Tests execute TypeScript directly with Node's built-in type stripping.

## Commands

```sh
npm ci
npm run lint                       # ESLint + eslint-plugin-obsidianmd
npm test                           # Unit tests (no vault required)
npm run build                      # Type-check + esbuild bundle -> main.js
npm run deploy -- "/path/to/vault" # Copy main.js, manifest.json, styles.css into a vault
```

- `deploy` requires an existing `.obsidian/` folder in the target vault and preserves `data.json`. Reload Obsidian afterwards.
- `npm run test:vault` is the maintainer's integration test against a private vault (`OBSIDIAN_VAULT_PATH`).

## Testing Unreleased Core or UI Changes

All graph renderers and view models live in the [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) monorepo (`tag-ontology` + `@tag-ontology/ui`). To preview local changes before an npm release:

```sh
# 1. Build the monorepo first
npm --prefix ../tag-ontology run build

# 2. Link locally without modifying package-lock.json
npm link ../tag-ontology/packages/tag-ontology ../tag-ontology/packages/ui --no-save
npm run build

# 3. Restore pinned npm versions before committing
npm ci
```

## Project Structure

```text
src/
├── main.ts            # Plugin entry: commands, settings tab, vault/metadata events
├── graph2d.ts         # Standalone 2D graph ItemView & host coordinator over @tag-ontology/ui
├── mindmap.ts         # Thin Obsidian wrapper over @tag-ontology/ui/mindmap + TagSuggest
├── graph3d.ts         # Thin Obsidian wrapper over @tag-ontology/ui/graph3d + GraphControls
├── explorer.ts        # Thin Obsidian wrapper over @tag-ontology/ui/explorer
├── ui-adapter.ts      # GraphHostAdapter bridging Obsidian icons, menus, theme, and Platform.isMobile
├── controls3d.ts      # Shared 2D/3D GraphControls state patch helpers
├── native.ts          # Shared sidebar dictionary + opt-in Obsidian core Graph view integration
├── graph-modes.ts     # Graph mode switcher bar and open-in-new-tab menu
├── legend.ts          # Depth color legend wrapper + compact overlay observer
├── palettes.ts        # Palette presets, working copy, and saved-palette helpers
├── search.ts          # Obsidian AbstractInputSuggest popover for tag/alias search
└── settings.ts        # Plugin settings schema, defaults, and sanitization
tests/                 # node:test unit tests
examples/sample-vault/ # Sample vault with a 12-tag dictionary and 6 notes
scripts/deploy.mjs     # Local vault deployment helper
```

## Testing Mobile Locally

1. Open DevTools (`Cmd + Option + I` / `Ctrl + Shift + I`) in desktop Obsidian and run `app.emulateMobile(true)`.
2. Toggle the DevTools Device Toolbar (`Cmd + Shift + M`) to test phone resolutions and touch gestures.
3. Return to desktop mode with `app.emulateMobile(false)` and reload.

## Contributing

See [CONTRIBUTING.md](../CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md). Target Pull Requests at the `dev` branch and follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/).
