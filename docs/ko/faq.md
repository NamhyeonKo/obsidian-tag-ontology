# 자주 묻는 질문 (FAQ)

## Tag Ontology가 Markdown 노트 파일을 수정하기도 하나요?

절대 수정하지 않습니다. 사이드바에서 태그를 생성하거나, 이름을 바꾸거나, 상위 태그를 변경하거나, 삭제하더라도 **오직** 사전 JSON 파일(`tow/tag-dictionary.json`)만 업데이트됩니다. Markdown 노트 본문과 프론트매터는 전혀 건드리지 않습니다.

## 사전에서 태그 이름을 바꾸거나 삭제하면 내 노트에는 어떤 일이 생기나요?

- **이름 변경:** 노트를 편집하지 않고 사전의 관계(`broader`, `related`, aliases)만 업데이트합니다. 대소문자만 바꾼 경우(`ml` → `ML`) 자동으로 연결이 유지됩니다.
- **삭제:** 최종 확인 전에 하위 태그가 어디로 이동할지, 어떤 연관 링크가 변경될지, 그리고 어떤 노트에 해당 태그가 여전히 남아 있을지 미리 보여 줍니다.

## 왜 `.tow/` 대신 `tow/tag-dictionary.json`을 기본 경로로 사용하나요?

Obsidian Sync는 `.obsidian` 이외의 점(.) 폴더를 동기화하지 않기 때문입니다. 보이는 경로인 `tow/tag-dictionary.json`에 사전을 두면 Obsidian Sync를 통해 데스크톱, iOS, Android 간에 매끄럽게 동기화됩니다(`.tow/tag-dictionary.json`과 `Tag-Dictionary.json`도 폴백 경로로 계속 지원합니다).

## 모바일(iOS 및 Android)에서도 동작하나요?

네. v1.0부터 `@tag-ontology/ui` 기반의 독립 그래프 뷰가 iOS와 Android에서 바로 동작하며 한 손가락 패닝, 두 손가락 핀치 줌, 탭 선택, 더블 탭 펼치기/접기, 길게 누르기 컨텍스트 메뉴를 지원합니다. **Integrate with Obsidian core graph** 옵션만 데스크톱 전용입니다.

## 플러그인이 텔레메트리를 전송하거나 인터넷에 연결하나요?

아니요. Tag Ontology는 100% 오프라인으로 동작하며 네트워크 요청을 전혀 보내지 않고 텔레메트리도 수집하지 않습니다.

## 같은 사전을 VS Code 및 AI 에이전트(TOW)와 함께 사용할 수 있나요?

네. [Tag Ontology for VS Code](https://github.com/tag-ontology/vscode-tag-ontology), [`tag-ontology` CLI](https://github.com/tag-ontology/tag-ontology), 그리고 [TOW](https://github.com/tag-ontology/tag-ontology-wiki) 모두 공유 `tag-ontology` 코어를 통해 완전히 동일한 `tow/tag-dictionary.json` 파일을 읽습니다.
