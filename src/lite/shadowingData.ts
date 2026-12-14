import { readingFakes, shuffle, type QuizQuestion } from '../lib/quiz';
import episodesUrl from '../../content-src/lite/shadowing/episodes.json?url';

export interface ShadowingLine {
  idx: number;
  ts: string;
  speaker: string;
  ja: string;
  hira: string;
  ko?: string;
  isKey?: boolean;
  sfx?: boolean;
}

export interface ShadowingSentence {
  id: string;
  ts: string;
  scene: string;
  speaker: string;
  ja: string;
  hira: string;
  ko: string;
}

export interface ShadowingWord {
  id: string;
  word: string;
  reading: string;
  meaning: string;
  category: string;
  example: string;
}

export interface ShadowingPattern {
  id: string;
  pattern: string;
  meaning: string;
  example: string;
  note: string;
}

export interface ShadowingEpisode {
  id: string;
  series: string;
  seriesJa: string;
  episode: string;
  duration: string;
  summary: string;
  lines: ShadowingLine[];
  sentences: ShadowingSentence[];
  words: ShadowingWord[];
  patterns: ShadowingPattern[];
}

export type ShadowingSubTab = 'script' | 'sentences' | 'words' | 'quiz';
export type ShadowingQuizMode = 'mix' | 'word-ko' | 'word-reading' | 'sentence-ko' | 'ko-word';

export const shadowingQuizModes: { id: ShadowingQuizMode; label: string }[] = [
  { id: 'mix', label: '모두 섞기' },
  { id: 'word-ko', label: '단어 뜻' },
  { id: 'word-reading', label: '단어 읽기' },
  { id: 'sentence-ko', label: '중요 문장 해석' },
  { id: 'ko-word', label: '한국어 → 일본어' },
];

let cachedEpisodes: ShadowingEpisode[] | null = null;
let inflight: Promise<ShadowingEpisode[]> | null = null;

export function loadShadowingEpisodes(): Promise<ShadowingEpisode[]> {
  if (cachedEpisodes) return Promise.resolve(cachedEpisodes);
  if (!inflight) {
    inflight = fetch(episodesUrl)
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<ShadowingEpisode[]>;
      })
      .then(data => {
        cachedEpisodes = data;
        return data;
      })
      .catch(error => {
        inflight = null;
        throw error;
      });
  }
  return inflight;
}

export interface CustomShadowingSentence extends ShadowingSentence {
  episodeId: string;
  lineIdx: number;
  custom: true;
}

const doneKey = 'nd.lite.shadowing.done.v1';
const customSentencesKey = 'nd.lite.shadowing.custom.v1';

export function readShadowedSet(): Set<string> {
  try {
    const raw = JSON.parse(localStorage.getItem(doneKey) ?? '[]');
    return Array.isArray(raw) ? new Set(raw.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function writeShadowedSet(done: Set<string>): void {
  try {
    localStorage.setItem(doneKey, JSON.stringify([...done]));
  } catch {
    /* ignore storage quota errors */
  }
}

export function readCustomSentences(): CustomShadowingSentence[] {
  try {
    const raw = JSON.parse(localStorage.getItem(customSentencesKey) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (x): x is CustomShadowingSentence =>
        Boolean(x) &&
        typeof x === 'object' &&
        typeof x.id === 'string' &&
        typeof x.episodeId === 'string' &&
        typeof x.lineIdx === 'number' &&
        typeof x.ja === 'string',
    );
  } catch {
    return [];
  }
}

export function writeCustomSentences(items: CustomShadowingSentence[]): void {
  try {
    localStorage.setItem(customSentencesKey, JSON.stringify(items));
  } catch {
    /* ignore storage quota errors */
  }
}

const hasKanji = (s: string) => /[\u4e00-\u9fff々]/.test(s);

function pickWrong(correct: string, preferred: string[], fallback: string[], n = 3): string[] {
  const out: string[] = [];
  for (const cand of [...shuffle(preferred), ...shuffle(fallback)]) {
    if (out.length >= n) break;
    if (!cand || cand === correct || out.includes(cand)) continue;
    out.push(cand);
  }
  return out;
}

export interface ShadowingQuizDetail {
  label: string;
  ja: string;
  reading: string;
  ko: string;
  extra?: string;
}

export function buildShadowingQuiz(
  episodes: ShadowingEpisode[],
  options: { episodeId: string; mode: ShadowingQuizMode; size?: number; customSentences?: CustomShadowingSentence[] },
): { questions: QuizQuestion[]; details: Map<string, ShadowingQuizDetail> } {
  const { episodeId, mode, size = 10, customSentences = [] } = options;
  const scoped = episodeId === 'all' ? episodes : episodes.filter(ep => ep.id === episodeId);
  const usableCustomAll = customSentences.filter(s => s.ko.trim().length > 0);
  const usableCustomScoped =
    episodeId === 'all' ? usableCustomAll : usableCustomAll.filter(s => s.episodeId === episodeId);
  const allWords = episodes.flatMap(ep => ep.words);
  const allSentences = [...episodes.flatMap(ep => ep.sentences), ...usableCustomAll];
  const scopedWords = scoped.flatMap(ep => ep.words);
  const scopedSentences = [...scoped.flatMap(ep => ep.sentences), ...usableCustomScoped];

  const details = new Map<string, ShadowingQuizDetail>();
  const questions: QuizQuestion[] = [];

  const makeWordMeaning = (w: ShadowingWord): QuizQuestion => {
    const wrong = pickWrong(
      w.meaning,
      scopedWords.filter(x => x.id !== w.id && x.category === w.category).map(x => x.meaning),
      allWords.filter(x => x.id !== w.id).map(x => x.meaning),
    );
    const opts = shuffle([w.meaning, ...wrong]);
    const itemId = `${w.id}:ko`;
    details.set(itemId, { label: `단어 · ${w.category}`, ja: w.word, reading: w.reading, ko: w.meaning, extra: w.example });
    return {
      kind: 'choice',
      itemId,
      title: '이 단어의 뜻은?',
      prompt: { word: w.word, reading: w.reading, speak: w.reading },
      options: opts.map(text => ({ text, jp: false })),
      answer: opts.indexOf(w.meaning),
    };
  };

  const makeWordReading = (w: ShadowingWord): QuizQuestion => {
    const fakes = readingFakes(w.reading);
    const similar = allWords
      .filter(x => x.id !== w.id && Math.abs(x.reading.length - w.reading.length) <= 2)
      .map(x => x.reading);
    const wrong = pickWrong(w.reading, fakes, similar);
    const opts = shuffle([w.reading, ...wrong]);
    const itemId = `${w.id}:rd`;
    details.set(itemId, { label: `읽기 · ${w.category}`, ja: w.word, reading: w.reading, ko: w.meaning, extra: w.example });
    return {
      kind: 'choice',
      itemId,
      title: '이 단어의 읽는 법은?',
      prompt: { word: w.word },
      options: opts.map(text => ({ text, jp: true })),
      answer: opts.indexOf(w.reading),
    };
  };

  const makeKoToWord = (w: ShadowingWord): QuizQuestion => {
    const wrong = pickWrong(
      w.word,
      scopedWords.filter(x => x.id !== w.id && x.category === w.category).map(x => x.word),
      allWords.filter(x => x.id !== w.id).map(x => x.word),
    );
    const opts = shuffle([w.word, ...wrong]);
    const itemId = `${w.id}:ja`;
    details.set(itemId, { label: `표현 찾기 · ${w.category}`, ja: w.word, reading: w.reading, ko: w.meaning, extra: w.example });
    return {
      kind: 'choice',
      itemId,
      title: '이 뜻에 맞는 일본어 단어는?',
      prompt: { ko: w.meaning },
      options: opts.map(text => ({ text, jp: true })),
      answer: opts.indexOf(w.word),
    };
  };

  const makeSentenceMeaning = (s: ShadowingSentence): QuizQuestion => {
    const wrong = pickWrong(
      s.ko,
      scopedSentences.filter(x => x.id !== s.id).map(x => x.ko),
      allSentences.filter(x => x.id !== s.id).map(x => x.ko),
    );
    const opts = shuffle([s.ko, ...wrong]);
    const itemId = `${s.id}:ko`;
    details.set(itemId, {
      label: `중요 문장 · ${s.ts}`,
      ja: s.ja,
      reading: s.hira,
      ko: s.ko,
      extra: `${s.speaker ? `${s.speaker} · ` : ''}${s.scene}`,
    });
    return {
      kind: 'choice',
      itemId,
      title: '이 드라마 대사의 뜻은?',
      prompt: { text: s.ja, speak: s.hira || s.ja },
      options: opts.map(text => ({ text, jp: false })),
      answer: opts.indexOf(s.ko),
    };
  };

  const kanjiWords = scopedWords.filter(w => hasKanji(w.word));

  if (mode === 'word-ko') {
    for (const w of shuffle(scopedWords).slice(0, size)) questions.push(makeWordMeaning(w));
  } else if (mode === 'word-reading') {
    for (const w of shuffle(kanjiWords.length >= 4 ? kanjiWords : scopedWords).slice(0, size)) {
      questions.push(makeWordReading(w));
    }
  } else if (mode === 'ko-word') {
    for (const w of shuffle(scopedWords).slice(0, size)) questions.push(makeKoToWord(w));
  } else if (mode === 'sentence-ko') {
    for (const s of shuffle(scopedSentences).slice(0, size)) questions.push(makeSentenceMeaning(s));
  } else {
    // mix: 4 sentences + 2 word-ko + 2 word-reading + 2 ko-word
    const sPick = shuffle(scopedSentences).slice(0, Math.min(4, size));
    const wShuffled = shuffle(scopedWords);
    const wUsed = new Set<string>();
    const takeWord = (predicate?: (w: ShadowingWord) => boolean) => {
      const hit = wShuffled.find(w => !wUsed.has(w.id) && (!predicate || predicate(w)));
      if (hit) wUsed.add(hit.id);
      return hit;
    };
    const built: QuizQuestion[] = sPick.map(makeSentenceMeaning);
    for (let i = 0; i < 2; i++) {
      const w = takeWord();
      if (w) built.push(makeWordMeaning(w));
    }
    for (let i = 0; i < 2; i++) {
      const w = takeWord(x => hasKanji(x.word)) ?? takeWord();
      if (w) built.push(hasKanji(w.word) ? makeWordReading(w) : makeWordMeaning(w));
    }
    for (let i = 0; i < 2; i++) {
      const w = takeWord();
      if (w) built.push(makeKoToWord(w));
    }
    questions.push(...shuffle(built).slice(0, size));
  }

  return { questions, details };
}
