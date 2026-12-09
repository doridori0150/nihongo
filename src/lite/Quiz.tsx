import { useRef, useState } from 'react';
import { Tokens, WordRuby } from '../components/JP';
import { plain, splitAtRange } from '../lib/jtext';
import { answerText, buildStudyQuiz, type QuizQuestion } from '../lib/quiz';
import { formatKo, relativeKo, today } from '../lib/date';
import { memoInterval, memoStageLabel, reshuffled, type MemoEntry, type MemoReason } from './memo';
import type { Marks } from './progress';
import type { WrongAnswer } from './wrongAnswers';

const category = (id: string) => id.startsWith('w:') ? '단어' : id.startsWith('g:') ? '문법' : '표현';

function QuestionText({ question, answered }: { question: QuizQuestion; answered: boolean }) {
  if (question.kind === 'choice') {
    return <div className="quiz-prompt" lang="ja"><WordRuby word={question.prompt.word ?? ''} reading={question.prompt.reading} /></div>;
  }

  const start = plain(question.jp).indexOf(question.target);
  const { before, inside, after } = splitAtRange(question.jp, start, start + question.target.length);
  return <>
    <div className="quiz-prompt" lang="ja"><Tokens toks={before} />{answered
      ? <span className="hl"><Tokens toks={inside} /></span>
      : <span className="quiz-blank" aria-label="빈칸">＿＿＿</span>}
      <Tokens toks={after} />
    </div>
    <p className="quiz-translation">{question.ko}</p>
  </>;
}

export function Quiz({ catalog, marks, onWrong, onGuess }: {
  catalog: Parameters<typeof buildStudyQuiz>[0];
  marks: Marks;
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
}) {
  const [guessed, setGuessed] = useState<Set<number>>(new Set());
  const [basketOnly, setBasketOnly] = useState(false);
  const build = (only = basketOnly) => buildStudyQuiz(catalog, { basket: marks.basket, exclude: marks.known, basketOnly: only && marks.basket.size > 0 });
  const [questions, setQuestions] = useState(() => build());
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastAnswered = useRef(-1);
  const question = questions[index];
  const selected = answers[index];
  const score = questions.reduce((total, item, i) => total + Number(item.answer === answers[i]), 0);

  function restart(only = basketOnly) {
    lastAnswered.current = -1;
    setQuestions(build(only));
    setAnswers([]);
    setGuessed(new Set());
    setIndex(0);
    heading.current?.focus();
  }

  function pick(selected: number) {
    if (!question || lastAnswered.current === index) return;
    lastAnswered.current = index;
    setAnswers(current => [...current, selected]);
    if (selected !== question.answer) onWrong(question, selected);
  }

  return <>
    <div className="section-head"><div><h1 ref={heading} tabIndex={-1}>퀴즈</h1>{question && <p aria-live="polite">{index + 1} / {questions.length}문제</p>}</div><a className="button" href="#memo">암기 노트</a></div>
    <div className="actions mode-picker quiz-scope" aria-label="출제 범위">
      <button type="button" className="button" aria-pressed={!basketOnly} onClick={() => { setBasketOnly(false); restart(false); }}>전체에서 섞기</button>
      <button type="button" className="button" aria-pressed={basketOnly} disabled={!marks.basket.size} onClick={() => { setBasketOnly(true); restart(true); }}>퀴즈 바구니만 ({marks.basket.size})</button>
      <span className="scene-text">{marks.basket.size ? `바구니 카드를 먼저 냅니다.` : '단어·문법·표현 카드에서 「퀴즈 바구니」를 누르면 먼저 나옵니다.'}{marks.known.size ? ` 외운 카드 ${marks.known.size}장은 무작위 출제에서 뺍니다.` : ''}</span>
    </div>
    {question ? <section className="practice-panel" aria-labelledby="quiz-question">
      <div className="scene-text">{category(question.itemId)}</div>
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
        <p role="status">{selected === question.answer ? '정답입니다.' : <>오답입니다. 정답은 <strong lang={question.kind === 'cloze' ? 'ja' : 'ko'}>{answerText(question)}</strong>입니다. 암기 노트에 담았습니다.</>}</p>
        <div className="actions">
          {selected === question.answer && <button type="button" className="button" aria-pressed={guessed.has(index)} disabled={guessed.has(index)}
            onClick={() => { setGuessed(new Set(guessed).add(index)); onGuess(question); }}>{guessed.has(index) ? '암기 노트에 담음' : '찍었어요 · 암기 노트에 담기'}</button>}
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

function MemoDrill({ entries, onRate, onDone }: { entries: MemoEntry[]; onRate: (key: string, result: MemoResult) => void; onDone: () => void }) {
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
      <button type="button" className="button primary" onClick={onDone}>암기 노트로 돌아가기</button>
    </section>;
  }

  const { entry, question } = current;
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
      <div className="actions">
        {correct && <button type="button" className="button" aria-pressed={guessed} onClick={() => setGuessed(!guessed)}>{guessed ? '찍었음 취소' : '찍었어요'}</button>}
        <button type="button" className="button primary" onClick={next}>{index + 1 === questions.length ? '결과 보기' : '다음 문제'}</button>
      </div>
    </div>}
  </section>;
}

const stages = [1, 2, 3, 4] as const;

export function MemoNote({ entries, wrongAnswers, onRate, onRemove }: {
  entries: MemoEntry[];
  wrongAnswers: WrongAnswer[];
  onRate: (key: string, result: MemoResult) => void;
  onRemove: (key: string) => void;
}) {
  const [drill, setDrill] = useState<MemoEntry[] | null>(null);
  const [stage, setStage] = useState<(typeof stages)[number] | 0>(0);
  const due = entries.filter(entry => entry.stage !== 4 && entry.due <= today());
  const counts = Object.fromEntries(stages.map(value => [value, entries.filter(entry => entry.stage === value).length])) as Record<(typeof stages)[number], number>;
  const wrongCount = new Map(wrongAnswers.map(entry => [entry.key, entry.count]));
  const shown = entries.filter(entry => stage ? entry.stage === stage : entry.stage !== 4);

  if (drill) return <>
    <div className="section-head"><div><h1>암기 노트 복습</h1></div></div>
    <MemoDrill entries={drill} onRate={onRate} onDone={() => setDrill(null)} />
  </>;

  return <>
    <div className="section-head">
      <div><h1>암기 노트</h1><p>오늘 {due.length}문제 · 외우는 중 {counts[1] + counts[2] + counts[3]}문제 · 외움 {counts[4]}문제</p></div>
      <div className="actions review-actions">
        <a className="button" href="#quiz">퀴즈</a>
        <button type="button" className="button primary" disabled={!due.length} onClick={() => setDrill(due)}>{due.length ? `오늘 ${due.length}문제 풀기` : '오늘 복습 없음'}</button>
      </div>
    </div>
    <p className="memo-guide">퀴즈에서 틀린 문제와 「찍었어요」를 누른 문제가 모입니다. 1단계는 하루, 2단계는 일주일, 3단계는 한 달 뒤에 다시 나오고, 맞히면 한 단계씩 올라갑니다. 3단계까지 통과하면 외운 것으로 봅니다. 틀리거나 찍으면 1단계로 돌아갑니다.</p>
    <div className="actions mode-picker" aria-label="단계 고르기">
      <button type="button" className="button" aria-pressed={stage === 0} onClick={() => setStage(0)}>외우는 중 {counts[1] + counts[2] + counts[3]}</button>
      {stages.map(value => <button type="button" key={value} className="button" aria-pressed={stage === value} onClick={() => setStage(value)}>{memoStageLabel[value]} {counts[value]}</button>)}
    </div>
    {!shown.length ? <p className="empty">{entries.length ? '이 단계에는 문제가 없습니다.' : '퀴즈에서 틀리거나 「찍었어요」를 누른 문제가 여기에 모입니다.'}</p> : (
      <div className="wrong-note">{shown.map(entry => (
        <article className="practice-panel" key={entry.key}>
          <div className="scene-text">{category(entry.question.itemId)} · {memoStageLabel[entry.stage]} · {entry.stage === 4 ? `${formatKo(entry.due)} 외움` : `${relativeKo(entry.due)} 복습 (${formatKo(entry.due)})`}
            {' · '}{entry.reason === 'guess' ? '찍은 문제' : '틀린 문제'}{wrongCount.get(entry.key) ? ` · ${wrongCount.get(entry.key)}회 틀림` : ''}</div>
          <h2>{entry.question.title}</h2>
          <QuestionText question={entry.question} answered={false} />
          <details>
            <summary>정답 보기</summary>
            <p lang={entry.question.kind === 'cloze' ? 'ja' : 'ko'}><strong>{answerText(entry.question)}</strong></p>
          </details>
          <div className="actions">
            <button type="button" className="button" onClick={() => onRemove(entry.key)}>노트에서 빼기</button>
          </div>
        </article>
      ))}</div>
    )}
  </>;
}
