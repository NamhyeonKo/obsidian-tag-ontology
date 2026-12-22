<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | **한국어** | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | [Italiano](README.it.md)

**노트를 잇듯 태그도 이어 보세요 — 데스크톱과 모바일 모두에서.**

## 왜 Tag Ontology인가요?

**사람과 AI가 같은 색인으로, 답 조각이 아니라 읽을 책을 찾습니다.** Tag Ontology는 노트를 청크로 자르거나 원문을 수정하지 않고, **지도(개념 태그, 별칭, 설명, 상위·하위·연관 계층)**만 일반 JSON 사전(`tow/tag-dictionary.json`)에 색인합니다. 책 뒤의 찾아보기(색인)처럼 **사람**은 이 지도로 볼트를 시각적으로 정리·탐색하고, **AI 에이전트**는 같은 사전 위에서 결정론적으로 문서를 찾아갑니다. 전체 [철학 문서](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md)도 확인해 보세요.

## 생태계에서의 역할

이 플러그인은 Tag Ontology 생태계의 **Obsidian 클라이언트**로, **데스크톱과 모바일(iOS / Android)** 모두에서 시각적 태그 사전 편집과 여섯 가지 인터랙티브 그래프 뷰를 제공합니다.

| 저장소 | 역할 |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | 공유 코어 라이브러리, CLI, `@tag-ontology/ui` 브라우저 그래프 엔진 |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *(이 저장소)* | **Obsidian 플러그인 (데스크톱·모바일) — 볼트 태그 관리 및 인터랙티브 그래프** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | VS Code / Open VSX 확장 — 프로젝트 문서 및 연결된 Obsidian 볼트 지원 |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | Claude Code · Codex · Google Antigravity용 TOW 에이전트 스킬 |

![Tag Ontology 데모](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## 핵심 기능

- **독립 2D · 트리 · 마인드맵 · 3D · 탐색기 뷰:** 공용 [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) 엔진 기반 6개 모드를 한 탭에서 전환하며, 태그 가지 접기/펼치기, 하위 태그 노트 수 집계, 포커스 강조, 우클릭 비교 탭 열기를 지원합니다.
- **데스크톱 & 모바일(iOS / Android) 지원:** Obsidian 기본 그래프에 의존하지 않고 바로 동작하며 터치 팬·핀치 줌·길게 누르기 메뉴·반응형 오버레이를 제공합니다. 데스크톱에서는 원할 경우 **Obsidian 기본 그래프와 연동** 옵션을 켤 수 있습니다.
- **시각적 사전 사이드바 & 사전 검사:** 노트를 전혀 수정하지 않고 사이드바에서 태그(상위·하위·연관·별칭·Facet)를 추가·편집·삭제하고, **사전 검사**로 미등록·미사용·별칭·중복 태그를 찾습니다.
- **공용 그래프 설정 패널 & 계층 깊이 색상:** 2D·트리·3D가 하나의 3섹션 톱니바퀴 패널(**필터 · 표시 · 장력**, 섹션 헤더 `↺` 초기화 포함)을 공유하며, 깊이별 색상 팔레트와 저장된 프리셋을 지원합니다.
- **11개 언어 & 완전한 로컬 프라이버시:** 11개 언어 실시간 전환, 네트워크 요청·텔레메트리 없음, 원문 Markdown 노트 무수정.

## 빠른 시작

1. **설정 → 커뮤니티 플러그인 → 탐색**에서 **Tag Ontology**를 검색해 설치·활성화합니다([디렉터리 페이지](https://community.obsidian.md/plugins/tag-ontology)).
2. 리본의 **태그 온톨로지 열기** 아이콘을 누르거나 **Tag Ontology: 그래프 열기** 명령을 실행합니다.
3. 사이드바의 **`+`** 버튼으로 첫 태그를 등록하거나, [`examples/sample-vault`](../../examples/sample-vault)를 열어 12개 태그 예제를 바로 체험해 보세요.

## 상세 문서

| 가이드 | 내용 |
| --- | --- |
| [설치 및 업데이트 가이드](../ko/installation.md) | 커뮤니티 플러그인, BRAT 베타, 수동 설치, 설치 확인 |
| [사용법 및 기능 가이드](../ko/usage.md) | 사이드바 편집, 6개 그래프 모드, 모바일 제스처 및 실전 활용 |
| [레퍼런스](../ko/reference.md) | 명령어, 플러그인 설정, 공용 그래프 설정 패널, 사전 탐색 규칙 |
| [문제 해결](../ko/troubleshooting.md) | Obsidian Sync 경로, 기본 그래프 연동, 충돌 및 모바일/WebGL 해결 |
| [자주 묻는 질문](../ko/faq.md) | 원문 무수정, 모바일 지원, 오프라인 프라이버시, 생태계 연동 |
| [아키텍처](../ko/architecture.md) | 볼트 메타데이터 흐름, `@tag-ontology/ui` 어댑터, 수명 주기 구조 |
| [개발 가이드](../ko/development.md) | 로컬 빌드·테스트·볼트 배포, 모바일 에뮬레이션 |
| [생태계 철학 (영문)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | 핵심 철학: "사람과 AI가 같은 색인으로, 답 조각이 아니라 읽을 책을 찾습니다" |
| [CLI 및 사전 규격 (영문)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | 전체 JSON 스키마, 검증 규칙, `tag-ontology` CLI 레퍼런스 |

## 지원 및 라이선스

- **이슈 & 제안:** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [기여 안내](../../CONTRIBUTING.md)
- **후원:** Tag Ontology는 무료 오픈소스입니다. 도움이 되셨다면 [커피 한 잔](https://buymeacoffee.com/namhyunko)으로 응원해 주세요.
- **라이선스:** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
