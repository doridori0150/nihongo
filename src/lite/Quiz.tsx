import { useRef, useState } from 'react';
import { Tokens, WordRuby } from '../components/JP';
import { plain, splitAtRange } from '../lib/jtext';
import { answerText, buildStudyQuiz, type QuizQuestion } from '../lib/quiz';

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

export function Quiz({ catalog }: { catalog: Parameters<typeof buildStudyQuiz>[0] }) {
  const [questions, setQuestions] = useState(() => buildStudyQuiz(catalog));
  const [answers, setAnswers] = useState<number[]>([]);
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const question = questions[index];
  const selected = answers[index];
  const score = questions.reduce((total, item, i) => total + Number(item.answer === answers[i]), 0);

  function restart() {
    setQuestions(buildStudyQuiz(catalog));
    setAnswers([]);
    setIndex(0);
    heading.current?.focus();
  }

  return <>
    <div className="section-head"><div><h1 ref={heading} tabIndex={-1}>퀴즈</h1>{question && <p aria-live="polite">{index + 1} / {questions.length}문제</p>}</div></div>
    {question ? <section className="practice-panel" aria-labelledby="quiz-question">
      <div className="scene-text">{category(question.itemId)}</div>
      <h2 id="quiz-question">{question.title}</h2>
      <QuestionText question={question} answered={selected !== undefined} />
      <div className="quiz-options" role="group" aria-label="답변 선택">
        {question.options.map((option, i) => {
          const text = typeof option === 'string' ? option : option.text;
          const status = selected === undefined ? undefined : i === question.answer ? 'correct' : i === selected ? 'wrong' : undefined;
          return <button type="button" className="button quiz-option" key={i} data-result={status} lang={typeof option === 'string' || option.jp ? 'ja' : 'ko'}
            aria-disabled={selected !== undefined} onClick={() => setAnswers(current => current.length === index ? [...current, i] : current)}>{i + 1}. {text}</button>;
        })}
      </div>
      {selected !== undefined && <div className="quiz-feedback">
        <p role="status">{selected === question.answer ? '정답입니다.' : <>오답입니다. 정답은 <strong lang={question.kind === 'cloze' ? 'ja' : 'ko'}>{answerText(question)}</strong>입니다.</>}</p>
        <button type="button" className="button primary" onClick={() => { setIndex(index + 1); heading.current?.focus(); }}>{index + 1 === questions.length ? '결과 보기' : '다음 문제'}</button>
      </div>}
    </section> : <section className="practice-panel" aria-labelledby="quiz-result">
      <h2 id="quiz-result" role="status">{questions.length ? `${questions.length}문제 중 ${score}문제 정답` : '출제할 학습 카드가 없습니다.'}</h2>
      {questions.length > 0 && <>
        <button type="button" className="button primary" onClick={restart}>새 퀴즈 풀기</button>
        <ol className="quiz-results">{questions.map((item, i) => <li key={item.itemId}>
          <strong>{category(item.itemId)} · {answers[i] === item.answer ? '정답' : '오답'}</strong>
          <QuestionText question={item} answered />
          {item.kind === 'choice' && <p>정답 · {answerText(item)}</p>}
        </li>)}</ol>
      </>}
    </section>}
  </>;
}
