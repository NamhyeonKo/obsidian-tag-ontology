# 설치 및 업데이트 가이드

이 가이드는 Obsidian 커뮤니티 플러그인 디렉터리, 베타 테스트용 BRAT, 수동 릴리스 설치, 로컬 개발 빌드, 독립 실행형 CLI 도구를 포함해 **Tag Ontology**를 설치하고 업데이트하는 모든 방법을 설명합니다.

---

## 사전 요구 사항

- **Obsidian**: 데스크톱 버전 1.14.0 이상.
- **Core Graph View**: 활성화되어 있어야 합니다(**Settings → Core plugins → Graph view**).
- **Graph Filter**: 그래프 설정(톱니바퀴 아이콘)에서 태그 노드가 표시되도록 **Filters → Tags**가 **ON**으로 켜져 있는지 확인하세요.

---

## 설치 방법 요약

| 방법 | 추천 대상 | 자동 업데이트 |
| --- | --- | --- |
| [커뮤니티 플러그인](#1-커뮤니티-플러그인-권장) | 일반 사용자 | 지원 (Obsidian 알림) |
| [BRAT (베타 릴리스)](#2-obsidian42---brat-베타-릴리스) | 얼리 테스터 및 프리릴리스 사용자 | 지원 (BRAT 명령어) |
| [수동 설치](#3-수동-설치) | 오프라인 / 방화벽 환경 | 수동 덮어쓰기 |
| [로컬 개발 빌드](#4-로컬-개발-빌드) | 개발자 / 커스텀 포크 | `npm run deploy` 사용 |
| [독립 실행형 CLI](#5-독립-실행형-cli-및-라이브러리-tag-ontology) | 헤드리스 CI / 자동화 / 스크립트 | `npm` / `npx` 사용 |

---

## 1. 커뮤니티 플러그인 (권장)

### 설치
1. Obsidian에서 **Settings → Community plugins**를 엽니다.
2. 안내가 표시되면 **Restricted mode**를 끕니다.
3. **Browse**를 클릭하고 **Tag Ontology**를 검색합니다.
4. **Install**을 클릭한 뒤 **Enable**을 클릭합니다.
5. 또는 디렉터리 페이지에서 바로 열 수 있습니다: [Tag Ontology on Obsidian Community Plugins](https://community.obsidian.md/plugins/tag-ontology).

### 업데이트
1. **Settings → Community plugins**를 엽니다.
2. **Check for updates**를 클릭합니다.
3. 업데이트가 있으면 **Update all**을 클릭하거나 **Tag Ontology** 옆의 **Update**를 클릭합니다.
4. 안내가 표시되면 Obsidian을 다시 로드하거나 앱을 재시작합니다.

---

## 2. Obsidian42 - BRAT (베타 릴리스)

[BRAT](https://github.com/TfTHacker/obsidian42-brat)를 사용하면 GitHub에서 프리릴리스 업데이트를 직접 받을 수 있습니다.

### 설치
1. **Obsidian42 - BRAT** 커뮤니티 플러그인을 설치하고 활성화합니다.
2. 명령어 팔레트(`Ctrl+P` 또는 `Cmd+P`)를 엽니다.
3. 다음 명령어를 실행합니다:
   ```text
   BRAT: Add a beta plugin for testing
   ```
4. GitHub 저장소 경로를 입력합니다:
   ```text
   tag-ontology/obsidian-tag-ontology
   ```
5. **Add Plugin**을 클릭합니다. BRAT가 파일을 다운로드하고 플러그인을 자동으로 활성화합니다.

### 업데이트
베타 플러그인의 업데이트를 확인하고 설치하려면:
1. 명령어 팔레트(`Ctrl+P` 또는 `Cmd+P`)를 엽니다.
2. 다음 중 하나의 명령어를 실행합니다:
   - `BRAT: Check for updates to all beta plugins`
   - 또는 `BRAT: Check for plugin updates`
3. 새 업데이트가 다운로드되면 BRAT가 알림을 표시하고 플러그인을 자동으로 다시 로드합니다.

---

## 3. 수동 설치

컴퓨터에서 GitHub에 직접 접속할 수 없거나 특정 버전을 고정해 사용하고 싶을 때 이 방법을 사용하세요.

### 설치
1. [GitHub Releases](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest) 페이지로 이동합니다.
2. 최신 릴리스 에셋에서 다음 세 파일을 다운로드합니다:
   - `main.js`
   - `manifest.json`
   - `styles.css`
3. Obsidian 볼트 폴더로 이동해 아래 플러그인 디렉터리를 찾거나 새로 만듭니다:
   ```text
   <Your-Vault-Path>/.obsidian/plugins/tag-ontology/
   ```
   *(참고: `.obsidian`은 macOS와 Linux에서 숨김 디렉터리입니다. 숨김 폴더를 보려면 macOS에서는 `Cmd+Shift+.`, Linux에서는 `Ctrl+H`를 누르세요.)*
4. `main.js`, `manifest.json`, `styles.css` 파일을 해당 디렉터리에 복사합니다.
5. Obsidian에서 **Settings → Community plugins**로 이동해 **Reload plugins** 버튼을 클릭하고 **Tag Ontology**를 켭니다.

### 업데이트
1. [Releases](https://github.com/tag-ontology/obsidian-tag-ontology/releases)에서 새 릴리스 파일(`main.js`, `manifest.json`, `styles.css`)을 다운로드합니다.
2. `<Your-Vault-Path>/.obsidian/plugins/tag-ontology/` 안의 기존 파일에 덮어씁니다.
3. Obsidian에서 명령어 팔레트를 열고 다음 명령어를 실행합니다:
   ```text
   Reload app without saving
   ```
   *(또는 **Settings → Community plugins**에서 **Tag Ontology**를 껐다가 다시 켭니다.)*

---

## 4. 로컬 개발 빌드

소스 코드에서 플러그인을 직접 빌드해 테스트 볼트에 배포하려면 아래 명령을 실행하세요:

```sh
# 1. Clone repository
git clone https://github.com/tag-ontology/obsidian-tag-ontology.git
cd obsidian-tag-ontology

# 2. Install dependencies (Node.js 22.18+ required)
npm ci

# 3. Build plugin and library
npm run build

# 4. Deploy build assets directly to your vault
npm run deploy -- "/path/to/your/vault"
```

`deploy` 스크립트는 기존 `data.json` 설정 파일을 그대로 보존하면서 `main.js`, `manifest.json`, `styles.css`를 대상 볼트의 `.obsidian/plugins/tag-ontology/` 폴더에 자동으로 복사합니다.

---

## 5. 독립 실행형 CLI 및 라이브러리 (`tag-ontology`)

핵심 온톨로지 검증기 및 스캐너는 Obsidian을 실행하지 않고도 헤드리스 환경에서 사용할 수 있도록 독립 실행형 npm 패키지로도 제공됩니다.

### `npx`로 설치 없이 실행
수동 업데이트 없이 항상 최신 버전으로 실행합니다:
```sh
npx tag-ontology@latest check --root /path/to/vault --json
```

### `npm`으로 전역 설치
```sh
npm install -g tag-ontology@latest
```

### 전역 CLI 업데이트
```sh
npm update -g tag-ontology
# or force reinstall latest:
npm install -g tag-ontology@latest
```

### 설치된 CLI 버전 확인
```sh
tag-ontology --version
```

---

## 설치 후 확인

1. **온톨로지 뷰 열기**:
   - 왼쪽 사이드바의 리본 아이콘(책 아이콘)을 클릭하거나,
   - `Cmd/Ctrl+P`를 눌러 `Tag Ontology: Open graph`를 실행합니다.
2. **그래프 설정에서 태그 표시 활성화**:
   - 그래프 뷰에서 **Gear**(톱니바퀴) 아이콘을 클릭해 그래프 설정을 엽니다.
   - **Filters** 아래에서 **Tags**가 **ON**으로 켜져 있는지 확인합니다.
3. **태그 사전 탭 확인**:
   - 왼쪽 사이드바에 **Tag dictionary** 패널이 나타나며 루트 태그, 노트 수, 검색, 검증 도구를 확인할 수 있습니다.

---

## 문제 해결

- **그래프 뷰에 태그 계층이 표시되지 않음**:
  - Obsidian 그래프 설정에서 **Filters → Tags**가 활성화되어 있는지 확인하세요.
  - 경로를 따로 지정하지 않으면 플러그인은 `tow/tag-dictionary.json`, `.tow/tag-dictionary.json`, `Tag-Dictionary.json` 순서로 탐색합니다. 새로 설치하면 `tow/` 아래에 사전을 생성하며, 기존의 `Tag-Dictionary.json` 파일과 TOW 0.5.0–0.5.1의 `.tow/` 사전도 계속 지원합니다. 사전 파일이 없다면 사이드바 패널의 **+** 버튼으로 첫 태그를 만들어 보세요.
- **수동 설치 후 커뮤니티 플러그인 목록에 플러그인이 나타나지 않음**:
  - 파일들이 중첩된 하위 폴더가 아니라 `.obsidian/plugins/tag-ontology/` 바로 아래에 놓여 있는지 확인하세요.
  - 파일 이름이 `main.js`, `manifest.json`, `styles.css`와 정확히 일치하는지 확인하세요.
- **플러그인 업데이트가 반영되지 않음**:
  - Obsidian 명령어 팔레트(`Cmd/Ctrl+P`)에서 `Reload app without saving`을 실행하거나 Obsidian을 완전히 재시작하세요.
