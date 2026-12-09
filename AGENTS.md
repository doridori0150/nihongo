# Daily Nihongo Lite 번역 자료 누적

Codex에서 일본어 번역을 요청받으면 저장소의 [daily-nihongo-lite 스킬](.agents/skills/daily-nihongo-lite/SKILL.md)을 적용한다.

일본어 번역을 먼저 채팅에 제공하고, 재사용할 수 있는 학습 요소를 [Daily Nihongo Lite](https://doridori0150.github.io/nihongo/lite/)용 로컬 초안에 누적한다. 사용자가 번역만 요청하면 번역만 제공한다. 명시적으로 올려 달라는 요청이 있을 때 커밋·푸시·배포한다.

1. 최신 `main`, `content-src/SPEC.md`, 해당 유형의 기존 JSON, `scripts/build-content.mjs`를 읽는다. 원문의 개인 정보·고유명사·사적인 상황을 덜어 내고 일본어 예문을 새로 쓴다. 원문, 대화 내역, 개인 학습 기록, 인증 정보는 공개 저장소에 넣지 않는다.
2. 단어는 `content-src/lite/vocab`, 문법은 `content-src/lite/grammar`, 문장·표현은 `content-src/lite/phrases`에 넣는다. 폴더가 아직 없으면 생성한다. `daily-import-YYYY-MM-DD.json`으로 저장하고 같은 날의 추가 배치는 `-02`부터 붙인다. 최초 163개는 기존 `content-src/{vocab,grammar,phrases}/daily-import-2026-12-03.json`을 빌드에서 읽어 온다. 한자와 실제 읽기는 예문의 후리가나와 `note`에 기록한다.
3. Lite에 포함되는 풀버전 자료와 기존 Lite 배치에서 중복을 검사한다. 단어는 표기＋읽기, 문법은 접속과 용법, 문장은 후리가나와 청크를 제거한 평문으로 비교한다. 혼용 표기와 축약형, 같은 포인트를 가르치는 카드는 직접 확인한다. 모두 중복이면 빈 파일이나 커밋을 만들지 않는다. 기존 단어의 표기·읽기, 문법 패턴, 문장 표현·평문은 복습 카드 ID와 연결된다.
4. 한자어의 실제 읽기, 후리가나, 번역, 예문, 빈칸 정답의 유일성을 검토하고, 초안은 변경된 배치만 `node scripts/validate-content.mjs`로 확인한다. 한자 탭은 이 단어들을 해당 상용한자에 연결한다.
5. 사용자가 업로드를 요청하면 그 범위에서 `npm ci`, `npm run build`, `git diff --check`를 실행하고 기존 ID 보존을 확인한다. 배치 파일을 커밋하고 `main`에 push한다. 브랜치 보호가 있으면 PR을 사용한다. Pages Actions와 공개 `lite/catalog.json`에서 새 항목을 확인한다.
