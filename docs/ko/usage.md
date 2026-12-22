# 사용법 및 기능 가이드

이 가이드는 Tag Ontology의 사이드바, 그래프 뷰, 설정 및 사전 형식을 자세히 다룹니다. 빠른 개요와 설치 방법은 [README](../../README.md)와 [설치 및 업데이트 가이드](installation.md)를 참고하세요.

## 사이드바 탭

리본의 **Open tag ontology** 아이콘을 클릭하거나 `Tag Ontology: Open graph` 명령어를 실행하면 그래프가 열리고 사이드바의 **Tag dictionary** 탭이 앞으로 표시됩니다.

- **상단 바:** 왼쪽에는 뒤로, 앞으로, 홈 버튼이 있고 오른쪽에는 **New tag**, **Edit tag**, **Expand / collapse in graph** 버튼이 있습니다.
- **태그 또는 별칭 검색:** 태그 이름이나 별칭의 일부를 입력하고 추천 항목을 선택하세요. 별칭으로 일치한 경우 정식 태그 아래에 일치한 별칭이 표시됩니다. 태그를 선택하면 해당 태그까지 계층을 펼치고 확대해 화면 중앙에 맞춥니다.
- **태그 상세 정보:** 설명, 별칭, 직접 연결 및 하위 포함(roll-up) 노트 수, 클릭 가능한 `#tag` 링크(상위, 하위, 연관), 태그가 달린 노트 목록을 보여 줍니다.

### 사전 편집

- **New tag (`+`):** 노트에서 발견된 미등록 태그(노트 수 순으로 정렬)를 선택하거나 새 이름을 입력한 뒤 상위(parents), 하위(children), 연관(related) 태그를 지정합니다.
- **Edit tag (연필 아이콘):** 이름, 설명, 별칭, facet, 상위, 하위, 연관 태그를 수정합니다. 태그 이름을 변경해도 노트 파일은 절대 수정되지 않으며, 대소문자만 바꾼 경우(`ml` → `ML`) 연결이 그대로 유지됩니다.
- **Delete:** 삭제 전에 하위 태그가 어디로 이동하는지, 어떤 연관 링크가 바뀌는지, 어떤 노트에 해당 태그가 그대로 남는지 미리 보여 줍니다.
- **안전한 저장:** 편집 내용은 **Save**를 누를 때까지 폼에 유지되며, 외부 변경에 대한 충돌 감지 기능이 동작합니다. 사전은 기존 LF/CRLF 줄바꿈 형식을 유지하면서 항목당 한 줄씩 기록됩니다.

## 그래프 모드 및 툴바

여섯 가지 모드는 모두 하나의 그래프 탭을 공유하며, 모드 버튼을 우클릭하면 나란히 비교할 수 있도록 별도 탭으로 열 수 있습니다.

| 모드 | 용도 |
| --- | --- |
| **Force** | 배치 렌더링 기반 Canvas 2D 렌더러로 전체 태그 계층과 Markdown 노트 링크를 함께 표시 |
| **Vertical tree / Horizontal tree** | 위에서 아래 또는 왼쪽에서 오른쪽 방향의 계층 구조 개요(노트는 숨김, 드래그한 노드는 제자리로 복귀) |
| **Mind map** | 선택한 시작 태그에서 뻗어 나가는 가지 집중 탐색(큰 트리에는 뷰포트 컬링 적용) |
| **3D (beta)** | 인스턴스 메시, 깊이 안개(depth fog), 카메라 이동을 지원하는 WebGL 3차원 포스 그래프 |
| **Ontology explorer (beta)** | Palantir 스타일 카드 캔버스 — 필요할 때 상위·하위·연관 태그와 노트를 꺼내어 탐색 |

### 툴바 및 제스처

- **하단 행:** 모두 접기(Collapse all), 모두 펼치기(Expand all), 화면에 맞추기(Fit), 선택한 태그로 중앙 재정렬, 그리고(Mind map / Explorer에서) 시작 태그 변경 / 캔버스 비우기.
- **왼쪽 열:** **Notes** 토글, **Related** 링크 토글, **Dictionary check** 열기, 그래프 모드 전환.
- **데스크톱 조작:** 태그 클릭으로 선택 및 중앙 이동, 더블 클릭으로 펼치기/접기, 노드 우클릭으로 빠른 작업 메뉴 열기.
- **모바일 조작 (iOS / Android):** 한 손가락 패닝, 두 손가락 핀치 줌, 탭으로 선택, 더블 탭으로 펼치기/접기, 노드 길게 누르기로 컨텍스트 메뉴 열기.

## 공용 그래프 설정 패널 (`⚙`)

2D, 트리, 3D 뷰는 3개 섹션으로 구성된 하나의 톱니바퀴 패널을 공유하며, 열린 탭들 사이에서 동일한 설정 값을 유지합니다:

- **Filters:** 검색(`path:`, `file:`, `tag:`, `-` 제외, 따옴표 구문), Attachments, Existing files only, Orphans.
- **Display:** Arrows on note links, Text fade threshold, Node size, Link thickness, Tag size mode & basis, Scale note size by links, Focus mode(6개 모드), 3D perspective labels, Label size.
- **Forces:** Drag tension, Center force, Repel force, Link force, Link distance.
- **초기화:** **Display**와 **Forces** 섹션 헤더의 작은 `↺` 아이콘은 섹션을 접지 않고 해당 섹션만 초기화하며, 오른쪽 상단의 `↺` 아이콘은 모든 기본값을 복원합니다.

## 명령어

| 명령어 | 설명 |
| --- | --- |
| `Tag Ontology: Open graph` | 독립 그래프 뷰를 엽니다(**Integrate with Obsidian core graph**가 켜져 있으면 기본 Graph 뷰를 엽니다). 이미 열린 탭이 있으면 재사용합니다. |
| `Tag Ontology: Open 3D graph` | 열린 그래프 탭을 3D로 전환하거나 새 3D 탭을 엽니다. **Enable 3D view (beta)**가 켜져 있을 때 제공됩니다. |
| `Tag Ontology: Open ontology explorer` | 열린 그래프 탭을 탐색기로 전환하거나 새 탭을 엽니다. **Enable ontology explorer (beta)**가 켜져 있을 때 제공됩니다. |
| `Tag Ontology: Reload dictionary` | 사전 파일을 다시 불러오고 노트 메타데이터를 다시 스캔합니다. |

## 플러그인 설정

설정은 **General**, **Dictionary**, **Colors**, **Sidebar**, **Focus**, **Additional views**의 6개 섹션으로 구성되어 있습니다.

- **General → Language:** Obsidian 언어를 자동으로 따르거나 11개 언어(`en`, `ko`, `ja`, `zh-CN`, `zh-TW`, `es`, `fr`, `de`, `pt-BR`, `ru`, `it`) 중 하나를 선택해 즉시 반영합니다.
- **Dictionary → Dictionary path & Kebab-case names:** `tow/tag-dictionary.json`, `.tow/tag-dictionary.json`, `Tag-Dictionary.json` 순서로 자동 탐색하거나 사용자 지정 `.json` 경로를 사용합니다. 선택적 kebab-case 검증은 TOW 규칙과 일치합니다.
- **Colors → Color mode & Palettes:** Obsidian 기본값, 단일 색상(Single color), 또는 **Hierarchy depth**(루트에서 태그까지의 최장 경로 기준) 중 하나를 선택합니다. 설정 화면이나 왼쪽 하단 깊이 범례에서 단계별 색상을 편집하고, 내장 프리셋을 전환하거나, 이름을 지정한 스냅샷을 **My palettes**에 저장할 수 있습니다.
- **Sidebar → Tag lists:** 태그 목록을 줄바꿈 칩(wrapped chips) 형태로 표시하거나 한 줄에 하나씩 표시합니다.
- **Focus:** 선택한 태그와 그 이웃, 하위 태그, 노트를 강조하고 나머지는 흐리게 표시합니다.
- **Additional views:**
  - **Integrate with Obsidian core graph** *(데스크톱 전용, 기본값 꺼짐)*: 독립 2D 뷰 대신 Obsidian 기본 Graph 뷰 위에 Tag Ontology를 덧씌워 표시합니다.
  - **Enable vertical tree / horizontal tree / 3D view (beta) / ontology explorer (beta):** 각 모드 버튼과 명령어의 활성화 여부를 개별적으로 전환합니다.

## 사전 파일 형식

Tag Ontology는 사전 JSON 파일에만 쓰기 작업을 수행하며 Markdown 노트는 절대 수정하지 않습니다. 전체 JSON 스키마, 검증 규칙, CLI 규격은 단일 기준 문서인 [`tag-ontology/docs/cli.md`](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md)를 참고하세요.

> **Obsidian Sync 참고:** Obsidian Sync는 `.obsidian` 이외의 점(.)으로 시작하는 숨김 폴더를 동기화하지 않습니다. Obsidian Sync를 사용한다면 `tow/tag-dictionary.json`처럼 보이는 경로에 사전을 보관하세요.

실제 동작하는 예제는 [`examples/sample-vault/tow/tag-dictionary.json`](../../examples/sample-vault/tow/tag-dictionary.json)에서 확인할 수 있습니다.
