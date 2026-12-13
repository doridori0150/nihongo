import { useMemo, useRef, useState } from 'react';
import { Speak, WordRuby } from '../components/JP';
import type { Word } from '../lib/content';
import { answerText, type QuizQuestion } from '../lib/quiz';
import {
  buildKanjiQuiz,
  indexKanji,
  kanjiCharFromId,
  kanjiLookup,
  kanjiQuizModes,
  kanjiScopeOptions,
  type KanjiEntry,
  type KanjiQuizMode,
  type KanjiScope,
} from './kanjiData';

export function KanjiQuiz({
  entries,
  wordsByKanji,
  initialScope = 'top300',
  onWrong,
  onGuess,
  onBack,
}: {
  entries: KanjiEntry[];
  wordsByKanji: Map<string, Word[]>;
  initialScope?: KanjiScope;
  onWrong: (question: QuizQuestion, selected: number) => void;
  onGuess: (question: QuizQuestion) => void;
  onBack?: () => void;
}) {
  const [scope, setScope] = useState<KanjiScope>(initialScope);
  const [mode, setMode] = useState<KanjiQuizMode>('mix');
  const [questions, setQuestions] = useState<QuizQuestion[]>(() => buildKanjiQuiz(entries, wordsByKanji, { scope: initialScope, mode: 'mix' }));
  const [answers, setAnswers] = useState<number[]>([]);
  const [guessed, setGuessed] = useState<Set<number>>(() => new Set());
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastAnswered = useRef(-1);

  const kanjiMap = useMemo(() => indexKanji(entries), [entries]);
  const question = questions[index];
  const selected = answers[index];
  const score = questions.reduce((total, item, i) => total + Number(item.answer === answers[i]), 0);
  const currentChar = question ? kanjiCharFromId(question.itemId) : null;
  const currentEntry = currentChar ? kanjiMap.get(kanjiLookup(currentChar)) : undefined;
  const relatedWords = currentChar ? (wordsByKanji.get(kanjiLookup(currentChar)) ?? []).slice(0, 3) : [];

  function restart(nextScope = scope, nextMode = mode) {
    lastAnswered.current = -1;
    setQuestions(buildKanjiQuiz(entries, wordsByKanji, { scope: nextScope, mode: nextMode }));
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
          <h1 ref={heading} tabIndex={-1}>한자 퀴즈</h1>
          {question && <p aria-live="polite">{index + 1} / {questions.length}문제</p>}
        </div>
        <div className="actions review-actions">
          {onBack && <button type="button" className="button" onClick={onBack}>한자 목록</button>}
          <a className="button" href="#review">복습 노트</a>
        </div>
      </div>

      <div className="kanji-quiz-controls">
        <label className="kanji-scope-label">
          <span>출제 범위</span>
          <select
            aria-label="한자 퀴즈 출제 범위"
            value={scope}
            onChange={event => {
              const next = event.target.value as KanjiScope;
              setScope(next);
              restart(next, mode);
            }}
          >
            {kanjiScopeOptions.map(opt => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </label>
        <div className="actions mode-picker" aria-label="한자 퀴즈 유형" style={{ margin: 0 }}>
          {kanjiQuizModes.map(item => (
            <button
              type="button"
              key={item.id}
              className="button"
              aria-pressed={mode === item.id}
              onClick={() => {
                setMode(item.id);
                restart(scope, item.id);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {question ? (
        <section className="practice-panel" aria-labelledby="kanji-quiz-q">
          <div className="scene-text">
            한자
            {currentEntry?.[5] && ` · ${currentEntry[5]}`}
            {currentEntry?.[4] && ` · 사용 빈도 ${currentEntry[4]}위`}
          </div>
          <h2 id="kanji-quiz-q">{question.title}</h2>
          {question.kind === 'choice' && question.prompt.word ? (
            <div className="kanji-quiz-glyph" lang="ja">{question.prompt.word}</div>
          ) : question.kind === 'choice' && question.prompt.ko ? (
            <div className="kanji-quiz-ko">{question.prompt.ko}</div>
          ) : null}

          <div className="quiz-options" role="group" aria-label="답변 선택">
            {question.options.map((option, i) => {
              const text = typeof option === 'string' ? option : option.text;
              const status = selected === undefined ? undefined : i === question.answer ? 'correct' : i === selected ? 'wrong' : undefined;
              const isCharChoice = question.itemId.endsWith(':char');
              return (
                <button
                  type="button"
                  key={i}
                  className={`button quiz-option${isCharChoice ? ' kanji-char-opt' : ''}`}
                  data-result={status}
                  lang={typeof option === 'string' || option.jp ? 'ja' : 'ko'}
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
                    오답입니다. 정답은 <strong lang={question.itemId.endsWith(':ko') ? 'ko' : 'ja'}>{answerText(question)}</strong>입니다. 복습 노트에 담았습니다.
                  </>
                )}
              </p>
              {currentEntry && (
                <div className="example">
                  <div className="kanji-ko-meaning">
                    <span lang="ja" className="kanji-inline-char">{currentEntry[0]}</span> {currentEntry[3]}
                  </div>
                  <dl className="kanji-readings">
                    {currentEntry[1].length > 0 && <><dt>음독</dt><dd lang="ja">{currentEntry[1].join(' · ')}</dd></>}
                    {currentEntry[2].length > 0 && <><dt>훈독</dt><dd lang="ja">{currentEntry[2].join(' · ')}</dd></>}
                  </dl>
                  {relatedWords.length > 0 && (
                    <ul className="kanji-words" aria-label="관련 단어">
                      {relatedWords.map(word => (
                        <li key={word.id} className="kanji-word-row">
                          <span><b lang="ja"><WordRuby word={word.word} reading={word.reading} /></b> {word.meaning}</span>
                          <Speak text={word.reading} />
                        </li>
                      ))}
                    </ul>
                  )}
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
        <section className="practice-panel" aria-labelledby="kanji-quiz-result">
          <h2 id="kanji-quiz-result" role="status">{questions.length}문제 중 {score}문제 정답</h2>
          <div className="actions">
            <button type="button" className="button primary" onClick={() => restart()}>새 한자 퀴즈 풀기</button>
            {onBack && <button type="button" className="button" onClick={onBack}>한자 목록으로</button>}
          </div>
          <ol className="quiz-results">
            {questions.map((item, i) => {
              const ch = kanjiCharFromId(item.itemId);
              const entry = ch ? kanjiMap.get(kanjiLookup(ch)) : undefined;
              return (
                <li key={`${item.itemId}-${i}`}>
                  <strong>{answers[i] === item.answer ? '정답' : '오답'} · {item.title}</strong>
                  {entry && (
                    <p>
                      <span lang="ja" className="kanji-inline-char">{entry[0]}</span> <strong>{entry[3]}</strong>
                      {entry[1].length > 0 && <> · <span lang="ja">{entry[1].join('·')}</span></>}
                      {entry[2].length > 0 && <> / <span lang="ja">{entry[2].join('·')}</span></>}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </>
  );
}
