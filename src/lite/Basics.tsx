import { useRef, useState } from 'react';
import { Speak } from '../components/JP';
import { answerText, type QuizQuestion } from '../lib/quiz';
import { allBasicItems, basicGroups, buildBasicsQuiz, type BasicItem } from './basicsData';

function BasicsQuiz({
  initialScope,
  onWrong,
  onGuess,
  onBack,
}: {
  initialScope: string;
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
  onBack: () => void;
}) {
  const [scope, setScope] = useState(initialScope);
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => buildBasicsQuiz(initialScope));
  const [answers, setAnswers] = useState<number[]>([]);
  const [guessed, setGuessed] = useState<Set<number>>(() => new Set());
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastAnswered = useRef(-1);

  const itemById = new Map(allBasicItems.map(item => [`b:${item.id}`, item]));
  const question = questions[index];
  const selected = answers[index];
  const score = questions.reduce((total, item, i) => total + Number(item.answer === answers[i]), 0);
  const currentItem = question ? itemById.get(question.itemId) : undefined;

  function restart(nextScope = scope) {
    lastAnswered.current = -1;
    setQuestions(buildBasicsQuiz(nextScope));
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

  return (
    <>
      <div className="section-head">
        <div>
          <h1 ref={heading} tabIndex={-1}>기초 퀴즈</h1>
          {question && <p aria-live="polite">{index + 1} / {questions.length}문제</p>}
        </div>
        <div className="actions review-actions">
          <button type="button" className="button" onClick={onBack}>기초 표 보기</button>
          <a className="button" href="#review">복습 노트</a>
        </div>
      </div>

      <div className="actions mode-picker" aria-label="기초 퀴즈 범위">
        <button type="button" className="button" aria-pressed={scope === 'irregular'} onClick={() => { setScope('irregular'); restart('irregular'); }}>
          헷갈리는 예외만
        </button>
        <button type="button" className="button" aria-pressed={scope === 'all'} onClick={() => { setScope('all'); restart('all'); }}>
          기초 전체
        </button>
        {basicGroups.map(group => (
          <button
            type="button"
            key={group.id}
            className="button"
            aria-pressed={scope === group.id}
            onClick={() => { setScope(group.id); restart(group.id); }}
          >
            {group.label}
          </button>
        ))}
      </div>

      {question ? (
        <section className="practice-panel" aria-labelledby="basics-quiz-q">
          <div className="scene-text">기초{currentItem?.irregular ? ' · 예외 주의' : ''}</div>
          <h2 id="basics-quiz-q">{question.title}</h2>
          {question.kind === 'choice' && question.prompt.word && (
            <div className="quiz-prompt" lang="ja">{question.prompt.word}</div>
          )}
          <div className="quiz-options" role="group" aria-label="답변 선택">
            {question.options.map((option, i) => {
              const text = typeof option === 'string' ? option : option.text;
              const status = selected === undefined ? undefined : i === question.answer ? 'correct' : i === selected ? 'wrong' : undefined;
              return (
                <button
                  type="button"
                  key={i}
                  className="button quiz-option"
                  data-result={status}
                  lang="ja"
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
                  <>오답입니다. 정답은 <strong lang="ja">{answerText(question)}</strong>입니다. 복습 노트에 담았습니다.</>
                )}
              </p>
              {currentItem && (
                <div className="example-line">
                  <div>
                    <strong lang="ja">{currentItem.jp}</strong> · <span lang="ja">{currentItem.reading}</span> ({currentItem.ko})
                    {currentItem.note && <div className="scene-text">{currentItem.note}</div>}
                  </div>
                  <Speak text={currentItem.reading.split('/')[0].trim()} />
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
        <section className="practice-panel" aria-labelledby="basics-quiz-result">
          <h2 id="basics-quiz-result" role="status">{questions.length}문제 중 {score}문제 정답</h2>
          <div className="actions">
            <button type="button" className="button primary" onClick={() => restart()}>새 기초 퀴즈 풀기</button>
            <button type="button" className="button" onClick={onBack}>기초 표로 돌아가기</button>
          </div>
          <ol className="quiz-results">
            {questions.map((item, i) => (
              <li key={`${item.itemId}-${i}`}>
                <strong>{answers[i] === item.answer ? '정답' : '오답'} · {item.title}</strong>
                <p lang="ja">정답 · {answerText(item)}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

function BasicRow({ item, hideReading, revealed, onReveal }: {
  item: BasicItem;
  hideReading: boolean;
  revealed: boolean;
  onReveal: () => void;
}) {
  const speakText = item.reading.split('/')[0].trim();
  return (
    <article className={`study-card basic-card${item.irregular ? ' is-irregular' : ''}`}>
      <div className="card-meta">
        <span>{item.ko}</span>
        {item.irregular && <span className="irregular-tag">예외 주의</span>}
      </div>
      <div className="example-line basic-head">
        <h3 lang="ja" className="card-title">{item.jp}</h3>
        <Speak text={speakText} />
      </div>
      {hideReading && !revealed ? (
        <button type="button" className="masked-text" onClick={onReveal}>읽기 눌러서 확인</button>
      ) : (
        <p className="basic-reading" lang="ja" onClick={hideReading ? onReveal : undefined}>{item.reading}</p>
      )}
      {item.note && <p className="scene-text">{item.note}</p>}
    </article>
  );
}

export function Basics({
  onWrong,
  onGuess,
}: {
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
}) {
  const [groupId, setGroupId] = useState<string>('numbers');
  const [irregularOnly, setIrregularOnly] = useState(false);
  const [hideReading, setHideReading] = useState(false);
  const [peeked, setPeeked] = useState<Set<string>>(() => new Set());
  const [quizScope, setQuizScope] = useState<string | null>(null);

  if (quizScope) {
    return <BasicsQuiz initialScope={quizScope} onWrong={onWrong} onGuess={onGuess} onBack={() => setQuizScope(null)} />;
  }

  const group = basicGroups.find(item => item.id === groupId) ?? basicGroups[0];
  const visible = irregularOnly ? group.items.filter(item => item.irregular) : group.items;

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
        <div>
          <h1>기초</h1>
          <p>숫자 · 날짜 · 요일 · 시간 · 나이 · 서수 · 단위 · 가족 호칭 · 방향</p>
        </div>
        <div className="actions review-actions">
          <button type="button" className="button" aria-pressed={hideReading} onClick={() => { setHideReading(!hideReading); setPeeked(new Set()); }}>
            {hideReading ? '읽기 보이기' : '읽기 가리기'}
          </button>
          <button type="button" className="button" aria-pressed={irregularOnly} onClick={() => setIrregularOnly(!irregularOnly)}>
            예외 읽기만
          </button>
          <button type="button" className="button primary" onClick={() => setQuizScope(irregularOnly ? 'irregular' : group.id)}>
            기초 퀴즈 (10문제)
          </button>
        </div>
      </div>

      <div className="actions mode-picker" aria-label="기초 주제">
        {basicGroups.map(item => (
          <button
            type="button"
            key={item.id}
            className="button"
            aria-pressed={item.id === group.id}
            onClick={() => {
              setGroupId(item.id);
              setPeeked(new Set());
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      <p className="memo-guide">{group.guide}</p>

      {visible.length === 0 ? (
        <p className="empty">이 주제에는 따로 표시된 예외 읽기가 없습니다. 「예외 읽기만」을 꺼서 전체를 보세요.</p>
      ) : (
        <div className="cards">
          {visible.map(item => (
            <BasicRow
              key={item.id}
              item={item}
              hideReading={hideReading}
              revealed={peeked.has(item.id)}
              onReveal={() => togglePeek(item.id)}
            />
          ))}
        </div>
      )}
    </>
  );
}
