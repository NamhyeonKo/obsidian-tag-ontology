# 아키텍처

**Tag Ontology for Obsidian**은 공유 [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) 코어와 [`@tag-ontology/ui`](https://github.com/tag-ontology/tag-ontology) 브라우저 그래프 엔진 위에 올려진 얇은 Obsidian 호스트입니다. 플러그인 코드는 Obsidian 커뮤니티 리뷰 규칙(`eslint-plugin-obsidianmd`)을 준수하도록 유지합니다.

## 컴포넌트 및 데이터 흐름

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

## 핵심 아키텍처 특성

1. **공유 엔진 동등성:** 그래프 레이아웃, 물리 시뮬레이션, 포커스 모드, 깊이 색상 팔레트, 11개 언어 번역이 고정된 버전의 `tag-ontology` 및 `@tag-ontology/ui` 패키지에서 제공되므로 Obsidian과 VS Code가 동일하게 동작합니다.
2. **데스크톱·모바일 독립 그래프:** `@tag-ontology/ui`는 현재 활성화된 Obsidian 테마(다크/라이트)의 CSS 변수를 사용해 전용 Obsidian `ItemView` 내부에 렌더링되므로, 모바일에서도 비공개 기본 그래프 내부 구현에 의존하지 않습니다.
3. **수명 주기 안전한 비동기 로딩:** 사전 읽기, 그래프 연결, 숨겨진 탭 다시 그리기는 플러그인 언로드 상황에 대비해 보호되어 있으며, 탭이 숨겨져 있는 동안에는 렌더링을 지연합니다(`ResizeObserver` + 가시성 가드).
4. **플러그인 전용 저장소:** `main.js`에 번들되는 모든 파일은 `eslint-plugin-obsidianmd`, 단위 테스트, 번들 검사를 거치는 런타임 플러그인 코드만 포함합니다.

로컬 빌드, 볼트 배포 스크립트, 모바일 에뮬레이션 방법은 [개발 가이드](development.md)를 참고하세요.
