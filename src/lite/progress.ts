import type { QuizQuestion } from '../lib/quiz';
import { addWrongAnswer, readWrongAnswers, type WrongAnswer } from './wrongAnswers';

export type ReviewCard = { due: string; stage: number };
export type Schedule = Record<string, ReviewCard>;
export type DeviceProgress = {
  review: Record<string, { card: ReviewCard | null; at: number }>;
  wrong: WrongAnswer[];
};
export type Progress = { device: string; own: DeviceProgress; peers: Record<string, DeviceProgress> };
export const progressKey = 'nd.lite.progress.v2';

export function readProgress(): Progress {
  let review = {};
  try {
    const saved = localStorage.getItem(progressKey);
    if (saved) return JSON.parse(saved) as Progress;
    const legacy = JSON.parse(localStorage.getItem('nd.lite.review.v1') ?? '{}') as Schedule;
    review = Object.fromEntries(Object.entries(legacy).map(([id, card]) => [id, { card, at: 0 }]));
  } catch { /* Keep the app usable when browser storage is unavailable. */ }
  return { device: crypto.randomUUID(), own: { review, wrong: readWrongAnswers() }, peers: {} };
}

export function updateReview(progress: Progress, id: string, card: ReviewCard | null): Progress {
  const devices = [progress.own, ...Object.values(progress.peers)];
  const at = Math.max(Date.now(), ...devices.map(device => (device.review[id]?.at ?? 0) + 1));
  return { ...progress, own: { ...progress.own, review: { ...progress.own.review, [id]: { card, at } } } };
}

export function updateWrong(progress: Progress, question: QuizQuestion, selected: number): Progress {
  return { ...progress, own: { ...progress.own, wrong: addWrongAnswer(progress.own.wrong, question, selected) } };
}

export function studyRecords(progress: Progress): { schedule: Schedule; wrongAnswers: WrongAnswer[] } {
  const devices = Object.entries({ ...progress.peers, [progress.device]: progress.own }).sort(([a], [b]) => a.localeCompare(b));
  const reviews = new Map<string, DeviceProgress['review'][string]>();
  const wrong = new Map<string, WrongAnswer>();
  for (const [, device] of devices) {
    for (const [id, value] of Object.entries(device.review)) {
      if (value.at >= (reviews.get(id)?.at ?? -1)) reviews.set(id, value);
    }
    for (const entry of device.wrong) {
      const earlier = wrong.get(entry.key);
      wrong.set(entry.key, { ...(earlier && earlier.lastAt > entry.lastAt ? earlier : entry), count: entry.count + (earlier?.count ?? 0) });
    }
  }
  const schedule = Object.fromEntries([...reviews].flatMap(([id, entry]) => entry.card ? [[id, entry.card] as const] : []));
  return { schedule, wrongAnswers: [...wrong.values()].sort((a, b) => b.lastAt - a.lastAt) };
}
