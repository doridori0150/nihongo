import type { QuizQuestion } from '../lib/quiz';
import { memoAdd, memoFail, memoFromWrong, memoPass, type MemoBook, type MemoEntry, type MemoReason } from './memo';
import type { NotebookBook, StudyNote } from './noteStore';
import { addWrongAnswer, questionKey, readWrongAnswers, type WrongAnswer } from './wrongAnswers';

export type ReviewCard = { due: string; stage: number };
export type Schedule = Record<string, ReviewCard>;
export type DeviceProgress = {
  review: Record<string, { card: ReviewCard | null; at: number }>;
  wrong: WrongAnswer[];
  /** 암기 노트. 예전 기기 기록에는 없을 수 있다. */
  memo?: MemoBook;
  /** 카드 표시: basket = 퀴즈 바구니, known = 외워서 목록에서 숨김. 키는 `basket:<카드 ID>` 꼴 */
  marks?: Record<string, { on: boolean; at: number }>;
  /** 미니 레슨으로 학습한 카드 기록 */
  studied?: Record<string, { count: number; lastAt: number }>;
  /** 날짜별(YYYY-MM-DD) 완료한 미니 레슨 수 */
  daily?: Record<string, { lessons: number; at: number }>;
  /** 필기 암기 노트 (일본어·영어 3섹션 카드 + 애플펜슬 필기) */
  notes?: NotebookBook;
};
export type MarkKind = 'basket' | 'known';
export type Marks = Record<MarkKind, Set<string>>;
export type StudiedMap = Record<string, { count: number; lastAt: number }>;
export type DailyMap = Record<string, number>;
export type Progress = { device: string; own: DeviceProgress; peers: Record<string, DeviceProgress> };
export const progressKey = 'nd.lite.progress.v2';

export function readProgress(): Progress {
  let review = {};
  try {
    const saved = localStorage.getItem(progressKey);
    if (saved) {
      const progress = JSON.parse(saved) as Progress;
      if (!progress.own.memo) progress.own.memo = memoFromWrong(progress.own.wrong);
      return progress;
    }
    const legacy = JSON.parse(localStorage.getItem('nd.lite.review.v1') ?? '{}') as Schedule;
    review = Object.fromEntries(Object.entries(legacy).map(([id, card]) => [id, { card, at: 0 }]));
  } catch { /* Keep the app usable when browser storage is unavailable. */ }
  const wrong = readWrongAnswers();
  return { device: crypto.randomUUID(), own: { review, wrong, memo: memoFromWrong(wrong) }, peers: {} };
}

export function updateReview(progress: Progress, id: string, card: ReviewCard | null): Progress {
  const devices = [progress.own, ...Object.values(progress.peers)];
  const at = Math.max(Date.now(), ...devices.map(device => (device.review[id]?.at ?? 0) + 1));
  return { ...progress, own: { ...progress.own, review: { ...progress.own.review, [id]: { card, at } } } };
}

export function updateWrong(progress: Progress, question: QuizQuestion, selected: number): Progress {
  return { ...progress, own: { ...progress.own, wrong: addWrongAnswer(progress.own.wrong, question, selected) } };
}

function setMemo(progress: Progress, key: string, entry: MemoEntry | null): Progress {
  const devices = [progress.own, ...Object.values(progress.peers)];
  const at = Math.max(Date.now(), ...devices.map(device => (device.memo?.[key]?.at ?? 0) + 1));
  return { ...progress, own: { ...progress.own, memo: { ...progress.own.memo, [key]: { entry, at } } } };
}

/** 틀렸거나 찍어서 맞힌 문제를 암기 노트 1단계(내일)로 넣는다. 이미 있으면 1단계로 되돌린다. */
export function addMemo(progress: Progress, question: QuizQuestion, reason: MemoReason): Progress {
  const key = questionKey(question);
  const previous = studyRecords(progress).memo.find(entry => entry.key === key);
  return setMemo(progress, key, previous && previous.stage !== 4 ? memoFail(previous, reason) : memoAdd(previous, question, reason));
}

export function rateMemo(progress: Progress, key: string, result: 'pass' | MemoReason): Progress {
  const entry = studyRecords(progress).memo.find(item => item.key === key);
  if (!entry) return progress;
  return setMemo(progress, key, result === 'pass' ? memoPass(entry) : memoFail(entry, result));
}

export function setMark(progress: Progress, kind: MarkKind, id: string, on: boolean): Progress {
  const key = `${kind}:${id}`;
  const devices = [progress.own, ...Object.values(progress.peers)];
  const at = Math.max(Date.now(), ...devices.map(device => (device.marks?.[key]?.at ?? 0) + 1));
  return { ...progress, own: { ...progress.own, marks: { ...progress.own.marks, [key]: { on, at } } } };
}

export function removeMemo(progress: Progress, key: string): Progress {
  return setMemo(progress, key, null);
}

/** 미니 레슨 완료 기록: 학습한 카드 ID와 오늘 완료 세트 수를 누적한다. */
export function recordLesson(progress: Progress, cardIds: string[], day: string): Progress {
  const now = Date.now();
  const studied = { ...(progress.own.studied ?? {}) };
  for (const id of new Set(cardIds)) {
    const prev = studied[id];
    studied[id] = { count: (prev?.count ?? 0) + 1, lastAt: now };
  }
  const daily = { ...(progress.own.daily ?? {}) };
  daily[day] = { lessons: (daily[day]?.lessons ?? 0) + 1, at: now };
  return { ...progress, own: { ...progress.own, studied, daily } };
}

function setNoteEntry(progress: Progress, id: string, note: StudyNote | null): Progress {
  const devices = [progress.own, ...Object.values(progress.peers)];
  const at = Math.max(Date.now(), ...devices.map(device => (device.notes?.[id]?.at ?? 0) + 1));
  return { ...progress, own: { ...progress.own, notes: { ...progress.own.notes, [id]: { note, at } } } };
}

export function saveNote(progress: Progress, note: StudyNote): Progress {
  return setNoteEntry(progress, note.id, { ...note, updatedAt: Date.now() });
}

export function deleteNote(progress: Progress, id: string): Progress {
  return setNoteEntry(progress, id, null);
}

export function rateNote(progress: Progress, id: string, passed: boolean): Progress {
  const current = studyRecords(progress).notes.find(item => item.id === id);
  if (!current) return progress;
  const passCount = passed ? current.passCount + 1 : current.passCount;
  const failCount = passed ? current.failCount : current.failCount + 1;
  return setNoteEntry(progress, id, {
    ...current,
    passCount,
    failCount,
    mastered: passed,
    updatedAt: Date.now(),
  });
}

export function setNoteMastered(progress: Progress, id: string, mastered: boolean): Progress {
  const current = studyRecords(progress).notes.find(item => item.id === id);
  if (!current) return progress;
  return setNoteEntry(progress, id, { ...current, mastered, updatedAt: Date.now() });
}

export function importNotes(progress: Progress, incoming: StudyNote[]): Progress {
  let next = progress;
  for (const note of incoming) {
    next = setNoteEntry(next, note.id, note);
  }
  return next;
}

export function studyRecords(progress: Progress): {
  schedule: Schedule;
  wrongAnswers: WrongAnswer[];
  memo: MemoEntry[];
  marks: Marks;
  studied: StudiedMap;
  daily: DailyMap;
  notes: StudyNote[];
} {
  const devices = Object.entries({ ...progress.peers, [progress.device]: progress.own }).sort(([a], [b]) => a.localeCompare(b));
  const reviews = new Map<string, DeviceProgress['review'][string]>();
  const wrong = new Map<string, WrongAnswer>();
  const memo = new Map<string, NonNullable<DeviceProgress['memo']>[string]>();
  const markMap = new Map<string, { on: boolean; at: number }>();
  const noteMap = new Map<string, NonNullable<DeviceProgress['notes']>[string]>();
  const studied: StudiedMap = {};
  const daily: DailyMap = {};
  for (const [, device] of devices) {
    for (const [key, value] of Object.entries(device.marks ?? {})) {
      if (value.at >= (markMap.get(key)?.at ?? -1)) markMap.set(key, value);
    }
    for (const [key, value] of Object.entries(device.memo ?? {})) {
      if (value.at >= (memo.get(key)?.at ?? -1)) memo.set(key, value);
    }
    for (const [id, value] of Object.entries(device.notes ?? {})) {
      if (value.at >= (noteMap.get(id)?.at ?? -1)) noteMap.set(id, value);
    }
    for (const [id, value] of Object.entries(device.review)) {
      if (value.at >= (reviews.get(id)?.at ?? -1)) reviews.set(id, value);
    }
    for (const entry of device.wrong) {
      const earlier = wrong.get(entry.key);
      wrong.set(entry.key, { ...(earlier && earlier.lastAt > entry.lastAt ? earlier : entry), count: entry.count + (earlier?.count ?? 0) });
    }
    for (const [id, value] of Object.entries(device.studied ?? {})) {
      const prev = studied[id];
      studied[id] = { count: (prev?.count ?? 0) + value.count, lastAt: Math.max(prev?.lastAt ?? 0, value.lastAt) };
    }
    for (const [day, value] of Object.entries(device.daily ?? {})) {
      daily[day] = (daily[day] ?? 0) + value.lessons;
    }
  }
  const schedule = Object.fromEntries([...reviews].flatMap(([id, entry]) => entry.card ? [[id, entry.card] as const] : []));
  const memoEntries = [...memo.values()].flatMap(({ entry }) => entry ? [entry] : []).sort((a, b) => a.due.localeCompare(b.due) || a.addedAt - b.addedAt);
  const notes = [...noteMap.values()].flatMap(({ note }) => note ? [note] : []).sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
  const marks: Marks = { basket: new Set(), known: new Set() };
  for (const [key, value] of markMap) {
    const split = key.indexOf(':');
    const kind = key.slice(0, split) as MarkKind;
    if (value.on && marks[kind]) marks[kind].add(key.slice(split + 1));
  }
  return { schedule, wrongAnswers: [...wrong.values()].sort((a, b) => b.lastAt - a.lastAt), memo: memoEntries, marks, studied, daily, notes };
}
