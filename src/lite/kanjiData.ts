import type { Word } from '../lib/content';
import { shuffle, type QuizQuestion } from '../lib/quiz';
import joyoUrl from '../../content-src/lite/kanji/joyo.json?url';

export type KanjiLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export type KanjiEntry = [
  character: string,
  on: string[],
  kun: string[],
  ko: string,
  freq: number | null,
  jlpt: KanjiLevel | null,
];

export type KanjiScope = 'top300' | 'top500' | 'top1000' | 'N5' | 'N4' | 'N3' | 'N2' | 'N1' | 'vocab' | 'all';
export type KanjiQuizMode = 'mix' | 'ko' | 'ja' | 'char';

export const kanjiScopeOptions: { id: KanjiScope; label: string }[] = [
  { id: 'top300', label: '필수 빈도 Top 300' },
  { id: 'top500', label: '자주 쓰는 Top 500' },
  { id: 'top1000', label: '실용 Top 1,000' },
  { id: 'vocab', label: '단어장에 나온 한자' },
  { id: 'N5', label: 'JLPT N5' },
  { id: 'N4', label: 'JLPT N4' },
  { id: 'N3', label: 'JLPT N3' },
  { id: 'N2', label: 'JLPT N2' },
  { id: 'N1', label: 'JLPT N1' },
  { id: 'all', label: '전체 상용한자 (2,136)' },
];

export const kanjiQuizModes: { id: KanjiQuizMode; label: string }[] = [
  { id: 'mix', label: '모두 섞기' },
  { id: 'ko', label: '한국어 훈음' },
  { id: 'ja', label: '일본어 읽기' },
  { id: 'char', label: '한자 찾기' },
];

export const kanjiLevelOrder: Record<KanjiLevel, number> = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };

export const kanjiLookup = (text: string) =>
  text
    .trim()
    .normalize('NFKC')
    .replace(/[ァ-ヶ]/g, kana => String.fromCodePoint(kana.codePointAt(0)! - 0x60))
    .replace(/[叱剥頬填]/g, char => ({ 叱: '𠮟', 剥: '剝', 頬: '頰', 填: '塡' })[char] ?? char);

let cachedEntries: KanjiEntry[] | null = null;
let inflight: Promise<KanjiEntry[]> | null = null;

export function loadJoyo(): Promise<KanjiEntry[]> {
  if (cachedEntries) return Promise.resolve(cachedEntries);
  if (!inflight) {
    inflight = fetch(joyoUrl)
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<KanjiEntry[]>;
      })
      .then(data => {
        cachedEntries = data;
        return data;
      })
      .catch(error => {
        inflight = null;
        throw error;
      });
  }
  return inflight;
}

export function indexKanji(entries: KanjiEntry[]): Map<string, KanjiEntry> {
  const map = new Map<string, KanjiEntry>();
  for (const entry of entries) map.set(kanjiLookup(entry[0]), entry);
  return map;
}

export function buildWordsByKanji(vocab: Word[]): Map<string, Word[]> {
  const map = new Map<string, Word[]>();
  for (const word of vocab) {
    for (const char of new Set(kanjiLookup(word.word))) {
      const list = map.get(char);
      if (list) list.push(word);
      else map.set(char, [word]);
    }
  }
  return map;
}

/** 단어 표기 안에 들어있는 상용한자들의 한국어 훈음 목록을 순서대로 반환 */
export function kanjiHintsForWord(word: string, kanjiMap: Map<string, KanjiEntry>): { char: string; ko: string }[] {
  const out: { char: string; ko: string }[] = [];
  const seen = new Set<string>();
  for (const rawChar of word) {
    const key = kanjiLookup(rawChar);
    if (seen.has(key)) continue;
    const hit = kanjiMap.get(key);
    if (!hit) continue;
    seen.add(key);
    out.push({ char: rawChar, ko: hit[3] });
  }
  return out;
}

export function formatJaReading(entry: KanjiEntry): string {
  const [, on, kun] = entry;
  const parts = [...on.slice(0, 2), ...kun.slice(0, 2)];
  return parts.join(' · ');
}

export function sortByFreq(entries: KanjiEntry[]): KanjiEntry[] {
  return [...entries].sort((a, b) => (a[4] ?? 99999) - (b[4] ?? 99999));
}

export function filterKanjiScope(entries: KanjiEntry[], scope: KanjiScope, wordsByKanji: Map<string, Word[]>): KanjiEntry[] {
  if (scope === 'all') return entries;
  if (scope === 'vocab') return entries.filter(entry => (wordsByKanji.get(kanjiLookup(entry[0]))?.length ?? 0) > 0);
  if (scope === 'top300' || scope === 'top500' || scope === 'top1000') {
    const limit = scope === 'top300' ? 300 : scope === 'top500' ? 500 : 1000;
    return sortByFreq(entries).slice(0, limit);
  }
  return entries.filter(entry => entry[5] === scope);
}

function pickWrong(correct: string, pool: string[], fallback: string[], n = 3): string[] {
  const out: string[] = [];
  for (const candidate of [...shuffle(pool), ...shuffle(fallback)]) {
    if (out.length >= n) break;
    if (!candidate || candidate === correct || out.includes(candidate)) continue;
    out.push(candidate);
  }
  return out;
}

export function buildKanjiQuiz(
  allEntries: KanjiEntry[],
  wordsByKanji: Map<string, Word[]>,
  options: { scope: KanjiScope; mode: KanjiQuizMode; size?: number },
): QuizQuestion[] {
  const { scope, mode, size = 10 } = options;
  const scoped = filterKanjiScope(allEntries, scope, wordsByKanji);
  const pool = scoped.length >= 4 ? scoped : allEntries;
  const picked = shuffle(pool).slice(0, Math.min(size, pool.length));
  const modes: ('ko' | 'ja' | 'char')[] = mode === 'mix' ? ['ko', 'ja', 'char'] : [mode];

  return picked.map((entry, idx): QuizQuestion => {
    const [char, , , ko] = entry;
    const chosenMode = modes[idx % modes.length];

    if (chosenMode === 'ja') {
      const correct = formatJaReading(entry);
      const wrong = pickWrong(
        correct,
        pool.filter(e => e[0] !== char).map(formatJaReading),
        allEntries.filter(e => e[0] !== char).map(formatJaReading),
      );
      const opts = shuffle([correct, ...wrong]);
      return {
        kind: 'choice',
        itemId: `k:${char}:ja`,
        title: '이 한자의 일본어 음독·훈독은?',
        prompt: { word: char },
        options: opts.map(text => ({ text, jp: true })),
        answer: opts.indexOf(correct),
      };
    }

    if (chosenMode === 'char') {
      // 같은 훈음을 가진 다른 한자는 오답 후보에서 제외해 정답 유일성을 보장한다
      const wrong = pickWrong(
        char,
        pool.filter(e => e[0] !== char && e[3] !== ko).map(e => e[0]),
        allEntries.filter(e => e[0] !== char && e[3] !== ko).map(e => e[0]),
      );
      const opts = shuffle([char, ...wrong]);
      return {
        kind: 'choice',
        itemId: `k:${char}:char`,
        title: '이 뜻과 음에 맞는 한자는?',
        prompt: { ko },
        options: opts.map(text => ({ text, jp: true })),
        answer: opts.indexOf(char),
      };
    }

    const wrong = pickWrong(
      ko,
      pool.filter(e => e[0] !== char).map(e => e[3]),
      allEntries.filter(e => e[0] !== char).map(e => e[3]),
    );
    const opts = shuffle([ko, ...wrong]);
    return {
      kind: 'choice',
      itemId: `k:${char}:ko`,
      title: '이 한자의 한국어 훈음은?',
      prompt: { word: char },
      options: opts.map(text => ({ text, jp: false })),
      answer: opts.indexOf(ko),
    };
  });
}

/** `k:<한자>:<유형>` ID에서 한자 글자 추출 */
export function kanjiCharFromId(itemId: string): string | null {
  if (!itemId.startsWith('k:')) return null;
  const parts = itemId.split(':');
  return parts[1] ?? null;
}
