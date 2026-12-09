import { useEffect, useRef, useState } from 'react';
import { JP, Speak, WordRuby } from '../components/JP';
import { isGrammar, isPhrase, isWord, itemMeaning, itemTitle, type Grammar, type Level, type Opinion, type Phrase, type Roleplay, type Situation, type Word } from '../lib/content';
import { addDays, formatKo, relativeKo, today } from '../lib/date';
import { plain } from '../lib/jtext';
import { Conversation } from './Conversation';
import { Kanji } from './Kanji';
import { Quiz, WrongNote } from './Quiz';
import type { QuizQuestion } from '../lib/quiz';
import { progressKey, readProgress, studyRecords, updateReview, updateWrong, type Progress, type Schedule } from './progress';
import { readToken, syncGist, tokenKey } from './gistSync';

type Card = (Word | Grammar | Phrase) & { added: string | null };
type Category = 'vocab' | 'grammar' | 'phrases';
type Catalog = {
  vocab: (Word & { added: string | null })[];
  grammar: (Grammar & { added: string | null })[];
  phrases: (Phrase & { added: string | null })[];
  situations: Situation[];
  opinions: Opinion[];
  roleplays: Roleplay[];
};
type Tab = Category | 'kanji' | 'quiz' | 'review' | 'talk' | 'wrong';

const tabs: { id: Tab; label: string }[] = [
  { id: 'vocab', label: '단어' },
  { id: 'grammar', label: '문법' },
  { id: 'phrases', label: '표현' },
  { id: 'kanji', label: '한자' },
  { id: 'quiz', label: '퀴즈' },
  { id: 'review', label: '복습' },
  { id: 'talk', label: '회화' },
];
const intervals = [1, 3, 7, 14, 28, 60];

function currentTab(): Tab {
  if (location.hash === '#wrong') return 'wrong';
  return tabs.find(({ id }) => `#${id}` === location.hash)?.id ?? 'vocab';
}

async function loadCatalog(signal?: AbortSignal): Promise<Catalog> {
  const response = await fetch('./catalog.json', { signal: signal ?? AbortSignal.timeout(15000), cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<Catalog>;
}

function title(card: Card) {
  return isWord(card) ? <WordRuby word={card.word} reading={card.reading} /> : isPhrase(card) ? <JP text={card.jp} highlight={card.expression} /> : card.pattern;
}

function CardDetail({ card }: { card: Card }) {
  if (isPhrase(card)) return <div className="card-detail"><p>{card.note}</p><div className="scene-text">{card.scene}</div><Speak jtext={card.jp} /></div>;
  return (
    <div className="card-detail">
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

function Listing({ cards, tab, schedule, onToggle }: { cards: Card[]; tab: Category; schedule: Schedule; onToggle: (id: string) => void }) {
  const pageSize = 48;
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<Level | ''>('');
  const [source, setSource] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const search = query.trim().normalize('NFKC').toLowerCase();
  const filtered = cards.filter(card => (!level || card.level === level) &&
    (!source || (source === 'recent') === Boolean(card.added)) && [itemTitle(card), itemMeaning(card), card.theme, card.level,
    isWord(card) ? `${card.reading} ${card.note}` : isPhrase(card) ? `${plain(card.jp)} ${card.note}` : `${card.explanation} ${card.formation}`,
  ].some(text => text.normalize('NFKC').toLowerCase().includes(search)));
  const groups = new Map<string | null, Card[]>();
  for (const card of filtered.slice(0, limit)) {
    const group = groups.get(card.added);
    if (group) group.push(card);
    else groups.set(card.added, [card]);
  }
  const label = tabs.find(entry => entry.id === tab)!;

  return (
    <>
      <div className="section-head">
        <div><h1>{label.label}</h1><p>{filtered.length}개{(search || level || source) && ` / 전체 ${cards.length}개`}</p></div>
        <div className="listing-filters">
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
      {!filtered.length && <div className="empty" role="status">검색 결과가 없습니다.</div>}
      {[...groups].map(([date, items]) => (
        <section key={date} aria-labelledby={`date-${date}`} className="batch">
          <h2 id={`date-${date}`} className="batch-title">{date ? <time dateTime={date}>{date.replaceAll('-', '.')}</time> : '풀버전 자료'}</h2>
          <div className="cards">
            {items.map(card => (
              <article className="study-card" key={card.id}>
                <div className="card-meta"><span>{card.level} · {card.theme}</span><button type="button" className="save" aria-pressed={Boolean(schedule[card.id])} onClick={() => onToggle(card.id)}>{schedule[card.id] ? '담음' : '복습 담기'}</button></div>
                <h3 lang="ja" className="card-title">{title(card)}</h3>
                <p className="meaning">{itemMeaning(card)}</p>
                <details><summary>{isPhrase(card) ? '사용법 보기' : '예문·해설 보기'}</summary><CardDetail card={card} /></details>
              </article>
            ))}
          </div>
        </section>
      ))}
      {filtered.length > limit && <button type="button" className="button kanji-more" onClick={() => setLimit(limit + pageSize)}>더 보기 <span>({limit} / {filtered.length})</span></button>}
    </>
  );
}

function Flashcard({ card, onRate }: { card: Card; onRate: (remembered: boolean) => void }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="practice-panel flashcard">
      <span className="scene-text">{card.level} · {card.theme}</span>
      <h2 lang="ja">{isPhrase(card) ? plain(card.jp) : itemTitle(card)}</h2>
      {revealed ? <>
        {isWord(card) && <p className="reading" lang="ja">{card.reading}</p>}
        <p>{itemMeaning(card)}</p><CardDetail card={card} />
        <div className="actions"><button type="button" className="button" onClick={() => onRate(false)}>다시 보기</button><button type="button" className="button primary" onClick={() => onRate(true)}>기억남</button></div>
      </> : <button type="button" className="button primary" onClick={() => setRevealed(true)}>정답 보기</button>}
    </div>
  );
}

function Review({ cards, schedule, onToggle, onRate }: { cards: Card[]; schedule: Schedule; onToggle: (id: string) => void; onRate: (id: string, remembered: boolean) => void }) {
  const [practice, setPractice] = useState(false);
  const saved = cards.filter(card => schedule[card.id]).sort((a, b) => schedule[a.id].due.localeCompare(schedule[b.id].due));
  const due = saved.filter(card => schedule[card.id].due <= today());
  const next = due[0];

  return (
    <>
      <div className="section-head"><div><h1>복습</h1><p>오늘 {due.length}개 · 담은 카드 {saved.length}개</p></div>
        <div className="actions review-actions"><a className="button" href="#wrong">오답 노트</a>
          {next && <button type="button" className="button primary" onClick={() => setPractice(!practice)}>{practice ? '카드 목록' : '오늘 복습하기'}</button>}
        </div>
      </div>
      {!saved.length && <div className="empty">단어·문법·표현에서 ‘복습 담기’를 누르면 여기에 모입니다.</div>}
      {practice && next && <Flashcard key={next.id} card={next} onRate={remembered => onRate(next.id, remembered)} />}
      {practice && !next && <p className="empty" role="status">오늘 복습을 마쳤습니다.</p>}
      {(!practice || !next) && saved.length > 0 && (
        <ul className="saved-list">{saved.map(card => <li key={card.id}>
          <div><b lang="ja">{itemTitle(card)}</b><div className="scene-text">{relativeKo(schedule[card.id].due)} · {formatKo(schedule[card.id].due)}</div></div>
          <button type="button" className="button" onClick={() => onToggle(card.id)} aria-label={`${itemTitle(card)} 복습에서 빼기`}>빼기</button>
        </li>)}</ul>
      )}
    </>
  );
}

export function App() {
  const [tab, setTab] = useState(currentTab);
  const [catalog, setCatalog] = useState<Catalog>();
  const [loadError, setLoadError] = useState('');
  const [storageError, setStorageError] = useState(false);
  const [progress, setProgress] = useState(readProgress);
  const currentProgress = useRef(progress);
  const [token, setToken] = useState(readToken);
  const [tokenDraft, setTokenDraft] = useState('');
  const [updating, setUpdating] = useState(false);
  const activeUpdate = useRef(false);
  const [updateMessage, setUpdateMessage] = useState('');
  const { schedule, wrongAnswers } = studyRecords(progress);

  useEffect(() => {
    const controller = new AbortController();
    loadCatalog(controller.signal).then(setCatalog).catch(error => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : String(error));
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const navigate = () => { setTab(currentTab()); window.scrollTo(0, 0); };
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
    save(current => updateWrong(current, question, selected));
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
          : connection ? '복습·오답 기록을 동기화했습니다.' : '기기 간 동기화는 GitHub 연결 후 사용할 수 있습니다.',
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

  return <>
    <header className="site-header">
      <div className="frame">
        <a href="#vocab" className="brand"><span lang="ja">にほんご</span> Daily <span className="lite">Lite</span></a>
        <nav aria-label="학습 메뉴">{tabs.map(item => <a key={item.id} href={`#${item.id}`} aria-current={item.id === (tab === 'wrong' ? 'review' : tab) ? 'page' : undefined}>{item.label}</a>)}</nav>
        <button type="button" className="button refresh-button" disabled={updating} onClick={() => void refresh()}>{updating ? '최신화 중…' : '최신화하기'}</button>
      </div>
    </header>
    <main className="frame">
      <details className="sync-settings">
        <summary>{token ? '기기 간 동기화 설정 · 토큰 등록됨' : '기기 간 동기화 연결'}</summary>
        <p>각 기기에서 같은 GitHub 계정의 Gist 권한 토큰을 등록하세요. 최신화할 때 복습·오답 기록을 Secret Gist로 주고받습니다. Gist 주소를 아는 사람은 기록을 읽을 수 있습니다.</p>
        <p><a href="https://github.com/settings/tokens/new?scopes=gist&description=Daily%20Nihongo%20Lite" target="_blank" rel="noreferrer">GitHub에서 Gist 토큰 만들기</a></p>
        <form onSubmit={event => { event.preventDefault(); connect(); }}>
          <label htmlFor="lite-gist-token">GitHub 토큰 (gist 권한)</label>
          <input id="lite-gist-token" type="password" autoComplete="off" value={tokenDraft} onChange={event => setTokenDraft(event.target.value)} />
          <button type="submit" className="button" disabled={!tokenDraft.trim() || updating}>{token ? '토큰 바꾸기' : '연결하고 최신화'}</button>
        </form>
      </details>
      {updateMessage && <p className="sync-status" role="status">{updateMessage}</p>}
      {storageError && <div className="notice" role="alert">브라우저에 새 복습·오답 기록을 저장할 수 없습니다.</div>}
      {tab === 'wrong' ? <WrongNote entries={wrongAnswers} />
        : loadError ? <div className="empty" role="alert">자료를 불러오지 못했습니다. ({loadError}) <button type="button" className="button" onClick={() => void refresh()} disabled={updating}>다시 시도</button></div>
        : !catalog ? <p className="empty" role="status">학습 자료 불러오는 중…</p>
        : tab === 'kanji' ? <Kanji vocab={catalog.vocab} />
        : tab === 'quiz' ? <Quiz catalog={catalog} onWrong={recordWrong} />
        : tab === 'review' ? <Review cards={[...catalog.vocab, ...catalog.grammar, ...catalog.phrases]} schedule={schedule} onToggle={toggle} onRate={rate} />
        : tab === 'talk' ? <Conversation phrases={catalog.phrases} situations={catalog.situations} opinions={catalog.opinions} roleplays={catalog.roleplays} />
        : <Listing key={tab} tab={tab} cards={catalog[tab]} schedule={schedule} onToggle={toggle} />}
    </main>
  </>;
}
