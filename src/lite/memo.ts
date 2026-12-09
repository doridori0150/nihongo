import { addDays, today } from '../lib/date';
import { shuffle, type QuizQuestion } from '../lib/quiz';
import { questionKey, type WrongAnswer } from './wrongAnswers';

/**
 * 암기 노트: 틀린 문제와 「찍어서 맞힌」 문제를 모아 1일 → 1주 → 1달 간격으로 다시 낸다.
 * stage 1·2·3은 다음 복습까지의 간격 단계, 4는 3단계까지 통과해 외운 것으로 본 상태.
 */
export type MemoStage = 1 | 2 | 3 | 4;
export type MemoReason = 'wrong' | 'guess';
export interface MemoEntry {
  key: string;
  question: QuizQuestion;
  stage: MemoStage;
  /** YYYY-MM-DD; 외운 문제는 통과한 날 */
  due: string;
  reason: MemoReason;
  addedAt: number;
  /** 단계가 1로 되돌아간 횟수 */
  lapses: number;
}
export type MemoBook = Record<string, { entry: MemoEntry | null; at: number }>;

/** stage에 들어선 뒤 다음 복습까지 걸리는 날 수 */
export const memoInterval: Record<1 | 2 | 3, number> = { 1: 1, 2: 7, 3: 30 };
export const memoStageLabel: Record<MemoStage, string> = { 1: '1단계 · 하루', 2: '2단계 · 일주일', 3: '3단계 · 한 달', 4: '외움' };

export function memoAdd(previous: MemoEntry | undefined, question: QuizQuestion, reason: MemoReason): MemoEntry {
  return {
    key: questionKey(question), question, stage: 1, due: addDays(today(), memoInterval[1]), reason,
    addedAt: previous?.addedAt ?? Date.now(), lapses: (previous?.lapses ?? 0) + Number(Boolean(previous && previous.stage !== 1)),
  };
}

export function memoPass(entry: MemoEntry): MemoEntry {
  if (entry.stage >= 3) return { ...entry, stage: 4, due: today() };
  const stage = (entry.stage + 1) as 2 | 3;
  return { ...entry, stage, due: addDays(today(), memoInterval[stage]) };
}

export function memoFail(entry: MemoEntry, reason: MemoReason): MemoEntry {
  return { ...entry, stage: 1, reason, due: addDays(today(), memoInterval[1]), lapses: entry.lapses + 1 };
}

/** 옛 오답 노트를 처음 한 번 암기 노트 1단계로 옮긴다. 바로 풀 수 있게 오늘로 잡는다. */
export function memoFromWrong(wrong: WrongAnswer[]): MemoBook {
  return Object.fromEntries(wrong.map(({ key, question, lastAt }) => [key, {
    entry: { key, question, stage: 1, due: today(), reason: 'wrong', addedAt: lastAt, lapses: 0 } satisfies MemoEntry,
    at: 0,
  }]));
}

/** 같은 문제를 다시 낼 때 보기 순서를 섞는다. */
export function reshuffled(question: QuizQuestion): QuizQuestion {
  const order = shuffle(question.options.map((_, i) => i));
  const answer = order.indexOf(question.answer);
  return question.kind === 'cloze'
    ? { ...question, options: order.map(i => question.options[i]), answer }
    : { ...question, options: order.map(i => question.options[i]), answer };
}
