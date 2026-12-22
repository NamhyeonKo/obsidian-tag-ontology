# 문제 해결 가이드

**Tag Ontology for Obsidian**(데스크톱 및 모바일)에서 자주 발생하는 문제와 해결 방법을 정리했습니다. 설치 절차는 [설치 및 업데이트 가이드](installation.md)를, 정확한 설정 항목은 [레퍼런스](reference.md)를 참고하세요.

## 기기 간에 사전이 동기화되지 않음 (Obsidian Sync)

- **원인:** Obsidian Sync는 `.obsidian` 이외의 숨김 점(.) 폴더를 무시하므로 `.tow/tag-dictionary.json`은 기기 간에 동기화되지 않습니다.
- **해결:** 사전을 보이는 경로인 `tow/tag-dictionary.json`(기본 자동 탐색 위치)으로 옮기거나 **Settings → Tag Ontology → Dictionary**에서 보이는 사용자 지정 경로를 설정하세요.

## 기본 Graph 뷰에 Tag Ontology 간선이 표시되지 않음

- **원인:** v1.0부터 Tag Ontology는 Obsidian의 기본 Graph 뷰를 수정하는 대신 기본적으로 자체 독립 그래프 뷰를 엽니다.
- **해결:**
  - 독립 2D, 트리, 마인드맵, 3D 및 탐색기 뷰(데스크톱 및 모바일)를 사용하려면 **Open tag ontology**(리본 아이콘) 또는 **`Tag Ontology: Open graph`** 명령어를 사용하세요.
  - 데스크톱에서 Obsidian 기본 Graph 뷰 위에 덧씌워 쓰고 싶다면 **Settings → Tag Ontology → Additional views → Integrate with Obsidian core graph**를 활성화하고, **Graph settings → Filters → Tags**가 **ON**으로 켜져 있는지 확인하세요.

## 사전 로드 실패 (손상된 JSON 또는 검증 오류)

- **원인:** 사전 파일에 구문 오류가 있거나 스키마 규칙 위반(`broader`의 순환 참조, 잘못된 JSON 등)이 발생했습니다.
- **해결:** **Tag dictionary** 사이드바를 열어 정확한 파싱/검증 오류 메시지를 확인하세요. Tag Ontology는 오류를 알리는 동안 직전의 유효한 그래프를 유지하므로, JSON을 수정한 뒤 **`Tag Ontology: Reload dictionary`**를 실행하면 됩니다.

## 외부 편집 충돌로 저장이 거부됨

- **원인:** Obsidian이 사전 파일을 불러온 뒤 다른 기기(동기화)나 외부 도구(VS Code, CLI, TOW)가 해당 파일을 수정했습니다.
- **해결:** Tag Ontology는 외부 변경을 조용히 덮어쓰지 않고 저장되지 않은 편집 내용을 폼에 그대로 유지합니다. 사전을 다시 불러와 업데이트된 항목을 확인한 뒤 다시 저장하세요.

## 모바일 / 구형 GPU에서 3D 뷰가 비어 있거나 느림

- **원인:** 모바일 GPU에서의 WebGL 컨텍스트 제약 또는 매우 큰 볼트 규모 때문입니다.
- **해결:**
  1. 왼쪽 툴바에서 **Notes**를 끄거나 **Filters** / **Focus mode**로 표시 범위를 좁혀 보세요.
  2. GPU 부담이 적은 **Force (2D)**, **Mind map**(뷰포트 컬링 적용) 또는 **Ontology explorer**로 전환하세요.

## BRAT 또는 커뮤니티 플러그인 업데이트가 반영되지 않음

- **원인:** 플러그인을 껐다 켜거나 앱을 다시 로드하기 전까지 Obsidian이 이전에 불러온 플러그인 코드를 메모리에 캐시합니다.
- **해결:** 명령어 팔레트에서 **`Reload app without saving`**을 실행하거나 **Settings → Community plugins**에서 Tag Ontology를 껐다가 다시 켜세요.
