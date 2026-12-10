import { useRef, useState } from 'react';
import { JP, Speak, Tokens, WordRuby } from '../components/JP';
import { isGrammar, isPhrase, isWord, itemMeaning } from '../lib/content';
import { parseChunks, plain, splitAtRange } from '../lib/jtext';
import { answerText, shuffle, type QuizQuestion } from '../lib/quiz';
import { bestExample, cardNote, type LessonPlan, type LessonStep, type LiteCard } from './lessonBuilder';

const stageMeta: Record<LessonStep['stage'], { step: number; label: string; guide: string }> = {
  intro: { step: 1, label: '1단계 · 문맥 익히기', guide: '표현과 예문을 소리 내어 읽어 보고 넘어가세요.' },
  drill: { step: 2, label: '2단계 · 예문 확인', guide: '방금 본 표현을 문맥 속에서 떠올려 고르세요.' },
  assemble: { step: 3, label: '3단계 · 문장 조립', guide: '한국어 뜻에 맞게 일본어 조각을 순서대로 눌러 보세요.' },
  speak: { step: 4, label: '4단계 · 보고 말하기', guide: '정답을 보기 전에 먼저 머릿속이나 입으로 말해 보세요.' },
};

const categoryLabel = (card: LiteCard) => (isWord(card) ? '단어 예문' : isGrammar(card) ? '문법 예문' : '회화 표현');

function normalizeJp(text: string): string {
  return text.replace(/[\s、。！？!?,.「」『』]/g, '');
}

function DrillPrompt({ question, answered }: { question: QuizQuestion; answered: boolean }) {
  if (question.kind === 'choice') {
    return (
      <div className="quiz-prompt" lang="ja">
        {question.prompt.jp ? (
          <div className="example-line">
            <div><JP text={question.prompt.jp} /></div>
            <Speak jtext={question.prompt.jp} />
          </div>
        ) : question.prompt.word ? (
          <WordRuby word={question.prompt.word} reading={question.prompt.reading} />
        ) : (
          <span>{question.prompt.text}</span>
        )}
      </div>
    );
  }
  const start = plain(question.jp).indexOf(question.target);
  const { before, inside, after } = splitAtRange(question.jp, start, start + question.target.length);
  return (
    <>
      <div className="example-line">
        <div className="quiz-prompt" lang="ja">
          <Tokens toks={before} />
          {answered ? <span className="hl"><Tokens toks={inside} /></span> : <span className="quiz-blank" aria-label="빈칸">＿＿＿</span>}
          <Tokens toks={after} />
        </div>
        {answered && <Speak jtext={question.jp} />}
      </div>
      <p className="quiz-translation">{question.ko}</p>
    </>
  );
}

export function Lesson({
  plan,
  onWrong,
  onGuess,
  onMarkKnown,
  onComplete,
  onNextSet,
  onExit,
}: {
  plan: LessonPlan;
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
  onMarkKnown: (id: string) => void;
  onComplete: (cardIds: string[]) => void;
  onNextSet?: () => void;
  onExit: () => void;
}) {
  const [queue, setQueue] = useState<LessonStep[]>(plan.steps);
  const [index, setIndex] = useState(0);
  const [skippedIds, setSkippedIds] = useState<Set<string>>(() => new Set());
  const [memoAdded, setMemoAdded] = useState(0);
  const [done, setDone] = useState(false);

  // 단계별 입력 상태
  const [selected, setSelected] = useState<number>();
  const [guessed, setGuessed] = useState(false);
  const [chosenTiles, setChosenTiles] = useState<number[]>([]);
  const [assembleChecked, setAssembleChecked] = useState<null | boolean>(null);
  const [speakRevealed, setSpeakRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [draft, setDraft] = useState('');

  const heading = useRef<HTMLHeadingElement>(null);
  const completedRef = useRef(false);
  const step = queue[index];

  const activeCards = plan.cards.filter(card => !skippedIds.has(card.id));

  function resetStepInput() {
    setSelected(undefined);
    setGuessed(false);
    setChosenTiles([]);
    setAssembleChecked(null);
    setSpeakRevealed(false);
    setShowHint(false);
    setDraft('');
  }

  function finish() {
    if (!completedRef.current) {
      completedRef.current = true;
      if (activeCards.length) onComplete(activeCards.map(card => card.id));
    }
    setDone(true);
    heading.current?.focus();
  }

  function advance(nextQueue = queue) {
    resetStepInput();
    if (index + 1 >= nextQueue.length) {
      finish();
    } else {
      setIndex(index + 1);
      heading.current?.focus();
    }
  }

  function skipAsKnown(card: LiteCard) {
    onMarkKnown(card.id);
    const nextSkipped = new Set(skippedIds).add(card.id);
    setSkippedIds(nextSkipped);
    // 남은 단계에서 이 카드의 문제를 제거
    const remaining = [...queue.slice(0, index + 1), ...queue.slice(index + 1).filter(item => item.card.id !== card.id)];
    setQueue(remaining);
    advance(remaining);
  }

  function pickDrill(choice: number) {
    if (!step || step.stage !== 'drill' || selected !== undefined) return;
    setSelected(choice);
    if (choice !== step.question.answer) {
      onWrong(step.question, choice);
      setMemoAdded(count => count + 1);
      // 틀린 문제는 드릴 단계 끝(조립 단계 전)에 보기 순서를 섞어 한 번 더 출제
      const order = shuffle(step.question.options.map((_, i) => i));
      const answer = order.indexOf(step.question.answer);
      const retryQuestion: QuizQuestion = step.question.kind === 'cloze'
        ? { ...step.question, options: order.map(i => (step.question as Extract<QuizQuestion, { kind: 'cloze' }>).options[i]), answer }
        : { ...step.question, options: order.map(i => (step.question as Extract<QuizQuestion, { kind: 'choice' }>).options[i]), answer };
      const retryStep: LessonStep = { stage: 'drill', card: step.card, question: retryQuestion };
      setQueue(current => {
        const insertAt = current.findIndex((item, i) => i > index && item.stage !== 'drill');
        if (insertAt < 0) return [...current, retryStep];
        return [...current.slice(0, insertAt), retryStep, ...current.slice(insertAt)];
      });
    }
  }

  function checkAssemble() {
    if (!step || step.stage !== 'assemble' || assembleChecked !== null || !chosenTiles.length) return;
    const built = chosenTiles.map(i => plain(step.exercise.tiles[i])).join('');
    const ok = built === step.exercise.answer || normalizeJp(built) === normalizeJp(step.exercise.answer);
    setAssembleChecked(ok);
    if (!ok) {
      onGuess(step.fallbackQuestion);
      setMemoAdded(count => count + 1);
      // 조립 실패 시 암기 노트에 담고 조립 단계 끝에서 한 번 더 연습
      const retryStep: LessonStep = {
        ...step,
        exercise: { ...step.exercise, tiles: shuffle(step.exercise.tiles) },
      };
      setQueue(current => {
        const insertAt = current.findIndex((item, i) => i > index && item.stage !== 'assemble');
        if (insertAt < 0) return [...current, retryStep];
        return [...current.slice(0, insertAt), retryStep, ...current.slice(insertAt)];
      });
    }
  }

  function rateSpeak(confident: boolean) {
    if (!step || step.stage !== 'speak') return;
    if (!confident) {
      onGuess(step.fallbackQuestion);
      setMemoAdded(count => count + 1);
    }
    advance();
  }

  if (done || !step) {
    return (
      <section className="practice-panel lesson-summary" aria-labelledby="lesson-done">
        <div className="scene-text">학습 완료 · {plan.title}</div>
        <h2 id="lesson-done" ref={heading} tabIndex={-1} role="status">
          {activeCards.length ? `${activeCards.length}개 표현·예문 한 세트를 마쳤습니다` : '모든 카드를 이미 아는 카드로 넘겼습니다'}
        </h2>
        <p className="memo-guide">
          {memoAdded > 0
            ? `틀리거나 막힌 ${memoAdded}개 항목을 암기 노트에 담았습니다. 내일 복습에서 다시 나옵니다.`
            : '막힌 항목 없이 깔끔하게 통과했습니다. 아래 문장을 한 번씩 소리 내어 읽어 보세요.'}
        </p>
        {activeCards.length > 0 && (
          <ul className="lesson-recap">
            {activeCards.map(card => {
              const ex = bestExample(card);
              return (
                <li key={card.id}>
                  <div className="scene-text">{card.level} · {categoryLabel(card)} · {ex.scene}</div>
                  <div className="example-line">
                    <div lang="ja"><JP text={ex.jp} highlight={ex.highlight} /></div>
                    <Speak jtext={ex.jp} />
                  </div>
                  <p className="quiz-translation">{ex.ko}</p>
                </li>
              );
            })}
          </ul>
        )}
        <div className="actions">
          {onNextSet && <button type="button" className="button primary" onClick={onNextSet}>다음 세트 이어하기</button>}
          <button type="button" className={`button${onNextSet ? '' : ' primary'}`} onClick={onExit}>돌아가기</button>
        </div>
      </section>
    );
  }

  const meta = stageMeta[step.stage];
  const progressPct = Math.round(((index + 1) / queue.length) * 100);

  return (
    <section className="lesson-shell" aria-labelledby="lesson-heading">
      <div className="lesson-topbar">
        <div>
          <div className="scene-text">{plan.title} · {meta.label} ({index + 1} / {queue.length})</div>
          <h1 id="lesson-heading" ref={heading} tabIndex={-1} className="lesson-title">{meta.guide}</h1>
        </div>
        <button type="button" className="button" onClick={onExit}>나가기</button>
      </div>
      <div className="lesson-progress" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
        <div className="lesson-progress-bar" style={{ width: `${progressPct}%` }} />
      </div>

      {step.stage === 'intro' && (
        <article className="practice-panel lesson-card" data-level={step.card.level}>
          <div className="card-meta">
            <span>{step.card.level} · {categoryLabel(step.card)} · {step.card.theme}</span>
            <span className="scene-text">{step.example.scene}</span>
          </div>
          {isPhrase(step.card) ? (
            <>
              <div className="example-line lesson-hero">
                <h2 lang="ja"><JP text={step.example.jp} highlight={step.example.highlight} /></h2>
                <Speak jtext={step.example.jp} />
              </div>
              <p className="lesson-meaning">{step.example.ko}</p>
              <p className="card-detail">{step.card.note}</p>
            </>
          ) : (
            <>
              <h2 lang="ja" className="card-title">
                {isWord(step.card) ? <WordRuby word={step.card.word} reading={step.card.reading} /> : step.card.pattern}
              </h2>
              <p className="lesson-meaning">{itemMeaning(step.card)}</p>
              {isGrammar(step.card) && <p className="formation">{step.card.formation}</p>}
              <p className="card-detail">{cardNote(step.card)}</p>
              <div className="example lesson-main-example">
                <div className="scene-text">실전 예문 · {step.example.scene}</div>
                <div className="example-line">
                  <div lang="ja" className="lesson-example-jp"><JP text={step.example.jp} /></div>
                  <Speak jtext={step.example.jp} />
                </div>
                <div className="quiz-translation">{step.example.ko}</div>
              </div>
              {step.extra && (
                <div className="example">
                  <div className="scene-text">추가 예문 · {step.extra.scene}</div>
                  <div className="example-line">
                    <div lang="ja"><JP text={step.extra.jp} /></div>
                    <Speak jtext={step.extra.jp} />
                  </div>
                  <div className="quiz-translation">{step.extra.ko}</div>
                </div>
              )}
            </>
          )}
          <div className="actions">
            <button type="button" className="button" onClick={() => skipAsKnown(step.card)}>이미 알아요 · 건너뛰기</button>
            <button type="button" className="button primary" onClick={() => advance()}>익혔어요 · 다음</button>
          </div>
        </article>
      )}

      {step.stage === 'drill' && (
        <article className="practice-panel lesson-card" data-level={step.card.level}>
          <div className="scene-text">{step.card.level} · {categoryLabel(step.card)} · {step.card.theme}</div>
          <h2>{step.question.title}</h2>
          <DrillPrompt question={step.question} answered={selected !== undefined} />
          <div className="quiz-options" role="group" aria-label="답변 선택">
            {step.question.options.map((option, i) => {
              const text = typeof option === 'string' ? option : option.text;
              const status = selected === undefined ? undefined : i === step.question.answer ? 'correct' : i === selected ? 'wrong' : undefined;
              return (
                <button
                  type="button"
                  key={i}
                  className="button quiz-option"
                  data-result={status}
                  lang={typeof option === 'string' || option.jp ? 'ja' : 'ko'}
                  aria-disabled={selected !== undefined}
                  onClick={() => pickDrill(i)}
                >
                  {i + 1}. {text}
                </button>
              );
            })}
          </div>
          {selected !== undefined && (
            <div className="quiz-feedback">
              <p role="status">
                {selected === step.question.answer ? (
                  '정답입니다.'
                ) : (
                  <>
                    오답입니다. 정답은 <strong lang={step.question.kind === 'cloze' ? 'ja' : 'ko'}>{answerText(step.question)}</strong>입니다. 암기 노트에 담았고, 잠시 뒤 한 번 더 나옵니다.
                  </>
                )}
              </p>
              <p className="card-detail">{cardNote(step.card)}</p>
              <div className="actions">
                {selected === step.question.answer && (
                  <button
                    type="button"
                    className="button"
                    aria-pressed={guessed}
                    disabled={guessed}
                    onClick={() => {
                      setGuessed(true);
                      onGuess(step.question);
                      setMemoAdded(count => count + 1);
                    }}
                  >
                    {guessed ? '암기 노트에 담음' : '찍었어요 · 암기 노트에 담기'}
                  </button>
                )}
                <button type="button" className="button primary" onClick={() => advance()}>다음</button>
              </div>
            </div>
          )}
        </article>
      )}

      {step.stage === 'assemble' && (
        <article className="practice-panel lesson-card" data-level={step.card.level}>
          <div className="scene-text">{step.card.level} · {categoryLabel(step.card)} · {step.scene}</div>
          <h2>{step.exercise.ko}</h2>
          <p className="memo-guide">조각을 순서대로 눌러 일본어 문장을 완성하세요. (미끼 조각이 섞여 있습니다)</p>

          <div className="assemble-tray" aria-label="조립 중인 문장" lang="ja">
            {chosenTiles.length === 0 ? (
              <span className="scene-text">아래 조각을 눌러 문장을 만드세요</span>
            ) : (
              chosenTiles.map((tileIndex, pos) => (
                <button
                  type="button"
                  key={`${tileIndex}-${pos}`}
                  className="button tile-chip placed"
                  disabled={assembleChecked !== null}
                  onClick={() => setChosenTiles(current => current.filter((_, k) => k !== pos))}
                >
                  <Tokens toks={parseChunks(step.exercise.tiles[tileIndex]).flat()} />
                </button>
              ))
            )}
          </div>

          <div className="assemble-bank" role="group" aria-label="일본어 문장 조각" lang="ja">
            {step.exercise.tiles.map((tileSrc, i) => {
              const used = chosenTiles.includes(i);
              return (
                <button
                  type="button"
                  key={i}
                  className="button tile-chip"
                  disabled={used || assembleChecked !== null}
                  onClick={() => setChosenTiles(current => [...current, i])}
                >
                  <Tokens toks={parseChunks(tileSrc).flat()} />
                </button>
              );
            })}
          </div>

          {assembleChecked === null ? (
            <div className="actions">
              <button type="button" className="button" disabled={!chosenTiles.length} onClick={() => setChosenTiles([])}>비우기</button>
              <button type="button" className="button primary" disabled={!chosenTiles.length} onClick={checkAssemble}>정답 확인</button>
            </div>
          ) : (
            <div className="quiz-feedback">
              <p role="status">
                {assembleChecked ? '정확하게 조립했습니다! 소리를 들으며 따라 말해 보세요.' : '순서가 조금 다릅니다. 정답 문장을 확인하고, 잠시 뒤 한 번 더 조립합니다.'}
              </p>
              <div className="example">
                <div className="example-line">
                  <div lang="ja" className="lesson-example-jp"><JP text={step.exercise.jp} /></div>
                  <Speak jtext={step.exercise.jp} />
                </div>
                <p className="card-detail">{cardNote(step.card)}</p>
              </div>
              <div className="actions">
                <button type="button" className="button primary" onClick={() => advance()}>다음</button>
              </div>
            </div>
          )}
        </article>
      )}

      {step.stage === 'speak' && (
        <article className="practice-panel lesson-card" data-level={step.card.level}>
          <div className="scene-text">{step.card.level} · {categoryLabel(step.card)} · 상황: {step.example.scene}</div>
          <h2>“{step.example.ko}”</h2>
          <p className="memo-guide">이 상황에서 일본어로 어떻게 말할지 먼저 소리 내어(또는 머릿속으로) 말해 보세요.</p>

          {!speakRevealed && (
            <>
              <div className="actions">
                <button type="button" className="button" onClick={() => setShowHint(!showHint)}>
                  {showHint ? '힌트 숨기기' : '핵심 표현 힌트'}
                </button>
              </div>
              {showHint && <p className="formation" lang="ja">{step.hint}</p>}
              <label htmlFor="lesson-speak-draft" className="speak-draft-label">직접 적어 보려면 (선택)</label>
              <textarea
                id="lesson-speak-draft"
                rows={2}
                lang="ja"
                value={draft}
                onChange={event => setDraft(event.target.value)}
                placeholder="떠오르는 일본어를 적어 보거나, 바로 입으로 말한 뒤 정답을 확인하세요."
              />
              <div className="actions">
                <button type="button" className="button primary" onClick={() => setSpeakRevealed(true)}>정답 확인 &amp; 듣기</button>
              </div>
            </>
          )}

          {speakRevealed && (
            <div className="quiz-feedback">
              <div className="example lesson-main-example">
                <div className="example-line">
                  <div lang="ja" className="lesson-example-jp"><JP text={step.example.jp} highlight={step.example.highlight} /></div>
                  <Speak jtext={step.example.jp} />
                </div>
                <p className="card-detail">{cardNote(step.card)}</p>
              </div>
              <p className="memo-guide">방금 떠올린 말이 자연스러웠나요?</p>
              <div className="actions">
                <button type="button" className="button" onClick={() => rateSpeak(false)}>막혔어요 · 암기 노트에 담기</button>
                <button type="button" className="button primary" onClick={() => rateSpeak(true)}>자연스럽게 말함</button>
              </div>
            </div>
          )}
        </article>
      )}
    </section>
  );
}
