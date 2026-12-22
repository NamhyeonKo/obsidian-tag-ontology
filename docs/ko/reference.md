# 레퍼런스: 명령어, 설정 및 사전 규칙

**Tag Ontology for Obsidian**의 전체 명령어, 설정, 그래프 제어 옵션 및 사전 경로 레퍼런스입니다. 인터랙티브 사용 흐름과 제스처는 [사용법 및 기능 가이드](usage.md)를, 로컬 빌드 및 모바일 테스트는 [개발 가이드](development.md)를 참고하세요.

## 명령어

명령어 팔레트(`Ctrl+P` / `Cmd+P`)를 열어 다음 명령어를 실행할 수 있습니다:

| 명령어 | 사용 가능 조건 | 설명 |
| --- | --- | --- |
| `Tag Ontology: Open graph` | 항상 | 독립 그래프 뷰를 엽니다(**Integrate with Obsidian core graph**가 켜져 있으면 Obsidian 기본 Graph 뷰를 엽니다). 이미 열린 탭이 있으면 재사용합니다. |
| `Tag Ontology: Open 3D graph` | **Enable 3D view (beta)** 활성화 시 | 열린 그래프 탭을 3D로 전환하거나 새 3D 그래프 탭을 엽니다. |
| `Tag Ontology: Open ontology explorer` | **Enable ontology explorer (beta)** 활성화 시 | 열린 그래프 탭을 Ontology Explorer로 전환하거나 새 탭을 엽니다. |
| `Tag Ontology: Reload dictionary` | 항상 | 사전 JSON 파일을 다시 불러오고 볼트의 노트 메타데이터를 다시 스캔합니다. |

## 플러그인 설정

설정은 **Settings → Tag Ontology** 아래 여섯 개 섹션으로 구성됩니다:

| 섹션 | 설정 | 용도 |
| --- | --- | --- |
| **General** | Language | Obsidian 언어를 자동으로 따르거나 11개 언어(`en`, `ko`, `ja`, `zh-CN`, `zh-TW`, `es`, `fr`, `de`, `pt-BR`, `ru`, `it`) 중 하나를 선택해 즉시 반영합니다. |
| **Dictionary** | Dictionary path | `tow/tag-dictionary.json`, `.tow/tag-dictionary.json`, `Tag-Dictionary.json` 순서로 자동 탐색하거나 사용자 지정 `.json` 경로를 사용합니다. |
| **Dictionary** | Kebab-case names | 태그를 생성하거나 이름을 바꿀 때 소문자와 숫자를 하이픈으로 연결한 형식을 강제합니다(TOW 규칙과 일치). |
| **Colors** | Color mode & Palettes | Obsidian 기본값, 단일 색상(Single color), 또는 **Hierarchy depth**(루트에서 태그까지의 최장 경로 기준) 중 하나를 선택합니다. 내장 프리셋, 단계별 `#rrggbb` 색상 편집, 사용자 저장 **My palettes**를 지원합니다. |
| **Sidebar** | Tag lists | 태그 목록을 줄바꿈 칩 형태 또는 한 줄당 하나의 태그로 표시합니다. |
| **Focus** | Focus mode | 선택한 태그와 이웃, 직접 연결된 노트 또는 전체 하위 가지를 강조하고 관련 없는 노드는 흐리게 표시합니다(6개 범위). |
| **Additional views** | Integrate with Obsidian core graph | 데스크톱 전용(기본값 꺼짐). 독립 2D 뷰 대신 Obsidian 기본 Graph 뷰 위에 Tag Ontology를 덧씌웁니다. |
| **Additional views** | Enable vertical tree / horizontal tree / 3D view (beta) / ontology explorer (beta) | 개별 모드 버튼과 명령어의 활성화 여부를 전환합니다. |

## 공용 그래프 설정 패널 (`⚙`)

2D, 트리, 3D 뷰는 3개 섹션으로 이루어진 하나의 톱니바퀴 패널을 공유하며, 열린 탭들 사이에서 상태가 유지됩니다:

- **Filters:** 검색 쿼리(`path:`, `file:`, `tag:`, `-` 제외, 따옴표 구문), Attachments, Existing files only, Orphans.
- **Display:** Arrows on note links, Text fade threshold, Node size, Link thickness, Tag size mode(`visible`, `cumulative`, `expanded`) & basis(`tag`, `link`, `tag+link`), Scale note size by links, Focus mode, 3D perspective labels, Label size.
- **Forces:** Drag tension, Center force, Repel force, Link force, Link distance.
- **초기화:** **Display**와 **Forces**의 섹션 단위 `↺` 아이콘은 해당 섹션만 초기화하고, 오른쪽 상단의 `↺` 아이콘은 모든 기본값을 복원합니다.

## 사전 탐색 및 동기화 규칙

Tag Ontology는 사전 JSON 파일에만 기록하며 Markdown 노트는 절대 편집하지 않습니다.

1. `tow/tag-dictionary.json` *(Obsidian Sync 사용 시 권장 — Obsidian Sync는 `.obsidian` 외의 점(.) 폴더를 동기화하지 않습니다)*
2. `.tow/tag-dictionary.json`
3. `Tag-Dictionary.json` *(레거시 호환용)*

전체 JSON 스키마, 검증 규칙 및 CLI 규격은 [`tag-ontology/docs/cli.md`](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md)를 참고하세요. 12개 태그로 구성된 동작 예제는 [`examples/sample-vault/tow/tag-dictionary.json`](../../examples/sample-vault/tow/tag-dictionary.json)에 있습니다.
