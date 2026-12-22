# 개발 가이드

**Node.js 22.18 이상**이 필요합니다. 테스트는 Node의 내장 타입 스트리핑(type stripping)을 사용해 TypeScript를 직접 실행합니다.

## 명령어

```sh
npm ci
npm run lint                       # ESLint + eslint-plugin-obsidianmd
npm test                           # Unit tests (no vault required)
npm run build                      # Type-check + esbuild bundle -> main.js
npm run deploy -- "/path/to/vault" # Copy main.js, manifest.json, styles.css into a vault
```

- `deploy`는 대상 볼트에 기존 `.obsidian/` 폴더가 있어야 하며 `data.json`은 보존합니다. 배포 후 Obsidian을 다시 로드하세요.
- `npm run test:vault`는 메인테이너가 개인 볼트(`OBSIDIAN_VAULT_PATH`)를 대상으로 실행하는 통합 테스트입니다.

## 미배포 코어 또는 UI 변경 사항 테스트

모든 그래프 렌더러와 뷰 모델은 [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) 모노레포(`tag-ontology` + `@tag-ontology/ui`)에 있습니다. npm 배포 전에 로컬 변경 사항을 미리 테스트하려면:

```sh
# 1. Build the monorepo first
npm --prefix ../tag-ontology run build

# 2. Link locally without modifying package-lock.json
npm link ../tag-ontology/packages/tag-ontology ../tag-ontology/packages/ui --no-save
npm run build

# 3. Restore pinned npm versions before committing
npm ci
```

## 프로젝트 구조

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

## 로컬에서 모바일 테스트

1. 데스크톱 Obsidian에서 개발자 도구(`Cmd + Option + I` / `Ctrl + Shift + I`)를 열고 `app.emulateMobile(true)`를 실행합니다.
2. 개발자 도구의 Device Toolbar(`Cmd + Shift + M`)를 켜서 스마트폰 해상도와 터치 제스처를 테스트합니다.
3. 데스크톱 모드로 돌아가려면 `app.emulateMobile(false)`를 실행한 뒤 다시 로드합니다.

## 기여하기

[CONTRIBUTING.md](../../CONTRIBUTING.md)와 [CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md)를 참고하세요. Pull Request는 `dev` 브랜치를 대상으로 생성하고 [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/) 규칙을 따릅니다.
