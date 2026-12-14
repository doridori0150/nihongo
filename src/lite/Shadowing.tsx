import { useEffect, useMemo, useRef, useState } from 'react';
import { Speak, WordRuby } from '../components/JP';
import { answerText, type QuizQuestion } from '../lib/quiz';
import { kanjiHintsForWord, type KanjiEntry } from './kanjiData';
import {
  buildShadowingQuiz,
  loadShadowingEpisodes,
  readShadowedSet,
  shadowingQuizModes,
  writeShadowedSet,
  type ShadowingEpisode,
  type ShadowingQuizDetail,
  type ShadowingQuizMode,
  type ShadowingSentence,
  type ShadowingSubTab,
} from './shadowingData';

const SUB_TABS: { id: ShadowingSubTab; label: string }[] = [
  { id: 'script', label: '전문보기' },
  { id: 'sentences', label: '중요 문장' },
  { id: 'words', label: '중요 단어' },
  { id: 'quiz', label: '퀴즈' },
];

const SCRIPT_PAGE_SIZE = 80;

function ShadowingScriptView({
  episode,
  shadowed,
  onToggleDone,
}: {
  episode: ShadowingEpisode;
  shadowed: Set<string>;
  onToggleDone: (lineKey: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [hideHira, setHideHira] = useState(false);
  const [keyOnly, setKeyOnly] = useState(false);
  const [hideSfx, setHideSfx] = useState(true);
  const [limit, setLimit] = useState(SCRIPT_PAGE_SIZE);

  const search = query.trim().normalize('NFKC').toLowerCase();
  const filtered = useMemo(
    () =>
      episode.lines.filter(line => {
        if (hideSfx && line.sfx) return false;
        if (keyOnly && !line.isKey) return false;
        if (!search) return true;
        return [line.ts, line.speaker, line.ja, line.hira, line.ko ?? ''].some(text =>
          text.normalize('NFKC').toLowerCase().includes(search),
        );
      }),
    [episode.lines, hideSfx, keyOnly, search],
  );

  const doneCount = useMemo(
    () => episode.lines.filter(line => !line.sfx && shadowed.has(`${episode.id}:${line.idx}`)).length,
    [episode.id, episode.lines, shadowed],
  );
  const totalDialogue = useMemo(() => episode.lines.filter(line => !line.sfx).length, [episode.lines]);

  return (
    <section className="shadowing-section" aria-label="전문보기">
      <div className="shadowing-toolbar">
        <div className="actions review-actions">
          <button type="button" className="button" aria-pressed={hideHira} onClick={() => setHideHira(!hideHira)}>
            {hideHira ? '읽기 보이기' : '읽기 가리기'}
          </button>
          <button type="button" className="button" aria-pressed={keyOnly} onClick={() => { setKeyOnly(!keyOnly); setLimit(SCRIPT_PAGE_SIZE); }}>
            중요 대사만
          </button>
          <button type="button" className="button" aria-pressed={hideSfx} onClick={() => { setHideSfx(!hideSfx); setLimit(SCRIPT_PAGE_SIZE); }}>
            {hideSfx ? '효과음 숨김' : '효과음 포함'}
          </button>
        </div>
        <input
          type="search"
          value={query}
          onChange={event => { setQuery(event.target.value); setLimit(SCRIPT_PAGE_SIZE); }}
          aria-label="대사 검색"
          placeholder="대사 · 화자 · 뜻 · 시간 검색"
        />
      </div>

      <p className="memo-guide">
        총 {filtered.length}줄 표시 중 · 쉐도잉 체크 {doneCount} / {totalDialogue}줄 (재생 시간 {episode.duration})
      </p>

      {filtered.length === 0 ? (
        <div className="empty" role="status">조건에 맞는 대사가 없습니다.</div>
      ) : (
        <ol className="shadowing-script-list">
          {filtered.slice(0, limit).map(line => {
            const lineKey = `${episode.id}:${line.idx}`;
            const isDone = shadowed.has(lineKey);
            return (
              <li
                key={line.idx}
                className={`shadowing-line${line.isKey ? ' is-key' : ''}${isDone ? ' is-done' : ''}${line.sfx ? ' is-sfx' : ''}`}
              >
                <div className="shadowing-line-meta">
                  <label className="shadowing-check">
                    <input
                      type="checkbox"
                      checked={isDone}
                      onChange={() => onToggleDone(lineKey)}
                      aria-label={`${line.ts} 쉐도잉 완료 표시`}
                    />
                    <span className="shadowing-ts">{line.ts}</span>
                  </label>
                  {line.speaker && <span className="shadowing-speaker">{line.speaker}</span>}
                  {line.isKey && <span className="shadowing-key-badge">중요</span>}
                  {!line.sfx && <Speak text={line.hira || line.ja} small />}
                </div>
                <div className="shadowing-line-body">
                  <div className="shadowing-ja" lang="ja">{line.ja}</div>
                  {!hideHira && line.hira && <div className="shadowing-hira" lang="ja">{line.hira}</div>}
                  {line.ko && <div className="shadowing-ko">{line.ko}</div>}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {filtered.length > limit && (
        <button
          type="button"
          className="button kanji-more"
          onClick={() => setLimit(limit + SCRIPT_PAGE_SIZE)}
        >
          더 보기 <span>({limit} / {filtered.length})</span>
        </button>
      )}
    </section>
  );
}

function ShadowingSentencesView({ episode }: { episode: ShadowingEpisode }) {
  const [query, setQuery] = useState('');
  const [hideMeaning, setHideMeaning] = useState(false);
  const [hideHira, setHideHira] = useState(false);
  const [koFirst, setKoFirst] = useState(false);
  const [peeked, setPeeked] = useState<Set<string>>(() => new Set());

  const search = query.trim().normalize('NFKC').toLowerCase();
  const filtered = useMemo(
    () =>
      episode.sentences.filter(s => {
        if (!search) return true;
        return [s.scene, s.speaker, s.ja, s.hira, s.ko, s.ts].some(t =>
          t.normalize('NFKC').toLowerCase().includes(search),
        );
      }),
    [episode.sentences, search],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, ShadowingSentence[]>();
    for (const s of filtered) {
      const list = map.get(s.scene);
      if (list) list.push(s);
      else map.set(s.scene, [s]);
    }
    return [...map];
  }, [filtered]);

  function togglePeek(id: string) {
    setPeeked(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="shadowing-section" aria-label="중요 문장">
      <div className="shadowing-toolbar">
        <div className="actions review-actions">
          <button
            type="button"
            className="button"
            aria-pressed={hideMeaning}
            onClick={() => {
              setHideMeaning(!hideMeaning);
              setPeeked(new Set());
            }}
          >
            {hideMeaning ? '뜻 보이기' : '뜻 가리기'}
          </button>
          <button
            type="button"
            className="button"
            aria-pressed={koFirst}
            onClick={() => {
              setKoFirst(!koFirst);
              setPeeked(new Set());
            }}
          >
            {koFirst ? '일본어 먼저' : '한국어 먼저 (말하기)'}
          </button>
          <button type="button" className="button" aria-pressed={hideHira} onClick={() => setHideHira(!hideHira)}>
            {hideHira ? '읽기 보이기' : '읽기 가리기'}
          </button>
        </div>
        <input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          aria-label="중요 문장 검색"
          placeholder="장면 · 일본어 · 뜻 검색"
        />
      </div>

      {grouped.length === 0 ? (
        <div className="empty" role="status">검색 결과가 없습니다.</div>
      ) : (
        grouped.map(([scene, items]) => (
          <section key={scene} className="batch">
            <div className="batch-title">
              <h2>{scene} <span>{items.length}문장</span></h2>
            </div>
            <div className="cards shadowing-sentence-cards">
              {items.map(s => {
                const isPeeked = peeked.has(s.id);
                return (
                  <article key={s.id} className="study-card shadowing-sentence-card">
                    <div className="card-meta">
                      <span>{s.ts} · {s.speaker}</span>
                      <Speak text={s.hira || s.ja} small />
                    </div>
                    {koFirst ? (
                      <>
                        <p className="meaning ko-first-title">{s.ko}</p>
                        {isPeeked ? (
                          <div className="ko-first-reveal" onClick={() => togglePeek(s.id)}>
                            <h3 lang="ja" className="card-title shadowing-sent-ja">{s.ja}</h3>
                            {!hideHira && <p className="shadowing-hira" lang="ja">{s.hira}</p>}
                          </div>
                        ) : (
                          <button type="button" className="masked-text" onClick={() => togglePeek(s.id)}>
                            일본어로 말해 본 뒤 눌러서 확인
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <h3 lang="ja" className="card-title shadowing-sent-ja">{s.ja}</h3>
                        {!hideHira && <p className="shadowing-hira" lang="ja">{s.hira}</p>}
                        {hideMeaning && !isPeeked ? (
                          <button type="button" className="masked-text" onClick={() => togglePeek(s.id)}>
                            뜻 눌러서 확인
                          </button>
                        ) : (
                          <p className="meaning" onClick={hideMeaning ? () => togglePeek(s.id) : undefined}>
                            {s.ko}
                          </p>
                        )}
                      </>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}

      {episode.patterns.length > 0 && (
        <section className="batch">
          <div className="batch-title">
            <h2>이 회차 자주 쓰는 회화 표현 · 패턴 <span>{episode.patterns.length}개</span></h2>
          </div>
          <div className="cards shadowing-sentence-cards">
            {episode.patterns.map(p => (
              <article key={p.id} className="study-card" data-level="N2">
                <div className="card-meta">
                  <span>회화 패턴</span>
                </div>
                <h3 lang="ja" className="card-title shadowing-pattern-title">{p.pattern}</h3>
                <p className="meaning">{p.meaning}</p>
                <div className="card-detail">
                  <div className="example">
                    <div className="example-line">
                      <div lang="ja">{p.example}</div>
                      <Speak text={p.example.split('(')[0].trim()} small />
                    </div>
                  </div>
                  <p>{p.note}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </section>
  );
}

function ShadowingWordsView({
  episode,
  kanjiMap,
}: {
  episode: ShadowingEpisode;
  kanjiMap: Map<string, KanjiEntry>;
}) {
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [hideMeaning, setHideMeaning] = useState(false);
  const [hideReading, setHideReading] = useState(false);
  const [peeked, setPeeked] = useState<Set<string>>(() => new Set());

  const categories = useMemo(
    () => [...new Set(episode.words.map(w => w.category))],
    [episode.words],
  );

  const search = query.trim().normalize('NFKC').toLowerCase();
  const filtered = useMemo(
    () =>
      episode.words.filter(w => {
        if (category && w.category !== category) return false;
        if (!search) return true;
        return [w.word, w.reading, w.meaning, w.example, w.category].some(t =>
          t.normalize('NFKC').toLowerCase().includes(search),
        );
      }),
    [episode.words, category, search],
  );

  function togglePeek(id: string) {
    setPeeked(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="shadowing-section" aria-label="중요 단어">
      <div className="shadowing-toolbar">
        <div className="actions review-actions">
          <button
            type="button"
            className="button"
            aria-pressed={hideMeaning}
            onClick={() => {
              setHideMeaning(!hideMeaning);
              setPeeked(new Set());
            }}
          >
            {hideMeaning ? '뜻 보이기' : '뜻 가리기'}
          </button>
          <button type="button" className="button" aria-pressed={hideReading} onClick={() => setHideReading(!hideReading)}>
            {hideReading ? '읽기 보이기' : '읽기 가리기'}
          </button>
        </div>
        <input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          aria-label="중요 단어 검색"
          placeholder="단어 · 읽기 · 뜻 · 예문 검색"
        />
      </div>

      <div className="actions mode-picker" aria-label="단어 분류">
        <button type="button" className="button" aria-pressed={category === ''} onClick={() => setCategory('')}>
          전체 ({episode.words.length})
        </button>
        {categories.map(cat => (
          <button
            type="button"
            key={cat}
            className="button"
            aria-pressed={category === cat}
            onClick={() => setCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty" role="status">검색 결과가 없습니다.</div>
      ) : (
        <div className="cards">
          {filtered.map(w => {
            const isPeeked = peeked.has(w.id);
            const hints = kanjiMap.size > 0 ? kanjiHintsForWord(w.word, kanjiMap) : [];
            return (
              <article key={w.id} className="study-card">
                <div className="card-meta">
                  <span>{w.category}</span>
                  <Speak text={w.reading} small />
                </div>
                <h3 lang="ja" className="card-title">
                  {hideReading ? w.word : <WordRuby word={w.word} reading={w.reading} />}
                </h3>
                {hideMeaning && !isPeeked ? (
                  <button type="button" className="masked-text" onClick={() => togglePeek(w.id)}>
                    뜻 눌러서 확인
                  </button>
                ) : (
                  <p className="meaning" onClick={hideMeaning ? () => togglePeek(w.id) : undefined}>
                    {w.meaning}
                  </p>
                )}
                {hints.length > 0 && (
                  <p className="word-kanji-hints" aria-label="한자 훈음">
                    {hints.map(({ char, ko }, i) => (
                      <span key={char}>
                        {i > 0 && ' · '}
                        <strong lang="ja">{char}</strong> {ko}
                      </span>
                    ))}
                  </p>
                )}
                <div className="example">
                  <div className="example-line">
                    <div lang="ja" className="shadowing-word-ex">{w.example}</div>
                    <Speak text={w.example} small />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ShadowingQuizView({
  episodes,
  activeEpisodeId,
  onWrong,
  onGuess,
}: {
  episodes: ShadowingEpisode[];
  activeEpisodeId: string;
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
}) {
  const [scope, setScope] = useState<string>(activeEpisodeId);
  const [mode, setMode] = useState<ShadowingQuizMode>('mix');
  const [quizData, setQuizData] = useState<{ questions: QuizQuestion[]; details: Map<string, ShadowingQuizDetail> }>(
    () => buildShadowingQuiz(episodes, { episodeId: activeEpisodeId, mode: 'mix' }),
  );
  const [answers, setAnswers] = useState<number[]>([]);
  const [guessed, setGuessed] = useState<Set<number>>(() => new Set());
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastAnswered = useRef(-1);

  function restart(nextScope = scope, nextMode = mode) {
    lastAnswered.current = -1;
    setScope(nextScope);
    setMode(nextMode);
    setQuizData(buildShadowingQuiz(episodes, { episodeId: nextScope, mode: nextMode }));
    setAnswers([]);
    setGuessed(new Set());
    setIndex(0);
  }

  const { questions, details } = quizData;
  const question = questions[index];
  const selected = answers[index];
  const score = questions.reduce((total, item, i) => total + Number(item.answer === answers[i]), 0);
  const detail = question ? details.get(question.itemId) : undefined;

  function pick(choice: number) {
    if (!question || lastAnswered.current === index) return;
    lastAnswered.current = index;
    setAnswers(current => [...current, choice]);
    if (choice !== question.answer) onWrong(question, choice);
  }

  return (
    <section className="shadowing-section" aria-label="쉐도잉 퀴즈">
      <div className="kanji-quiz-controls">
        <label className="kanji-scope-label">
          <span>출제 범위</span>
          <select value={scope} onChange={event => restart(event.target.value, mode)}>
            {episodes.map(ep => (
              <option key={ep.id} value={ep.id}>
                {ep.series} · {ep.episode}
              </option>
            ))}
            <option value="all">전체 회차 ({episodes.length}화)</option>
          </select>
        </label>
        <div className="actions review-actions" aria-label="퀴즈 유형">
          {shadowingQuizModes.map(m => (
            <button
              type="button"
              key={m.id}
              className="button"
              aria-pressed={mode === m.id}
              onClick={() => restart(scope, m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {question ? (
        <section className="practice-panel" aria-labelledby="shadowing-quiz-q">
          <div className="card-meta">
            <span>{detail?.label ?? '넷플릭스 쉐도잉'}</span>
            <span>{index + 1} / {questions.length}</span>
          </div>
          <h2 id="shadowing-quiz-q" ref={heading} tabIndex={-1}>{question.title}</h2>
          {question.kind === 'choice' && (
            <div className="example-line">
              <div className="quiz-prompt" lang={question.prompt.ko ? 'ko' : 'ja'}>
                {question.prompt.word ? (
                  question.prompt.reading ? (
                    <WordRuby word={question.prompt.word} reading={question.prompt.reading} />
                  ) : (
                    question.prompt.word
                  )
                ) : question.prompt.text ? (
                  question.prompt.text
                ) : (
                  question.prompt.ko
                )}
              </div>
              {question.prompt.speak && <Speak text={question.prompt.speak} />}
            </div>
          )}

          <div className="quiz-options" role="group" aria-label="답변 선택">
            {question.options.map((option, i) => {
              const text = typeof option === 'string' ? option : option.text;
              const isJp = typeof option === 'string' ? false : option.jp;
              const status =
                selected === undefined
                  ? undefined
                  : i === question.answer
                    ? 'correct'
                    : i === selected
                      ? 'wrong'
                      : undefined;
              return (
                <button
                  type="button"
                  key={i}
                  className="button quiz-option"
                  data-result={status}
                  lang={isJp ? 'ja' : 'ko'}
                  aria-disabled={selected !== undefined}
                  onClick={() => pick(i)}
                >
                  {i + 1}. {text}
                </button>
              );
            })}
          </div>

          {selected !== undefined && (
            <div className="quiz-feedback">
              <p role="status">
                {selected === question.answer ? (
                  '정답입니다.'
                ) : (
                  <>
                    오답입니다. 정답은 <strong>{answerText(question)}</strong>입니다. 복습 노트에 담았습니다.
                  </>
                )}
              </p>
              {detail && (
                <div className="example">
                  <div className="example-line">
                    <div>
                      <strong lang="ja">{detail.ja}</strong>
                      {detail.reading && detail.reading !== detail.ja && (
                        <> · <span lang="ja">{detail.reading}</span></>
                      )}
                      <div>{detail.ko}</div>
                      {detail.extra && <div className="scene-text" lang="ja">{detail.extra}</div>}
                    </div>
                    <Speak text={detail.reading || detail.ja} />
                  </div>
                </div>
              )}
              <div className="actions">
                {selected === question.answer && (
                  <button
                    type="button"
                    className="button"
                    aria-pressed={guessed.has(index)}
                    disabled={guessed.has(index)}
                    onClick={() => {
                      setGuessed(new Set(guessed).add(index));
                      onGuess(question);
                    }}
                  >
                    {guessed.has(index) ? '복습 노트에 담음' : '찍었어요 · 복습 노트에 담기'}
                  </button>
                )}
                <button
                  type="button"
                  className="button primary"
                  onClick={() => {
                    setIndex(index + 1);
                    heading.current?.focus();
                  }}
                >
                  {index + 1 === questions.length ? '결과 보기' : '다음 문제'}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="practice-panel" aria-labelledby="shadowing-quiz-result">
          <h2 id="shadowing-quiz-result" role="status">{questions.length}문제 중 {score}문제 정답</h2>
          <div className="actions">
            <button type="button" className="button primary" onClick={() => restart()}>
              새 퀴즈 풀기
            </button>
            <a className="button" href="#review">복습 노트 보기</a>
          </div>
          <ol className="quiz-results">
            {questions.map((item, i) => {
              const info = details.get(item.itemId);
              return (
                <li key={`${item.itemId}-${i}`}>
                  <strong>{answers[i] === item.answer ? '정답' : '오답'} · {item.title}</strong>
                  {info && <p lang="ja">{info.ja} ({info.reading})</p>}
                  <p>정답 · {answerText(item)}</p>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </section>
  );
}

export function Shadowing({
  kanjiMap,
  onWrong,
  onGuess,
}: {
  kanjiMap: Map<string, KanjiEntry>;
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
}) {
  const [episodes, setEpisodes] = useState<ShadowingEpisode[]>();
  const [error, setError] = useState('');
  const [episodeId, setEpisodeId] = useState('');
  const [subTab, setSubTab] = useState<ShadowingSubTab>('script');
  const [shadowed, setShadowed] = useState<Set<string>>(readShadowedSet);

  useEffect(() => {
    let alive = true;
    loadShadowingEpisodes()
      .then(data => {
        if (!alive) return;
        setEpisodes(data);
        if (data.length > 0) setEpisodeId(current => current || data[0].id);
      })
      .catch(err => {
        if (alive) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      alive = false;
    };
  }, []);

  function toggleLineDone(lineKey: string) {
    setShadowed(current => {
      const next = new Set(current);
      if (next.has(lineKey)) next.delete(lineKey);
      else next.add(lineKey);
      writeShadowedSet(next);
      return next;
    });
  }

  if (error) {
    return <div className="empty" role="alert">쉐도잉 자료를 불러오지 못했습니다. ({error})</div>;
  }
  if (!episodes) {
    return <p className="empty" role="status">넷플릭스 쉐도잉 자료 불러오는 중…</p>;
  }

  const activeEpisode = episodes.find(ep => ep.id === episodeId) ?? episodes[0];

  return (
    <>
      <div className="section-head">
        <div>
          <h1>넷플릭스 쉐도잉</h1>
          <p>
            {activeEpisode.series} (<span lang="ja">{activeEpisode.seriesJa}</span>) · {activeEpisode.episode}
          </p>
        </div>
        <div className="actions review-actions" aria-label="회차 선택">
          {episodes.map(ep => (
            <button
              type="button"
              key={ep.id}
              className={`button${ep.id === activeEpisode.id ? ' primary' : ''}`}
              aria-pressed={ep.id === activeEpisode.id}
              onClick={() => setEpisodeId(ep.id)}
            >
              {ep.series} {ep.episode}
            </button>
          ))}
        </div>
      </div>

      <p className="memo-guide">{activeEpisode.summary}</p>

      <div className="actions mode-picker" role="tablist" aria-label="쉐도잉 하위 메뉴">
        {SUB_TABS.map(item => (
          <button
            type="button"
            role="tab"
            key={item.id}
            className="button"
            aria-selected={subTab === item.id}
            aria-pressed={subTab === item.id}
            onClick={() => setSubTab(item.id)}
          >
            {item.label}
            {item.id === 'script' && ` (${activeEpisode.lines.filter(l => !l.sfx).length})`}
            {item.id === 'sentences' && ` (${activeEpisode.sentences.length})`}
            {item.id === 'words' && ` (${activeEpisode.words.length})`}
          </button>
        ))}
      </div>

      {subTab === 'script' ? (
        <ShadowingScriptView key={activeEpisode.id} episode={activeEpisode} shadowed={shadowed} onToggleDone={toggleLineDone} />
      ) : subTab === 'sentences' ? (
        <ShadowingSentencesView key={activeEpisode.id} episode={activeEpisode} />
      ) : subTab === 'words' ? (
        <ShadowingWordsView key={activeEpisode.id} episode={activeEpisode} kanjiMap={kanjiMap} />
      ) : (
        <ShadowingQuizView
          key={activeEpisode.id}
          episodes={episodes}
          activeEpisodeId={activeEpisode.id}
          onWrong={onWrong}
          onGuess={onGuess}
        />
      )}
    </>
  );
}
