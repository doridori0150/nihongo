import { useEffect, useMemo, useState } from 'react';
import { WordRuby } from '../components/JP';
import type { Word } from '../lib/content';
import type { QuizQuestion } from '../lib/quiz';
import {
  buildWordsByKanji,
  filterKanjiScope,
  kanjiLevelOrder,
  kanjiLookup,
  kanjiScopeOptions,
  loadJoyo,
  sortByFreq,
  type KanjiEntry,
  type KanjiScope,
} from './kanjiData';
import { KanjiQuiz } from './KanjiQuiz';

const pageSize = 48;
type KanjiSort = 'freq' | 'level' | 'order';

function Reading({ entry, words }: { entry: KanjiEntry; words: Word[] }) {
  const [, on, kun, ko] = entry;
  return <>
    <p className="kanji-ko-meaning">{ko}</p>
    <dl className="kanji-readings">
      {on.length > 0 && <><dt>음독</dt><dd lang="ja">{on.join(' · ')}</dd></>}
      {kun.length > 0 && <><dt>훈독</dt><dd lang="ja">{kun.join(' · ')}</dd></>}
    </dl>
    {words.length > 0 && <ul className="kanji-words" aria-label="단어장의 관련 단어">
      {words.map(word => <li key={word.id}><b lang="ja"><WordRuby word={word.word} reading={word.reading} /></b> {word.meaning}</li>)}
    </ul>}
  </>;
}

export function Kanji({
  vocab,
  entries: preloaded,
  onWrong,
  onGuess,
}: {
  vocab: Word[];
  entries?: KanjiEntry[];
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
}) {
  const [entries, setEntries] = useState<KanjiEntry[] | undefined>(preloaded);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<KanjiScope>('top300');
  const [sort, setSort] = useState<KanjiSort>('freq');
  const [hideReadings, setHideReadings] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [quizOpen, setQuizOpen] = useState(false);

  const wordsByKanji = useMemo(() => buildWordsByKanji(vocab), [vocab]);

  useEffect(() => {
    if (preloaded) {
      setEntries(preloaded);
      return;
    }
    let alive = true;
    loadJoyo()
      .then(data => { if (alive) setEntries(data); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, [attempt, preloaded]);

  const search = kanjiLookup(query);
  const shown = useMemo(() => {
    if (!entries) return undefined;
    // 검색어를 입력하면 전체 2,136자에서 바로 찾아 준다
    const base = search ? entries : filterKanjiScope(entries, scope, wordsByKanji);
    const filtered = !search
      ? base
      : base.filter(([char, on, kun, ko]) => {
          const related = wordsByKanji.get(kanjiLookup(char));
          return (
            [...search].includes(kanjiLookup(char)) ||
            ko.toLowerCase().includes(search.toLowerCase()) ||
            [...on, ...kun].some(item => kanjiLookup(item).includes(search)) ||
            related?.some(word => [word.word, word.reading, word.meaning].some(value => kanjiLookup(value).includes(search)))
          );
        });
    if (sort === 'order') return filtered;
    if (sort === 'level') {
      return [...filtered].sort((a, b) => {
        const la = a[5] ? kanjiLevelOrder[a[5]] : 99;
        const lb = b[5] ? kanjiLevelOrder[b[5]] : 99;
        return la - lb || (a[4] ?? 99999) - (b[4] ?? 99999);
      });
    }
    return sortByFreq(filtered);
  }, [entries, scope, search, sort, wordsByKanji]);

  if (quizOpen && entries) {
    return (
      <KanjiQuiz
        entries={entries}
        wordsByKanji={wordsByKanji}
        initialScope={scope}
        onWrong={onWrong}
        onGuess={onGuess}
        onBack={() => setQuizOpen(false)}
      />
    );
  }

  const scopeLabel = kanjiScopeOptions.find(opt => opt.id === scope)?.label ?? '';

  return <>
    <div className="section-head">
      <div>
        <h1>한자</h1>
        <p>
          {search
            ? `전체 2,136자 중 검색 결과 ${shown?.length ?? 0}자`
            : `${scopeLabel}${shown ? ` · ${shown.length}자` : ''} (전체 상용한자 2,136자)`}
        </p>
      </div>
      <div className="actions review-actions">
        <button type="button" className="button" aria-pressed={hideReadings} onClick={() => setHideReadings(!hideReadings)}>
          {hideReadings ? '훈음·읽기 보이기' : '훈음·읽기 가리기'}
        </button>
        <button type="button" className="button primary" disabled={!entries} onClick={() => setQuizOpen(true)}>
          한자 퀴즈 (10문제)
        </button>
      </div>
      <div className="kanji-filters">
        <select
          aria-label="한자 범위"
          value={scope}
          onChange={event => {
            setScope(event.target.value as KanjiScope);
            setLimit(pageSize);
          }}
        >
          {kanjiScopeOptions.map(opt => (
            <option key={opt.id} value={opt.id}>{opt.label}</option>
          ))}
        </select>
        <select
          aria-label="한자 정렬"
          value={sort}
          onChange={event => {
            setSort(event.target.value as KanjiSort);
            setLimit(pageSize);
          }}
        >
          <option value="freq">사용 빈도 순 (자주 쓰는 순)</option>
          <option value="level">급수 쉬운 순 (N5 → N1)</option>
          <option value="order">오십음 순 (상용한자표)</option>
        </select>
        <input
          type="search"
          aria-label="한자 검색"
          placeholder="한자·한국어 훈음(예: 옳을 의)·읽기·단어 검색"
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setLimit(pageSize);
          }}
        />
      </div>
    </div>

    {error ? (
      <p className="empty" role="alert">
        한자 목록을 불러오지 못했습니다.{' '}
        <button type="button" className="button" onClick={() => { setError(false); setAttempt(attempt + 1); }}>다시 시도</button>
      </p>
    ) : !shown ? (
      <p className="empty" role="status">한자 목록 불러오는 중…</p>
    ) : shown.length === 0 ? (
      <p className="empty" role="status">검색 결과가 없습니다.</p>
    ) : (
      <>
        <div className="cards">
          {shown.slice(0, limit).map(entry => {
            const [char, , , , freq, jlpt] = entry;
            return (
              <article className="study-card kanji-card" key={char} data-level={jlpt === 'N1' ? 'N1' : jlpt === 'N2' ? 'N2' : 'N3'}>
                <div className="card-meta">
                  <span>
                    {jlpt ?? '상용'}
                    {freq ? ` · 빈도 ${freq}위` : ''}
                  </span>
                </div>
                <h2 lang="ja" className="kanji-glyph">{char}</h2>
                {hideReadings ? (
                  <details>
                    <summary>훈음·읽기 보기</summary>
                    <Reading entry={entry} words={wordsByKanji.get(kanjiLookup(char)) ?? []} />
                  </details>
                ) : (
                  <Reading entry={entry} words={wordsByKanji.get(kanjiLookup(char)) ?? []} />
                )}
              </article>
            );
          })}
        </div>
        {shown.length > limit && (
          <button type="button" className="button kanji-more" onClick={() => setLimit(limit + pageSize)}>
            더 보기 <span>({limit} / {shown.length})</span>
          </button>
        )}
      </>
    )}
    <p className="scene-text">
      <a href="https://www.bunka.go.jp/kokugo_nihongo/sisaku/joho/joho/kijun/naikaku/kanji/index.html" target="_blank" rel="noreferrer">일본 문화청 상용한자표</a>
      {' · '}사용 빈도·JLPT 급수(KANJIDIC2) · 한국어 훈음 병기
    </p>
  </>;
}
