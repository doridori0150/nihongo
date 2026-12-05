import { plain } from '../lib/jtext';
import type { QuizQuestion } from '../lib/quiz';

export const wrongAnswersKey = 'nd.lite.wrongAnswers.v1';

export interface WrongAnswer {
  key: string;
  question: QuizQuestion;
  chosen: string;
  count: number;
  lastAt: number;
}

export function readWrongAnswers(): WrongAnswer[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(wrongAnswersKey) ?? '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

export function addWrongAnswer(saved: WrongAnswer[], question: QuizQuestion, selected: number): WrongAnswer[] {
  const option = question.options[selected];
  const chosen = typeof option === 'string' ? option : option.text;
  const key = question.kind === 'cloze' ? JSON.stringify([question.itemId, plain(question.jp), question.target]) : question.itemId;
  const previous = saved.find(entry => entry.key === key);
  return [{ key, question, chosen, count: (previous?.count ?? 0) + 1, lastAt: Date.now() }, ...saved.filter(entry => entry.key !== key)];
}
