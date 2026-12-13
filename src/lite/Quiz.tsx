import { useMemo, useRef, useState } from 'react';
import { JP, Speak, Tokens, WordRuby } from '../components/JP';
import { isGrammar, isPhrase, isWord, itemMeaning, itemTitle } from '../lib/content';
import { plain, splitAtRange } from '../lib/jtext';
import { answerText, buildStudyQuiz, type QuizQuestion } from '../lib/quiz';
import { formatKo, relativeKo, today } from '../lib/date';
import { buildWordsByKanji, kanjiCharFromId, kanjiLookup, type KanjiEntry } from './kanjiData';
import { KanjiQuiz } from './KanjiQuiz';
import { cardNote, type LiteCard, type LiteCatalog } from './lessonBuilder';
import { memoInterval, memoStageLabel, reshuffled, type MemoEntry, type MemoReason } from './memo';
import type { Marks, Schedule } from './progress';
import type { WrongAnswer } from './wrongAnswers';

const category = (id: string) =>
  id.startsWith('w:') ? '단어'
    : id.startsWith('g:') ? '문법'
    : id.startsWith('k:') ? '한자'
    : id.startsWith('b:') ? '기초'
    : '표현';

function QuestionText({ question, answered }: { question: QuizQuestion; answered: boolean }) {
  if (question.kind === 'choice') {
    if (question.prompt.jp) {
      return (
        <div className="example-line">
          <div className="quiz-prompt" lang="ja"><JP text={question.prompt.jp} /></div>
          <Speak jtext={question.prompt.jp} />
        </div>
      );
    }
    if (question.prompt.word) {
      return (
        <div className={`quiz-prompt${question.itemId.startsWith('k:') ? ' kanji-quiz-glyph' : ''}`} lang="ja">
          <WordRuby word={question.prompt.word} reading={question.prompt.reading} />
        </div>
      );
    }
    if (question.prompt.ko) {
      return <div className="kanji-quiz-ko">{question.prompt.ko}</div>;
    }
    return <div className="quiz-prompt" lang="ja"><span>{question.prompt.text}</span></div>;
  }

  const start = plain(question.jp).indexOf(question.target);
  const { before, inside, after } = splitAtRange(question.jp, start, start + question.target.length);
  return <>
    <div className="example-line">
      <div className="quiz-prompt" lang="ja"><Tokens toks={before} />{answered
        ? <span className="hl"><Tokens toks={inside} /></span>
        : <span className="quiz-blank" aria-label="빈칸">＿＿＿</span>}
        <Tokens toks={after} />
      </div>
      {answered && <Speak jtext={question.jp} />}
    </div>
    <p className="quiz-translation">{question.ko}</p>
  </>;
}

export function Quiz({ catalog, kanjiEntries, marks, onWrong, onGuess }: {
  catalog: LiteCatalog;
  kanjiEntries?: KanjiEntry[];
  marks: Marks;
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
}) {
  const [guessed, setGuessed] = useState<Set<number>>(new Set());
  const [basketOnly, setBasketOnly] = useState(false);
  const [style, setStyle] = useState<'sentence' | 'balanced' | 'kanji'>('sentence');
  const cardById = useMemo(
    () => new Map<string, LiteCard>([...catalog.vocab, ...catalog.grammar, ...catalog.phrases].map(card => [card.id, card])),
    [catalog],
  );
  const wordsByKanji = useMemo(() => buildWordsByKanji(catalog.vocab), [catalog.vocab]);
  const build = (only = basketOnly, nextStyle: 'sentence' | 'balanced' = style === 'kanji' ? 'sentence' : style) =>
    buildStudyQuiz(catalog, { basket: marks.basket, exclude: marks.known, basketOnly: only && marks.basket.size > 0, style: nextStyle });
  const [questions, setQuestions] = useState(() => build(false, 'sentence'));
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastAnswered = useRef(-1);
  const question = questions[index];
  const selected = answers[index];
  const score = questions.reduce((total, item, i) => total + Number(item.answer === answers[i]), 0);
  const currentCard = question ? cardById.get(question.itemId) : undefined;

  function restart(only = basketOnly, nextStyle: 'sentence' | 'balanced' = style === 'kanji' ? 'sentence' : style) {
    lastAnswered.current = -1;
    setQuestions(build(only, nextStyle));
    setAnswers([]);
    setGuessed(new Set());
    setIndex(0);
    heading.current?.focus();
  }

  function pick(choice: number) {
    if (!question || lastAnswered.current === index) return;
    lastAnswered.current = index;
    setAnswers(current => [...current, choice]);
    if (choice !== question.answer) onWrong(question, choice);
  }

  if (style === 'kanji') {
    return (
      <>
        <div className="actions mode-picker quiz-scope" aria-label="퀴즈 종류">
          <button type="button" className="button" aria-pressed={false} onClick={() => { setStyle('sentence'); restart(basketOnly, 'sentence'); }}>표현·예문 중심</button>
          <button type="button" className="button" aria-pressed={false} onClick={() => { setStyle('balanced'); restart(basketOnly, 'balanced'); }}>단어·문법·표현 균형</button>
          <button type="button" className="button" aria-pressed={true}>한자 랜덤 퀴즈</button>
        </div>
        {kanjiEntries ? (
          <KanjiQuiz entries={kanjiEntries} wordsByKanji={wordsByKanji} onWrong={onWrong} onGuess={onGuess} />
        ) : (
          <p className="empty" role="status">한자 목록 불러오는 중…</p>
        )}
      </>
    );
  }

  return <>
    <div className="section-head"><div><h1 ref={heading} tabIndex={-1}>퀴즈</h1>{question && <p aria-live="polite">{index + 1} / {questions.length}문제</p>}</div><a className="button" href="#review">복습 노트</a></div>
    <div className="actions mode-picker quiz-scope" aria-label="출제 방식">
      <button type="button" className="button" aria-pressed={style === 'sentence'} onClick={() => { setStyle('sentence'); restart(basketOnly, 'sentence'); }}>표현·예문 중심</button>
      <button type="button" className="button" aria-pressed={style === 'balanced'} onClick={() => { setStyle('balanced'); restart(basketOnly, 'balanced'); }}>단어·문법·표현 균형</button>
      <button type="button" className="button" aria-pressed={false} onClick={() => setStyle('kanji')}>한자 랜덤 퀴즈</button>
      <button type="button" className="button" aria-pressed={!basketOnly} onClick={() => { setBasketOnly(false); restart(false, style); }}>전체에서 섞기</button>
      <button type="button" className="button" aria-pressed={basketOnly} disabled={!marks.basket.size} onClick={() => { setBasketOnly(true); restart(true, style); }}>퀴즈 바구니만 ({marks.basket.size})</button>
      <span className="scene-text">{marks.basket.size ? `바구니 카드를 먼저 냅니다.` : '단어·문법·표현 카드에서 「퀴즈 바구니」를 누르면 먼저 나옵니다.'}{marks.known.size ? ` 외운 카드 ${marks.known.size}장은 무작위 출제에서 뺍니다.` : ''}</span>
    </div>
    {question ? <section className="practice-panel" aria-labelledby="quiz-question">
      <div className="scene-text">{category(question.itemId)}{currentCard ? ` · ${currentCard.level} · ${currentCard.theme}` : ''}</div>
      <h2 id="quiz-question">{question.title}</h2>
      <QuestionText question={question} answered={selected !== undefined} />
      <div className="quiz-options" role="group" aria-label="답변 선택">
        {question.options.map((option, i) => {
          const text = typeof option === 'string' ? option : option.text;
          const status = selected === undefined ? undefined : i === question.answer ? 'correct' : i === selected ? 'wrong' : undefined;
          return <button type="button" className="button quiz-option" key={i} data-result={status} lang={typeof option === 'string' || option.jp ? 'ja' : 'ko'}
            aria-disabled={selected !== undefined} onClick={() => pick(i)}>{i + 1}. {text}</button>;
        })}
      </div>
      {selected !== undefined && <div className="quiz-feedback">
        <p role="status">{selected === question.answer ? '정답입니다.' : <>오답입니다. 정답은 <strong lang={question.kind === 'cloze' ? 'ja' : 'ko'}>{answerText(question)}</strong>입니다. 복습 노트에 담았습니다.</>}</p>
        {currentCard && <p className="card-detail">{cardNote(currentCard)}</p>}
        <div className="actions">
          {selected === question.answer && <button type="button" className="button" aria-pressed={guessed.has(index)} disabled={guessed.has(index)}
            onClick={() => { setGuessed(new Set(guessed).add(index)); onGuess(question); }}>{guessed.has(index) ? '복습 노트에 담음' : '찍었어요 · 복습 노트에 담기'}</button>}
          <button type="button" className="button primary" onClick={() => { setIndex(index + 1); heading.current?.focus(); }}>{index + 1 === questions.length ? '결과 보기' : '다음 문제'}</button>
        </div>
      </div>}
    </section> : <section className="practice-panel" aria-labelledby="quiz-result">
      <h2 id="quiz-result" role="status">{questions.length ? `${questions.length}문제 중 ${score}문제 정답` : '출제할 학습 카드가 없습니다.'}</h2>
      {questions.length > 0 && <>
        <button type="button" className="button primary" onClick={() => restart()}>새 퀴즈 풀기</button>
        <ol className="quiz-results">{questions.map((item, i) => <li key={item.itemId}>
          <strong>{category(item.itemId)} · {answers[i] === item.answer ? '정답' : '오답'}</strong>
          <QuestionText question={item} answered />
          {item.kind === 'choice' && <p>정답 · {answerText(item)}</p>}
        </li>)}</ol>
      </>}
    </section>}
  </>;
}

type MemoResult = 'pass' | MemoReason;

function KanjiNote({ entry }: { entry: KanjiEntry }) {
  return (
    <p className="card-detail">
      <strong lang="ja">{entry[0]}</strong> {entry[3]}
      {entry[1].length > 0 && <> · 음독 <span lang="ja">{entry[1].join('·')}</span></>}
      {entry[2].length > 0 && <> · 훈독 <span lang="ja">{entry[2].join('·')}</span></>}
    </p>
  );
}

function MemoDrill({ entries, cardById, kanjiMap, onRate, onDone }: {
  entries: MemoEntry[];
  cardById: Map<string, LiteCard>;
  kanjiMap: Map<string, KanjiEntry>;
  onRate: (key: string, result: MemoResult) => void;
  onDone: () => void;
}) {
  const [questions] = useState(() => entries.map(entry => ({ entry, question: reshuffled(entry.question) })));
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number>();
  const [guessed, setGuessed] = useState(false);
  const [results, setResults] = useState<MemoResult[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const current = questions[index];

  function pick(choice: number) {
    if (!current || selected !== undefined) return;
    setSelected(choice);
    if (choice !== current.question.answer) {
      onRate(current.entry.key, 'wrong');
      setResults([...results, 'wrong']);
    }
  }

  function next() {
    if (!current) return;
    if (selected === current.question.answer) {
      const result: MemoResult = guessed ? 'guess' : 'pass';
      onRate(current.entry.key, result);
      setResults([...results, result]);
    }
    setIndex(index + 1);
    setSelected(undefined);
    setGuessed(false);
    heading.current?.focus();
  }

  if (!current) {
    const passed = results.filter(result => result === 'pass').length;
    return <section className="practice-panel" aria-labelledby="memo-result">
      <h2 id="memo-result" ref={heading} tabIndex={-1} role="status">{questions.length}문제 중 {passed}문제 통과</h2>
      <p>통과한 문제는 다음 단계로 올라갔고, 틀리거나 찍은 문제는 1단계(내일)로 돌아갔습니다.</p>
      <button type="button" className="button primary" onClick={onDone}>복습 노트로 돌아가기</button>
    </section>;
  }

  const { entry, question } = current;
  const card = cardById.get(question.itemId);
  const kanjiChar = kanjiCharFromId(question.itemId);
  const kanjiEntry = kanjiChar ? kanjiMap.get(kanjiLookup(kanjiChar)) : undefined;
  const correct = selected === question.answer;
  const nextStage = entry.stage >= 3 ? '외운 문제로 넘어갑니다' : `${entry.stage + 1}단계로 올라가 ${memoInterval[(entry.stage + 1) as 2 | 3]}일 뒤에 다시 나옵니다`;
  return <section className="practice-panel" aria-labelledby="memo-question">
    <div className="scene-text">{index + 1} / {questions.length} · {category(question.itemId)} · {memoStageLabel[entry.stage]}</div>
    <h2 id="memo-question" ref={heading} tabIndex={-1}>{question.title}</h2>
    <QuestionText question={question} answered={selected !== undefined} />
    <div className="quiz-options" role="group" aria-label="답변 선택">
      {question.options.map((option, i) => {
        const text = typeof option === 'string' ? option : option.text;
        const status = selected === undefined ? undefined : i === question.answer ? 'correct' : i === selected ? 'wrong' : undefined;
        return <button type="button" className="button quiz-option" key={i} data-result={status} lang={typeof option === 'string' || option.jp ? 'ja' : 'ko'}
          aria-disabled={selected !== undefined} onClick={() => pick(i)}>{i + 1}. {text}</button>;
      })}
    </div>
    {selected !== undefined && <div className="quiz-feedback">
      <p role="status">{correct
        ? guessed ? '찍은 문제로 표시했습니다. 1단계(내일)로 돌아갑니다.' : `정답입니다. ${nextStage}.`
        : <>오답입니다. 정답은 <strong lang={question.kind === 'cloze' ? 'ja' : 'ko'}>{answerText(question)}</strong>입니다. 1단계(내일)로 돌아갑니다.</>}</p>
      {card && <p className="card-detail">{cardNote(card)}</p>}
      {kanjiEntry && <KanjiNote entry={kanjiEntry} />}
      <div className="actions">
        {correct && <button type="button" className="button" aria-pressed={guessed} onClick={() => setGuessed(!guessed)}>{guessed ? '찍었음 취소' : '찍었어요'}</button>}
        <button type="button" className="button primary" onClick={next}>{index + 1 === questions.length ? '결과 보기' : '다음 문제'}</button>
      </div>
    </div>}
  </section>;
}

function SavedFlashcard({ card, onRate }: { card: LiteCard; onRate: (remembered: boolean) => void }) {
  const [revealed, setRevealed] = useState(false);
  return (
    <div className="practice-panel flashcard">
      <span className="scene-text">{card.level} · {card.theme}</span>
      <h2 lang="ja">{isPhrase(card) ? plain(card.jp) : itemTitle(card)}</h2>
      {revealed ? (
        <>
          {isWord(card) && <p className="reading" lang="ja">{card.reading}</p>}
          <p>{itemMeaning(card)}</p>
          <div className="card-detail">
            {isGrammar(card) && <p className="formation">{card.formation}</p>}
            <p>{cardNote(card)}</p>
            {isPhrase(card) ? (
              <div className="example-line"><div lang="ja"><JP text={card.jp} highlight={card.expression} /></div><Speak jtext={card.jp} /></div>
            ) : (
              card.examples.slice(0, 1).map((ex, i) => (
                <div className="example" key={i}>
                  <div className="example-line"><div lang="ja"><JP text={ex.jp} /></div><Speak jtext={ex.jp} /></div>
                  <div>{ex.ko}</div>
                </div>
              ))
            )}
          </div>
          <div className="actions">
            <button type="button" className="button" onClick={() => onRate(false)}>다시 보기</button>
            <button type="button" className="button primary" onClick={() => onRate(true)}>기억남</button>
          </div>
        </>
      ) : (
        <button type="button" className="button primary" onClick={() => setRevealed(true)}>정답 보기</button>
      )}
    </div>
  );
}

const stages = [1, 2, 3, 4] as const;

export function ReviewHub({
  entries,
  wrongAnswers,
  cards,
  kanjiMap,
  schedule,
  onRateMemo,
  onRemoveMemo,
  onToggleCard,
  onRateCard,
}: {
  entries: MemoEntry[];
  wrongAnswers: WrongAnswer[];
  cards: LiteCard[];
  kanjiMap: Map<string, KanjiEntry>;
  schedule: Schedule;
  onRateMemo: (key: string, result: MemoResult) => void;
  onRemoveMemo: (key: string) => void;
  onToggleCard: (id: string) => void;
  onRateCard: (id: string, remembered: boolean) => void;
}) {
  const [drill, setDrill] = useState<MemoEntry[] | null>(null);
  const [stage, setStage] = useState<(typeof stages)[number] | 0>(0);
  const [cardPractice, setCardPractice] = useState(false);
  const [section, setSection] = useState<'memo' | 'cards'>('memo');

  const cardById = useMemo(() => new Map(cards.map(card => [card.id, card])), [cards]);
  const due = entries.filter(entry => entry.stage !== 4 && entry.due <= today());
  const counts = Object.fromEntries(stages.map(value => [value, entries.filter(entry => entry.stage === value).length])) as Record<(typeof stages)[number], number>;
  const wrongCount = new Map(wrongAnswers.map(entry => [entry.key, entry.count]));
  const shown = entries.filter(entry => stage ? entry.stage === stage : entry.stage !== 4);

  const savedCards = cards.filter(card => schedule[card.id]).sort((a, b) => schedule[a.id].due.localeCompare(schedule[b.id].due));
  const dueCards = savedCards.filter(card => schedule[card.id].due <= today());
  const nextCard = dueCards[0];

  if (drill) return <>
    <div className="section-head"><div><h1>복습 문제 풀기</h1></div></div>
    <MemoDrill entries={drill} cardById={cardById} kanjiMap={kanjiMap} onRate={onRateMemo} onDone={() => setDrill(null)} />
  </>;

  return <>
    <div className="section-head">
      <div>
        <h1>복습</h1>
        <p>
          오늘 암기 노트 {due.length}문제 · 외우는 중 {counts[1] + counts[2] + counts[3]}문제 · 외움 {counts[4]}문제
          {savedCards.length > 0 && ` · 담은 카드 ${savedCards.length}장`}
        </p>
      </div>
      <div className="actions review-actions">
        <a className="button" href="#today">오늘 학습</a>
        {section === 'memo' ? (
          <button type="button" className="button primary" disabled={!due.length} onClick={() => setDrill(due)}>
            {due.length ? `오늘 ${due.length}문제 풀기` : '오늘 복습 없음'}
          </button>
        ) : (
          nextCard && (
            <button type="button" className="button primary" onClick={() => setCardPractice(!cardPractice)}>
              {cardPractice ? '카드 목록' : `오늘 카드 복습 (${dueCards.length})`}
            </button>
          )
        )}
      </div>
    </div>

    {savedCards.length > 0 && (
      <div className="actions mode-picker" aria-label="복습 방식">
        <button type="button" className="button" aria-pressed={section === 'memo'} onClick={() => { setSection('memo'); setCardPractice(false); }}>
          암기 노트 ({due.length > 0 ? `오늘 ${due.length}` : counts[1] + counts[2] + counts[3]})
        </button>
        <button type="button" className="button" aria-pressed={section === 'cards'} onClick={() => setSection('cards')}>
          직접 담은 카드 ({dueCards.length > 0 ? `오늘 ${dueCards.length}` : savedCards.length})
        </button>
      </div>
    )}

    {section === 'memo' ? (
      <>
        <p className="memo-guide">레슨·퀴즈·한자·기초에서 틀리거나 「찍었어요」·「막혔어요」를 누른 문제가 자동으로 모입니다. 1단계는 하루, 2단계는 일주일, 3단계는 한 달 뒤에 다시 나오며 3단계를 통과하면 외운 것으로 봅니다.</p>
        <div className="actions mode-picker" aria-label="단계 고르기">
          <button type="button" className="button" aria-pressed={stage === 0} onClick={() => setStage(0)}>외우는 중 {counts[1] + counts[2] + counts[3]}</button>
          {stages.map(value => <button type="button" key={value} className="button" aria-pressed={stage === value} onClick={() => setStage(value)}>{memoStageLabel[value]} {counts[value]}</button>)}
        </div>
        {!shown.length ? <p className="empty">{entries.length ? '이 단계에는 문제가 없습니다.' : '오늘 학습이나 퀴즈에서 틀리거나 막힌 표현이 여기에 자동으로 모입니다.'}</p> : (
          <div className="wrong-note">{shown.map(entry => {
            const card = cardById.get(entry.question.itemId);
            const kChar = kanjiCharFromId(entry.question.itemId);
            const kEntry = kChar ? kanjiMap.get(kanjiLookup(kChar)) : undefined;
            return (
              <article className="practice-panel" key={entry.key}>
                <div className="scene-text">{category(entry.question.itemId)} · {memoStageLabel[entry.stage]} · {entry.stage === 4 ? `${formatKo(entry.due)} 외움` : `${relativeKo(entry.due)} 복습 (${formatKo(entry.due)})`}
                  {' · '}{entry.reason === 'guess' ? '헷갈린 문제' : '틀린 문제'}{wrongCount.get(entry.key) ? ` · ${wrongCount.get(entry.key)}회 틀림` : ''}</div>
                <h2>{entry.question.title}</h2>
                <QuestionText question={entry.question} answered={false} />
                <details>
                  <summary>정답 · 해설 보기</summary>
                  <p lang={entry.question.kind === 'cloze' ? 'ja' : 'ko'}><strong>{answerText(entry.question)}</strong></p>
                  {card && <p className="card-detail">{cardNote(card)}</p>}
                  {kEntry && <KanjiNote entry={kEntry} />}
                </details>
                <div className="actions">
                  <button type="button" className="button" onClick={() => onRemoveMemo(entry.key)}>노트에서 빼기</button>
                </div>
              </article>
            );
          })}</div>
        )}
      </>
    ) : (
      <>
        {cardPractice && nextCard && <SavedFlashcard key={nextCard.id} card={nextCard} onRate={remembered => onRateCard(nextCard.id, remembered)} />}
        {cardPractice && !nextCard && <p className="empty" role="status">오늘 카드 복습을 마쳤습니다.</p>}
        {(!cardPractice || !nextCard) && (
          <ul className="saved-list">{savedCards.map(card => <li key={card.id}>
            <div><b lang="ja">{itemTitle(card)}</b><div className="scene-text">{relativeKo(schedule[card.id].due)} · {formatKo(schedule[card.id].due)}</div></div>
            <button type="button" className="button" onClick={() => onToggleCard(card.id)} aria-label={`${itemTitle(card)} 복습에서 빼기`}>빼기</button>
          </li>)}</ul>
        )}
      </>
    )}
  </>;
}
