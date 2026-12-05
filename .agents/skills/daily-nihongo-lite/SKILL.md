---
name: daily-nihongo-lite
description: Translate Japanese or Korean into natural Japanese learning material and publish reusable vocabulary, grammar, expressions and readings to doridori0150/nihongo Lite. Use for Japanese translation requests in the Nihongo project, or when the user says “Daily Nihongo Lite에 추가” or invokes this skill. If the user asks for translation only or excludes publishing, provide only the translation.
---

# Daily Nihongo Lite 번역 등록

1. 사용자가 요청한 일본어 또는 한국어 번역을 먼저 제공한다. 문맥과 말투에 맞춰 번역하고, 공개 자료로 남길 단어·문법·표현·한자 읽기를 추린다. 개인정보, 이름, 사적인 원문과 인증 정보는 GitHub에 넣지 않는다. 공개 예문은 새로 작성한다.
2. GitHub의 `doridori0150/nihongo`가 작업 대상인지 확인한다. 저장소 밖에서 이 스킬을 쓸 때는 접근 가능한 기존 체크아웃을 사용하거나 작업 공간에 복제한다. 최신 `main`을 기준으로 루트 `AGENTS.md`와 `content-src/SPEC.md`를 읽는다. 사용자가 작업 중인 변경은 그대로 둔다.
3. `AGENTS.md`의 Lite 전용 배치 규칙을 적용한다. 최초 자료와 모든 후속 배치를 대조해 이미 있는 학습 포인트와 표기 변형을 걸러내고, 새 자료만 `content-src/lite/{vocab,grammar,phrases}/`에 추가한다. 한자 읽기는 후리가나와 `note`에 기록한다. 검증과 빌드를 통과하면 기존 카드 ID와 출력 수를 확인한다.
4. 게시가 승인된 요청에서는 배치 파일만 커밋하고 `main`에 push한다. 최신 브랜치와 충돌하면 최신 자료를 다시 대조한 뒤 배치가 중복되지 않도록 조정하고 검증을 재실행한다. GitHub 쓰기 권한이나 브랜치 보호 때문에 게시할 수 없으면 남은 상태를 알려준다. Pages 배포와 공개 `lite/catalog.json`의 신규 항목을 확인해 커밋과 결과를 보고한다.

사용자에게 연결 토큰을 채팅이나 저장소에 남기게 하지 않는다. GitHub 쓰기는 Codex 환경에 이미 연결된 GitHub 인증을 이용한다.
