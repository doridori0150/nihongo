import { useEffect, useState } from 'react';
import { JP, Speak, WordRuby } from '../components/JP';
import { isGrammar, isPhrase, isWord, itemMeaning, itemTitle, type Grammar, type Phrase, type Roleplay, type Word } from '../lib/content';
import { addDays, formatKo, relativeKo, today } from '../lib/date';
import { plain } from '../lib/jtext';
import { Conversation } from './Conversation';
import { Quiz, WrongNote } from './Quiz';
import { addWrongAnswer, readWrongAnswers, wrongAnswersKey } from './wrongAnswers';
import type { QuizQuestion } from '../lib/quiz';

type Card = (Word | Grammar | Phrase) & { added: string };
type Category = 'vocab' | 'grammar' | 'phrases';
type Catalog = {
  vocab: (Word & { added: string })[];
  grammar: (Grammar & { added: string })[];
  phrases: (Phrase & { added: string })[];
  roleplays: Roleplay[];
};
type Tab = Category | 'quiz' | 'review' | 'talk' | 'wrong';
type Schedule = Record<string, { due: string; stage: number }>;

const tabs: { id: Tab; label: string }[] = [
  { id: 'vocab', label: '단어' },
  { id: 'grammar', label: '문법' },
  { id: 'phrases', label: '표현' },
  { id: 'quiz', label: '퀴즈' },
  { id: 'review', label: '복습' },
  { id: 'talk', label: '회화' },
];
const storageKey = 'nd.lite.review.v1';
const intervals = [1, 3, 7, 14, 28, 60];

function currentTab(): Tab {
  if (location.hash === '#wrong') return 'wrong';
  return tabs.find(({ id }) => `#${id}` === location.hash)?.id ?? 'vocab';
}

function readSchedule(): Schedule {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Schedule | null;
    return value && !Array.isArray(value) && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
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
  const [query, setQuery] = useState('');
  const search = query.trim().normalize('NFKC').toLowerCase();
  const filtered = cards.filter(card => [itemTitle(card), itemMeaning(card), card.theme, card.level,
    isWord(card) ? `${card.reading} ${card.note}` : isPhrase(card) ? `${plain(card.jp)} ${card.note}` : `${card.explanation} ${card.formation}`,
  ].some(text => text.normalize('NFKC').toLowerCase().includes(search)));
  const groups = new Map<string, Card[]>();
  for (const card of filtered) {
    const group = groups.get(card.added);
    if (group) group.push(card);
    else groups.set(card.added, [card]);
  }
  const label = tabs.find(entry => entry.id === tab)!;

  return (
    <>
      <div className="section-head">
        <div><h1>{label.label}</h1><p>{filtered.length}개{search && ` / 전체 ${cards.length}개`}</p></div>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} aria-label={`${label.label} 검색`} placeholder="일본어·읽기·뜻 검색" />
      </div>
      {!filtered.length && <div className="empty" role="status">검색 결과가 없습니다.</div>}
      {[...groups].map(([date, items]) => (
        <section key={date} aria-labelledby={`date-${date}`} className="batch">
          <h2 id={`date-${date}`} className="batch-title"><time dateTime={date}>{date.replaceAll('-', '.')}</time><span>{items.length}개</span></h2>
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
  const [schedule, setSchedule] = useState(readSchedule);
  const [wrongAnswers, setWrongAnswers] = useState(readWrongAnswers);
  const [wrongSaveError, setWrongSaveError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch('./catalog.json', { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<Catalog>;
    }).then(setCatalog).catch(error => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : String(error));
    });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    const navigate = () => { setTab(currentTab()); window.scrollTo(0, 0); };
    const sync = (event: StorageEvent) => {
      if (event.key === storageKey) setSchedule(readSchedule());
      if (event.key === wrongAnswersKey) setWrongAnswers(readWrongAnswers());
    };
    window.addEventListener('hashchange', navigate);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('hashchange', navigate); window.removeEventListener('storage', sync); };
  }, []);

  function save(next: Schedule) {
    setSchedule(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function toggle(id: string) {
    const next = { ...schedule };
    if (next[id]) delete next[id];
    else next[id] = { stage: -1, due: today() };
    save(next);
  }

  function rate(id: string, remembered: boolean) {
    const stage = remembered ? Math.min(schedule[id].stage + 1, intervals.length - 1) : 0;
    save({ ...schedule, [id]: { stage, due: addDays(today(), intervals[stage]) } });
  }

  function recordWrong(question: QuizQuestion, selected: number) {
    const next = addWrongAnswer(wrongSaveError ? wrongAnswers : readWrongAnswers(), question, selected);
    setWrongAnswers(next);
    try {
      localStorage.setItem(wrongAnswersKey, JSON.stringify(next));
      setWrongSaveError(false);
    } catch {
      setWrongSaveError(true);
    }
  }

  return <>
    <header className="site-header">
      <div className="frame">
        <a href="#vocab" className="brand"><span lang="ja">にほんご</span> Daily <span className="lite">Lite</span></a>
        <nav aria-label="학습 메뉴">{tabs.map(item => <a key={item.id} href={`#${item.id}`} aria-current={item.id === (tab === 'wrong' ? 'review' : tab) ? 'page' : undefined}>{item.label}</a>)}</nav>
      </div>
    </header>
    <main className="frame">
      {storageError && <div className="notice" role="alert">브라우저 저장소에 복습 기록을 저장할 수 없습니다.</div>}
      {wrongSaveError && <div className="notice" role="alert">오답을 브라우저에 저장할 수 없어 이 탭을 닫으면 새 기록이 사라집니다.</div>}
      {tab === 'wrong' ? <WrongNote entries={wrongAnswers} />
        : loadError ? <div className="empty" role="alert">자료를 불러오지 못했습니다. ({loadError}) <button type="button" className="button" onClick={() => { setLoadError(''); setRetry(retry + 1); }}>다시 시도</button></div>
        : !catalog ? <p className="empty" role="status">학습 자료 불러오는 중…</p>
        : tab === 'quiz' ? <Quiz catalog={catalog} onWrong={recordWrong} />
        : tab === 'review' ? <Review cards={[...catalog.vocab, ...catalog.grammar, ...catalog.phrases]} schedule={schedule} onToggle={toggle} onRate={rate} />
        : tab === 'talk' ? <Conversation phrases={catalog.phrases} roleplays={catalog.roleplays} />
        : <Listing key={tab} tab={tab} cards={catalog[tab]} schedule={schedule} onToggle={toggle} />}
    </main>
  </>;
}
