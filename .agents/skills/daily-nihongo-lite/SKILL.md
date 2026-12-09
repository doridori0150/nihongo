---
name: daily-nihongo-lite
description: Translate between Japanese and Korean and prepare vocabulary, grammar, expressions, and kanji readings for Daily Nihongo Lite. Use for Japanese translation in the Nihongo project or a Lite card request. Draft locally and publish only when explicitly asked to upload or publish. If the user asks for translation only, provide only the translation.
---

# Daily Nihongo Lite 번역 등록

1. 사용자가 요청한 일본어 또는 한국어 번역을 먼저 제공한다. 문맥과 말투에 맞춰 번역하고, 공개 자료로 남길 단어·문법·표현·한자 읽기를 추린다. 개인정보, 이름, 사적인 원문과 인증 정보는 GitHub에 넣지 않는다. 공개 예문은 새로 작성한다.
2. GitHub의 `doridori0150/nihongo`가 작업 대상인지 확인한다. 저장소 밖에서 이 스킬을 쓸 때는 접근 가능한 기존 체크아웃을 사용하거나 작업 공간에 복제한다. 최신 `main`을 기준으로 루트 `AGENTS.md`와 `content-src/SPEC.md`를 읽는다. 사용자가 작업 중인 변경은 그대로 둔다.
3. `AGENTS.md`의 Lite 전용 배치 규칙을 적용한다. 기존 자료와 로컬 초안에서 중복을 걸러 새 항목만 작성한다. 한자어 카드는 단어의 실제 읽기와 뜻을 넣고, 한자 읽기는 후리가나와 `note`에서 설명한다. 번역 요청에서는 변경한 배치만 콘텐츠 검증기로 확인한다.
4. 사용자가 명시적으로 “올려 줘”, “게시해 줘”라고 요청할 때만 게시 범위의 파일을 빌드·검증하고 커밋·푸시한다. 학습 카드 작성이나 `Lite에 추가`는 로컬 초안 요청으로 처리한다. 게시 후 공개 카탈로그의 신규 항목을 확인한다.

사용자에게 연결 토큰을 채팅이나 저장소에 남기게 하지 않는다. GitHub 쓰기는 Codex 환경에 이미 연결된 GitHub 인증을 이용한다.
