import { useEffect, useMemo, useRef, useState } from 'react';
import { JP, Speak, WordRuby } from '../components/JP';
import { isGrammar, isPhrase, isWord, itemMeaning, itemTitle, type Level } from '../lib/content';
import { addDays, today } from '../lib/date';
import { plain } from '../lib/jtext';
import type { QuizQuestion } from '../lib/quiz';
import { Basics } from './Basics';
import { Conversation } from './Conversation';
import { Kanji } from './Kanji';
import { indexKanji, kanjiHintsForWord, loadJoyo, type KanjiEntry } from './kanjiData';
import { Lesson } from './Lesson';
import { Notebook } from './Notebook';
import {
  buildLessonFromCards,
  buildTrackLesson,
  pickBundleCards,
  type BundleOption,
  type LessonPlan,
  type LessonTrack,
  type LiteCard,
  type LiteCatalog,
} from './lessonBuilder';
import { Quiz, ReviewHub } from './Quiz';
import { Shadowing } from './Shadowing';
import { Today } from './Today';
import {
  addMemo,
  deleteNote,
  importNotes,
  progressKey,
  rateMemo,
  rateNote,
  readProgress,
  recordLesson,
  removeMemo,
  saveNote,
  setMark,
  setNoteMastered,
  studyRecords,
  updateReview,
  updateWrong,
  type MarkKind,
  type Marks,
  type Progress,
  type Schedule,
  type StudiedMap,
} from './progress';
import { readToken, syncGist, tokenKey } from './gistSync';

type Category = 'vocab' | 'grammar' | 'phrases';
type Tab = 'today' | Category | 'kanji' | 'basics' | 'shadowing' | 'note' | 'quiz' | 'review' | 'talk';

const tabs: { id: Tab; label: string }[] = [
  { id: 'today', label: '오늘' },
  { id: 'vocab', label: '단어' },
  { id: 'grammar', label: '문법' },
  { id: 'phrases', label: '표현' },
  { id: 'kanji', label: '한자' },
  { id: 'basics', label: '기초' },
  { id: 'shadowing', label: '넷플릭스 쉐도잉' },
  { id: 'note', label: '필기' },
  { id: 'quiz', label: '퀴즈' },
  { id: 'review', label: '복습' },
  { id: 'talk', label: '회화' },
];
const intervals = [1, 3, 7, 14, 28, 60];

function currentTab(): Tab {
  if (location.hash === '#wrong' || location.hash === '#memo') return 'review';
  return tabs.find(({ id }) => `#${id}` === location.hash)?.id ?? 'today';
}

async function loadCatalog(signal?: AbortSignal): Promise<LiteCatalog> {
  const response = await fetch('./catalog.json', { signal: signal ?? AbortSignal.timeout(15000), cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<LiteCatalog>;
}

function title(card: LiteCard) {
  return isWord(card) ? <WordRuby word={card.word} reading={card.reading} /> : isPhrase(card) ? <JP text={card.jp} highlight={card.expression} /> : card.pattern;
}

function CardDetail({ card, kanjiMap }: { card: LiteCard; kanjiMap: Map<string, KanjiEntry> }) {
  if (isPhrase(card)) return <div className="card-detail"><p>{card.note}</p><div className="scene-text">{card.scene}</div><Speak jtext={card.jp} /></div>;
  const hints = isWord(card) && kanjiMap.size > 0 ? kanjiHintsForWord(card.word, kanjiMap) : [];
  return (
    <div className="card-detail">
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
      {isGrammar(card) && <p className="formation">{card.formation}</p>}
      <p>{isWord(card) ? card.note : card.explanation}</p>
      {card.examples.map(({ jp, ko, scene }, index) => (
        <div className="example" key={`${jp}-${index}`}>
          <div className="example-line"><div lang="ja"><JP text={jp} /></div><Speak jtext={jp} /></div>
          <div>{ko}</div>
          <div className="scene-text">{scene}</div>
        </div>
      ))}
    </div>
  );
}

type View = 'learning' | 'known' | 'basket' | 'all';
type Sort = 'date' | 'level-easy' | 'level-hard' | 'kana' | 'meaning' | 'theme';
const sortLabels: Record<Sort, string> = {
  date: '추가된 날짜별', 'level-easy': '급수 쉬운 순 (N3 → N1)', 'level-hard': '급수 어려운 순 (N1 → N3)',
  kana: '일본어 읽기 순 (あいう)', meaning: '뜻 가나다순', theme: '주제별',
};
const levelRank: Record<Level, number> = { N3: 0, N2: 1, N1: 2 };
const listingKey = 'nd.lite.listing.v1';

function readListing(): { view: View; sort: Sort } {
  try {
    const saved = JSON.parse(localStorage.getItem(listingKey) ?? '{}') as { view?: View; sort?: Sort };
    return { view: saved.view && saved.view in { learning: 1, known: 1, basket: 1, all: 1 } ? saved.view : 'learning', sort: saved.sort && saved.sort in sortLabels ? saved.sort : 'date' };
  } catch { return { view: 'learning', sort: 'date' }; }
}

const readingOf = (card: LiteCard) => isWord(card) ? card.reading : isPhrase(card) ? plain(card.jp) : card.pattern;

function Listing({ cards, tab, schedule, marks, studied, kanjiMap, onToggle, onMark, onStudyGroup }: {
  cards: LiteCard[]; tab: Category; schedule: Schedule; marks: Marks; studied: StudiedMap; kanjiMap: Map<string, KanjiEntry>;
  onToggle: (id: string) => void; onMark: (kind: MarkKind, id: string, on: boolean) => void;
  onStudyGroup: (groupLabel: string, groupCards: LiteCard[]) => void;
}) {
  const pageSize = 48;
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<Level | ''>('');
  const [source, setSource] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [{ view, sort }, setListing] = useState(readListing);
  const [hidden, setHidden] = useState<LiteCard | null>(null);
  const [hideMeaning, setHideMeaning] = useState(false);
  const [koFirst, setKoFirst] = useState(false);
  const [peeked, setPeeked] = useState<Set<string>>(() => new Set());
  const search = query.trim().normalize('NFKC').toLowerCase();
  const knownHere = cards.filter(card => marks.known.has(card.id)).length;
  const basketHere = cards.filter(card => marks.basket.has(card.id)).length;
  const filtered = cards.filter(card => (!level || card.level === level) &&
    (view === 'all' || (view === 'known' ? marks.known.has(card.id) : view === 'basket' ? marks.basket.has(card.id) : !marks.known.has(card.id))) &&
    (!source || (source === 'recent') === Boolean(card.added)) && [itemTitle(card), itemMeaning(card), card.theme, card.level,
    isWord(card) ? `${card.reading} ${card.note}` : isPhrase(card) ? `${plain(card.jp)} ${card.note}` : `${card.explanation} ${card.formation}`,
  ].some(text => text.normalize('NFKC').toLowerCase().includes(search)));
  const sorted = sort === 'date' ? filtered : [...filtered].sort((a, b) =>
    sort === 'level-easy' ? levelRank[a.level] - levelRank[b.level]
      : sort === 'level-hard' ? levelRank[b.level] - levelRank[a.level]
      : sort === 'kana' ? readingOf(a).localeCompare(readingOf(b), 'ja')
      : sort === 'meaning' ? itemMeaning(a).localeCompare(itemMeaning(b), 'ko')
      : a.theme.localeCompare(b.theme, 'ko') || readingOf(a).localeCompare(readingOf(b), 'ja'));
  const groupOf = (card: LiteCard) => sort === 'date' ? (card.added ?? '풀버전 자료') : sort === 'theme' ? card.theme
    : sort.startsWith('level') ? card.level : sortLabels[sort];
  const groups = new Map<string, LiteCard[]>();
  const allByGroup = new Map<string, LiteCard[]>();
  for (const card of sorted) {
    const key = groupOf(card);
    const list = allByGroup.get(key);
    if (list) list.push(card);
    else allByGroup.set(key, [card]);
  }
  for (const card of sorted.slice(0, limit)) {
    const key = groupOf(card);
    const group = groups.get(key);
    if (group) group.push(card);
    else groups.set(key, [card]);
  }
  const label = tabs.find(entry => entry.id === tab)!;

  function choose(next: { view?: View; sort?: Sort }) {
    const value = { view, sort, ...next };
    setListing(value);
    setLimit(pageSize);
    setHidden(null);
    try { localStorage.setItem(listingKey, JSON.stringify(value)); } catch { /* 이번 탭에서만 쓴다 */ }
  }

  function markKnown(card: LiteCard, on: boolean) {
    onMark('known', card.id, on);
    setHidden(on && view === 'learning' ? card : null);
  }

  function togglePeek(id: string) {
    setPeeked(current => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      <div className="section-head">
        <div><h1>{label.label}</h1><p>{filtered.length}개{(search || level || source || view !== 'learning') && ` / 전체 ${cards.length}개`}{knownHere > 0 && ` · 외워서 숨긴 카드 ${knownHere}개`}</p></div>
        <div className="actions review-actions">
          <button type="button" className="button" aria-pressed={hideMeaning} onClick={() => { setHideMeaning(!hideMeaning); setPeeked(new Set()); }}>
            {hideMeaning ? '뜻 보이기' : '뜻 가리기'}
          </button>
          {tab === 'phrases' && (
            <button type="button" className="button" aria-pressed={koFirst} onClick={() => { setKoFirst(!koFirst); setPeeked(new Set()); }}>
              {koFirst ? '일본어 먼저' : '한국어 먼저 (말하기)'}
            </button>
          )}
          {filtered.length > 0 && (
            <button type="button" className="button primary" onClick={() => onStudyGroup(`${label.label} 묶음`, filtered)}>
              이 목록 {Math.min(5, filtered.length)}개 학습
            </button>
          )}
        </div>
        <div className="listing-filters">
          <select aria-label={`${label.label} 보기`} value={view} onChange={event => choose({ view: event.target.value as View })}>
            <option value="learning">외우는 중 (숨긴 카드 빼고)</option>
            <option value="basket">퀴즈 바구니 ({basketHere})</option>
            <option value="known">외워서 숨긴 카드 ({knownHere})</option>
            <option value="all">전체 보기</option>
          </select>
          <select aria-label={`${label.label} 정렬`} value={sort} onChange={event => choose({ sort: event.target.value as Sort })}>
            {(Object.keys(sortLabels) as Sort[]).map(value => <option key={value} value={value}>{sortLabels[value]}</option>)}
          </select>
          <select aria-label={`${label.label} 자료 범위`} value={source} onChange={event => { setSource(event.target.value); setLimit(pageSize); }}>
            <option value="">전체 자료</option><option value="recent">추가한 자료</option><option value="full">풀버전 자료</option>
          </select>
          <select aria-label={`${label.label} 급수`} value={level} onChange={event => { setLevel(event.target.value as Level | ''); setLimit(pageSize); }}>
            <option value="">전체 급수</option>
            {(['N3', 'N2', 'N1'] as const).map(value => <option key={value}>{value}</option>)}
          </select>
          <input type="search" value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} aria-label={`${label.label} 검색`} placeholder="일본어·읽기·뜻 검색" />
        </div>
      </div>
      {hidden && <p className="sync-status" role="status">「{itemTitle(hidden)}」를 외운 카드로 숨겼습니다. <button type="button" className="button" onClick={() => markKnown(hidden, false)}>되돌리기</button></p>}
      {!filtered.length && <div className="empty" role="status">{view === 'known' ? '외워서 숨긴 카드가 없습니다.' : view === 'basket' ? '퀴즈 바구니가 비어 있습니다.' : '검색 결과가 없습니다.'}</div>}
      {[...groups].map(([group, items]) => {
        const fullGroup = allByGroup.get(group) ?? items;
        const displayGroup = /^\d{4}-\d{2}-\d{2}$/.test(group) ? group.replaceAll('-', '.') : group;
        return (
          <section key={group} aria-label={group} className="batch">
            <div className="batch-title">
              <h2>{/^\d{4}-\d{2}-\d{2}$/.test(group) ? <time dateTime={group}>{displayGroup}</time> : group} <span>{fullGroup.length}</span></h2>
              <button type="button" className="save" onClick={() => onStudyGroup(`${displayGroup} (${label.label})`, fullGroup)}>
                이 묶음 {Math.min(5, fullGroup.length)}개 학습
              </button>
            </div>
            <div className="cards">
              {items.map(card => {
                const inBasket = marks.basket.has(card.id);
                const known = marks.known.has(card.id);
                const doneCount = studied[card.id]?.count ?? 0;
                const isPeeked = peeked.has(card.id);
                const phraseKoFirst = tab === 'phrases' && koFirst && isPhrase(card);
                return <article className="study-card" key={card.id} data-level={card.level} data-known={known || undefined}>
                  <div className="card-meta">
                    <span>{card.level} · {card.theme}{doneCount > 0 && ` · 학습 ${doneCount}회`}{known && ' · 외움'}</span>
                    <button type="button" className="save" aria-pressed={Boolean(schedule[card.id])} onClick={() => onToggle(card.id)}>{schedule[card.id] ? '담음' : '복습 담기'}</button>
                  </div>
                  {phraseKoFirst ? (
                    <>
                      <p className="meaning ko-first-title">{card.ko}</p>
                      <div className="scene-text">{card.scene}</div>
                      {isPeeked ? (
                        <div className="example-line ko-first-reveal">
                          <h3 lang="ja" className="card-title">{title(card)}</h3>
                          <Speak jtext={card.jp} />
                        </div>
                      ) : (
                        <button type="button" className="masked-text" onClick={() => togglePeek(card.id)}>일본어 떠올린 뒤 눌러서 확인</button>
                      )}
                    </>
                  ) : (
                    <>
                      <h3 lang="ja" className="card-title">{title(card)}</h3>
                      {hideMeaning && !isPeeked ? (
                        <button type="button" className="masked-text" onClick={() => togglePeek(card.id)}>뜻 눌러서 확인</button>
                      ) : (
                        <p className="meaning" onClick={hideMeaning ? () => togglePeek(card.id) : undefined}>{itemMeaning(card)}</p>
                      )}
                    </>
                  )}
                  <details><summary>{isPhrase(card) ? '사용법 보기' : '예문·해설 보기'}</summary><CardDetail card={card} kanjiMap={kanjiMap} /></details>
                  <div className="card-marks">
                    <button type="button" className="save" aria-pressed={inBasket} onClick={() => onMark('basket', card.id, !inBasket)}>{inBasket ? '바구니에 있음' : '퀴즈 바구니'}</button>
                    <button type="button" className="save" aria-pressed={known} onClick={() => markKnown(card, !known)}>{known ? '외움 취소' : '외웠어요 · 숨기기'}</button>
                  </div>
                </article>;
              })}
            </div>
          </section>
        );
      })}
      {filtered.length > limit && <button type="button" className="button kanji-more" onClick={() => setLimit(limit + pageSize)}>더 보기 <span>({limit} / {filtered.length})</span></button>}
    </>
  );
}

type LessonRunner = {
  plan: LessonPlan;
  next?: () => LessonPlan;
};

export function App() {
  const [tab, setTab] = useState(currentTab);
  const [catalog, setCatalog] = useState<LiteCatalog>();
  const [kanjiEntries, setKanjiEntries] = useState<KanjiEntry[]>();
  const [loadError, setLoadError] = useState('');
  const [storageError, setStorageError] = useState(false);
  const [progress, setProgress] = useState(readProgress);
  const currentProgress = useRef(progress);
  const [token, setToken] = useState(readToken);
  const [tokenDraft, setTokenDraft] = useState('');
  const [updating, setUpdating] = useState(false);
  const activeUpdate = useRef(false);
  const [updateMessage, setUpdateMessage] = useState('');
  const [lesson, setLesson] = useState<LessonRunner | null>(null);
  const { schedule, wrongAnswers, memo, marks, studied, daily, notes } = studyRecords(progress);
  const kanjiMap = useMemo(() => (kanjiEntries ? indexKanji(kanjiEntries) : new Map<string, KanjiEntry>()), [kanjiEntries]);

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(controller.signal).then(setCatalog).catch(error => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : String(error));
    });
    loadJoyo().then(setKanjiEntries).catch(() => { /* 한자 탭에서 재시도 가능 */ });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const navigate = () => {
      setTab(currentTab());
      setLesson(null);
      window.scrollTo(0, 0);
    };
    const sync = (event: StorageEvent) => {
      if (event.key === progressKey) {
        currentProgress.current = readProgress();
        setProgress(currentProgress.current);
      }
      if (event.key === tokenKey) setToken(readToken());
    };
    window.addEventListener('hashchange', navigate);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('hashchange', navigate); window.removeEventListener('storage', sync); };
  }, []);

  function save(change: (current: Progress) => Progress) {
    let latest = currentProgress.current;
    try {
      if (!storageError && localStorage.getItem(progressKey)) latest = readProgress();
    } catch { /* Keep the in-memory copy. */ }
    const next = change(latest);
    currentProgress.current = next;
    setProgress(next);
    try {
      localStorage.setItem(progressKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function toggle(id: string) {
    save(current => updateReview(current, id, studyRecords(current).schedule[id] ? null : { stage: -1, due: today() }));
  }

  function rate(id: string, remembered: boolean) {
    const stage = remembered ? Math.min(schedule[id].stage + 1, intervals.length - 1) : 0;
    save(current => updateReview(current, id, { stage, due: addDays(today(), intervals[stage]) }));
  }

  function recordWrong(question: QuizQuestion, selected: number) {
    save(current => addMemo(updateWrong(current, question, selected), question, 'wrong'));
  }

  function recordGuess(question: QuizQuestion) {
    save(current => addMemo(current, question, 'guess'));
  }

  function startTrack(track: LessonTrack) {
    if (!catalog) return;
    const make = () => {
      const latest = studyRecords(currentProgress.current);
      return buildTrackLesson(catalog, track, latest.marks, latest.studied);
    };
    setLesson({ plan: make(), next: make });
    window.scrollTo(0, 0);
  }

  function startBundle(bundle: BundleOption) {
    if (!catalog) return;
    const make = () => {
      const latest = studyRecords(currentProgress.current);
      const cards = pickBundleCards(bundle.cards, latest.marks, latest.studied, 5);
      return buildLessonFromCards(cards, catalog, bundle.label, bundle.detail);
    };
    setLesson({ plan: make(), next: make });
    window.scrollTo(0, 0);
  }

  function startGroupLesson(groupLabel: string, groupCards: LiteCard[]) {
    if (!catalog || !groupCards.length) return;
    const make = () => {
      const latest = studyRecords(currentProgress.current);
      const cards = pickBundleCards(groupCards, latest.marks, latest.studied, 5);
      return buildLessonFromCards(cards, catalog, groupLabel, `${cards.length}개 표현·예문을 4단계로 익힙니다.`);
    };
    setLesson({ plan: make(), next: groupCards.length > 5 ? make : undefined });
    window.scrollTo(0, 0);
  }

  async function refresh(connection = token) {
    if (activeUpdate.current) return;
    activeUpdate.current = true;
    setUpdating(true);
    setUpdateMessage('');
    if (connection) save(current => current);
    const synchronize = async () => {
      const peers = await syncGist(connection, () => currentProgress.current);
      save(current => ({ ...current, peers }));
    };
    try {
      const [data, synced] = await Promise.allSettled([
        loadCatalog(),
        connection ? (navigator.locks ? navigator.locks.request('nihongo-lite-sync', synchronize) : synchronize()) : Promise.resolve(),
      ]);
      if (data.status === 'fulfilled') { setCatalog(data.value); setLoadError(''); }
      setUpdateMessage([
        data.status === 'fulfilled' ? '최신 학습 자료를 받았습니다.' : '최신 학습 자료를 받지 못했습니다.',
        synced.status === 'rejected' ? (synced.reason instanceof Error ? synced.reason.message : '학습 기록을 동기화하지 못했습니다.')
          : connection ? '복습·학습 기록을 동기화했습니다.' : '기기 간 동기화는 GitHub 연결 후 사용할 수 있습니다.',
      ].join(' '));
    } finally {
      activeUpdate.current = false;
      setUpdating(false);
    }
  }

  function connect() {
    const next = tokenDraft.trim();
    if (!next) return;
    try { localStorage.setItem(tokenKey, next); }
    catch { setUpdateMessage('토큰을 브라우저에 저장할 수 없습니다.'); return; }
    setToken(next);
    setTokenDraft('');
    void refresh(next);
  }

  const allCards = catalog ? [...catalog.vocab, ...catalog.grammar, ...catalog.phrases] : [];

  return <>
    <header className="site-header">
      <div className="frame">
        <a href="#today" className="brand" onClick={() => setLesson(null)}><span lang="ja">にほんご</span> Daily <span className="lite">Lite</span></a>
        <nav aria-label="학습 메뉴">
          {tabs.map(item => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={!lesson && item.id === tab ? 'page' : undefined}
              onClick={() => setLesson(null)}
            >
              {item.label}
            </a>
          ))}
        </nav>
        <button type="button" className="button refresh-button" disabled={updating} onClick={() => void refresh()}>{updating ? '최신화 중…' : '최신화하기'}</button>
      </div>
    </header>
    <main className="frame">
      {!lesson && (
        <details className="sync-settings">
          <summary>{token ? '기기 간 동기화 설정 · 토큰 등록됨' : '기기 간 동기화 연결'}</summary>
          <p>각 기기에서 같은 GitHub 계정의 Gist 권한 토큰을 등록하세요. 최신화할 때 복습·학습 기록을 Secret Gist로 주고받습니다. Gist 주소를 아는 사람은 기록을 읽을 수 있습니다.</p>
          <p><a href="https://github.com/settings/tokens/new?scopes=gist&description=Daily%20Nihongo%20Lite" target="_blank" rel="noreferrer">GitHub에서 Gist 토큰 만들기</a></p>
          <form onSubmit={event => { event.preventDefault(); connect(); }}>
            <label htmlFor="lite-gist-token">GitHub 토큰 (gist 권한)</label>
            <input id="lite-gist-token" type="password" autoComplete="off" value={tokenDraft} onChange={event => setTokenDraft(event.target.value)} />
            <button type="submit" className="button" disabled={!tokenDraft.trim() || updating}>{token ? '토큰 바꾸기' : '연결하고 최신화'}</button>
          </form>
        </details>
      )}
      {updateMessage && <p className="sync-status" role="status">{updateMessage}</p>}
      {storageError && <div className="notice" role="alert">브라우저에 새 복습·오답 기록을 저장할 수 없습니다.</div>}

      {lesson ? (
        <Lesson
          key={lesson.plan.id}
          plan={lesson.plan}
          onWrong={recordWrong}
          onGuess={recordGuess}
          onMarkKnown={id => save(current => setMark(current, 'known', id, true))}
          onComplete={cardIds => save(current => recordLesson(current, cardIds, today()))}
          onNextSet={lesson.next ? () => { setLesson({ plan: lesson.next!(), next: lesson.next }); window.scrollTo(0, 0); } : undefined}
          onExit={() => setLesson(null)}
        />
      ) : tab === 'basics' ? (
        <Basics onWrong={recordWrong} onGuess={recordGuess} />
      ) : tab === 'shadowing' ? (
        <Shadowing kanjiMap={kanjiMap} onWrong={recordWrong} onGuess={recordGuess} />
      ) : tab === 'note' ? (
        <Notebook
          notes={notes}
          catalog={catalog}
          schedule={schedule}
          marks={marks}
          onSave={note => save(current => saveNote(current, note))}
          onDelete={id => save(current => deleteNote(current, id))}
          onRate={(id, passed) => save(current => rateNote(current, id, passed))}
          onToggleMastered={(id, mastered) => save(current => setNoteMastered(current, id, mastered))}
          onImport={incoming => save(current => importNotes(current, incoming))}
        />
      ) : tab === 'review' ? (
        <ReviewHub
          entries={memo}
          wrongAnswers={wrongAnswers}
          cards={allCards}
          kanjiMap={kanjiMap}
          schedule={schedule}
          onRateMemo={(key, result) => save(current => rateMemo(current, key, result))}
          onRemoveMemo={key => save(current => removeMemo(current, key))}
          onToggleCard={toggle}
          onRateCard={rate}
        />
      ) : loadError ? (
        <div className="empty" role="alert">자료를 불러오지 못했습니다. ({loadError}) <button type="button" className="button" onClick={() => void refresh()} disabled={updating}>다시 시도</button></div>
      ) : !catalog ? (
        <p className="empty" role="status">학습 자료 불러오는 중…</p>
      ) : tab === 'today' ? (
        <Today
          catalog={catalog}
          memo={memo}
          schedule={schedule}
          marks={marks}
          studied={studied}
          daily={daily}
          onStartTrack={startTrack}
          onStartBundle={startBundle}
          onOpenReview={() => { location.hash = '#review'; setTab('review'); }}
        />
      ) : tab === 'kanji' ? (
        <Kanji vocab={catalog.vocab} entries={kanjiEntries} onWrong={recordWrong} onGuess={recordGuess} />
      ) : tab === 'quiz' ? (
        <Quiz catalog={catalog} kanjiEntries={kanjiEntries} marks={marks} onWrong={recordWrong} onGuess={recordGuess} />
      ) : tab === 'talk' ? (
        <Conversation phrases={catalog.phrases} situations={catalog.situations} opinions={catalog.opinions} roleplays={catalog.roleplays} />
      ) : (
        <Listing
          key={tab}
          tab={tab}
          cards={catalog[tab]}
          schedule={schedule}
          marks={marks}
          studied={studied}
          kanjiMap={kanjiMap}
          onToggle={toggle}
          onMark={(kind, id, on) => save(current => setMark(current, kind, id, on))}
          onStudyGroup={startGroupLesson}
        />
      )}
    </main>
  </>;
}
