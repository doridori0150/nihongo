# Daily Nihongo Lite 번역 자료 누적

Codex에서 일본어 번역을 요청받으면 저장소의 [daily-nihongo-lite 스킬](.agents/skills/daily-nihongo-lite/SKILL.md)을 적용한다.

이 저장소에 연결한 작업에서 사용자가 일본어 번역을 요청하면 번역을 먼저 채팅에 제공하고, 같은 요청에서 재사용할 수 있는 학습 요소를 추출해 [Daily Nihongo Lite](https://doridori0150.github.io/nihongo/lite/)에 누적한다. 새 채팅에서는 이 저장소를 작업 대상으로 열거나 `Daily Nihongo Lite에 추가`를 번역 요청에 붙이면 이 절차를 적용할 수 있다. 사용자가 번역만 요청하거나 게시 제외를 지정하면 번역만 제공한다.

1. 최신 `main`, `content-src/SPEC.md`, 해당 유형의 기존 JSON, `scripts/build-content.mjs`를 읽는다. 원문의 개인 정보·고유명사·사적인 상황을 덜어 내고 일본어 예문을 새로 쓴다. 원문, 대화 내역, 개인 학습 기록, 인증 정보는 공개 저장소에 넣지 않는다.
2. 단어는 `content-src/lite/vocab`, 문법은 `content-src/lite/grammar`, 문장·표현은 `content-src/lite/phrases`에 넣는다. 폴더가 아직 없으면 생성한다. `daily-import-YYYY-MM-DD.json`으로 저장하고 같은 날의 추가 배치는 `-02`부터 붙인다. 최초 163개는 기존 `content-src/{vocab,grammar,phrases}/daily-import-2026-12-03.json`을 빌드에서 읽어 온다. 한자와 실제 읽기는 예문의 후리가나와 `note`에 기록한다.
3. Lite 최초 자료와 모든 후속 배치에서 중복을 검사한다. 단어는 표기＋읽기, 문법은 접속과 용법, 문장은 후리가나와 청크를 제거한 평문으로 비교한다. 혼용 표기와 축약형, 같은 포인트를 가르치는 카드는 직접 확인한다. 모두 중복이면 빈 파일이나 커밋을 만들지 않는다. 기존 단어의 표기·읽기, 문법 패턴, 문장 표현·평문은 복습 카드 ID와 연결된다.
4. `npm ci`와 `npm run build`를 실행한다. Lite 빌더가 최초 자료와 모든 Lite 배치를 검증하고 중복 키와 ID를 검사한다. 후리가나, 번역, 예문의 자연스러움, 빈칸 정답의 유일성은 직접 검토한다. `dist/lite/catalog.json`에서 항목 수, 최근 배치 순서, 기존 ID 보존을 확인한다. Lite 번역 배치 작업의 변경 경로는 `content-src/lite/`에 한정한다.
5. `git diff --check`와 diff를 확인한 뒤 배치 파일을 커밋하고 승인된 게시 범위에서 `main`에 push한다. 브랜치 보호가 있으면 PR을 사용한다. 해당 커밋의 Pages Actions와 공개 `lite/catalog.json`에서 새 항목을 확인한다. 번역을 돌려줄 때 신규 수, 중복 제외 수, 커밋, 배포 결과를 기록한다.
