import { isPhrase, isWord } from '../lib/content';
import { kana, plain } from '../lib/jtext';
import type { LiteCard } from './lessonBuilder';

export type NoteLang = 'ja' | 'en';
export type NoteSectionKey = 'front' | 'reading' | 'meaning';
export type GuideStyle = 'lines' | 'grid' | 'blank';

/**
 * 논리 좌표계(1000 × 320) 기반의 가벼운 벡터 필기 획.
 * p는 [x, y, pressure(1~9), ...] 형태의 평탄한 정수 배열로 저장해 용량을 최소화한다.
 */
export interface InkStroke {
  /** 색상 인덱스 (NOTE_COLORS) */
  c: number;
  /** 굵기 인덱스 (NOTE_WIDTHS) */
  w: number;
  /** [x, y, pressure, ...] — x: 0..1000, y: 0..320, pressure: 1..9 */
  p: number[];
}

export interface NoteSection {
  text: string;
  strokes: InkStroke[];
}

export interface StudyNote {
  id: string;
  lang: NoteLang;
  /** 사용자가 분류한 묶음 이름 (예: 일본어 단어, 영어 회화) */
  group: string;
  /** 섹션 1: 일본어 / 영어 */
  front: NoteSection;
  /** 섹션 2: 요미가나 / 발음·메모 */
  reading: NoteSection;
  /** 섹션 3: 한국어 */
  meaning: NoteSection;
  /** 데일리 일본어 Lite 카드에서 가져온 경우 원본 카드 ID */
  sourceId?: string;
  createdAt: number;
  updatedAt: number;
  passCount: number;
  failCount: number;
  mastered: boolean;
}

export type NotebookBook = Record<string, { note: StudyNote | null; at: number }>;

export const CANVAS_W = 1000;
export const CANVAS_H = 320;

export const NOTE_COLORS = [
  { name: '남색', hex: '#22406a' },
  { name: '검정', hex: '#1e2430' },
  { name: '빨강', hex: '#b23a2b' },
  { name: '파랑', hex: '#2563eb' },
] as const;

export const NOTE_WIDTHS = [
  { name: '가늘게', size: 3.4 },
  { name: '보통', size: 5.6 },
  { name: '굵게', size: 9.2 },
] as const;

export const SECTION_KEYS: readonly NoteSectionKey[] = ['front', 'reading', 'meaning'];

export function sectionLabels(lang: NoteLang): Record<NoteSectionKey, string> {
  return lang === 'ja'
    ? { front: '일본어', reading: '요미가나', meaning: '한국어' }
    : { front: '영어', reading: '발음·메모', meaning: '한국어' };
}

export function sectionPlaceholders(lang: NoteLang): Record<NoteSectionKey, string> {
  return lang === 'ja'
    ? {
        front: '일본어 단어나 문장을 입력하거나 아래에 필기 (선택)',
        reading: '요미가나 입력 또는 필기 (예: べんきょう)',
        meaning: '한국어 뜻 입력 또는 필기 (예: 공부)',
      }
    : {
        front: '영어 단어나 문장을 입력하거나 아래에 필기 (선택)',
        reading: '발음·품사·힌트 메모 (비워 둬도 돼요)',
        meaning: '한국어 뜻 입력 또는 필기',
      };
}

export function emptySection(text = ''): NoteSection {
  return { text, strokes: [] };
}

export function sectionHasContent(section: NoteSection): boolean {
  return section.text.trim().length > 0 || section.strokes.length > 0;
}

export function noteHasAnyContent(note: Pick<StudyNote, NoteSectionKey>): boolean {
  return SECTION_KEYS.some(key => sectionHasContent(note[key]));
}

export function createEmptyNote(lang: NoteLang = 'ja', group = ''): StudyNote {
  const now = Date.now();
  return {
    id: `note-${crypto.randomUUID()}`,
    lang,
    group: group.trim() || (lang === 'ja' ? '일본어 노트' : '영어 노트'),
    front: emptySection(),
    reading: emptySection(),
    meaning: emptySection(),
    createdAt: now,
    updatedAt: now,
    passCount: 0,
    failCount: 0,
    mastered: false,
  };
}

/** 데일리 일본어 Lite 카드(단어·문법·표현)를 3섹션 노트 카드로 변환한다. */
export function noteFromLiteCard(card: LiteCard, group?: string): StudyNote {
  const now = Date.now();
  const frontText = isWord(card) ? card.word : isPhrase(card) ? plain(card.jp) : card.pattern;
  const readingText = isWord(card) ? card.reading : isPhrase(card) ? kana(card.jp) : card.formation;
  const meaningText = isPhrase(card) ? card.ko : card.meaning;
  const fallbackGroup = `데일리 일본어 · ${card.level}`;
  return {
    id: `note-${crypto.randomUUID()}`,
    lang: 'ja',
    group: group?.trim() || fallbackGroup,
    front: emptySection(frontText),
    reading: emptySection(readingText),
    meaning: emptySection(meaningText),
    sourceId: card.id,
    createdAt: now,
    updatedAt: now,
    passCount: 0,
    failCount: 0,
    mastered: false,
  };
}

/** 텍스트 음성 읽기 (일본어 / 영어) */
export function speakNoteText(text: string, lang: NoteLang) {
  const cleaned = text.trim();
  if (!cleaned || typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(cleaned);
  const targetPrefix = lang === 'ja' ? 'ja' : 'en';
  utterance.lang = lang === 'ja' ? 'ja-JP' : 'en-US';
  utterance.rate = 0.95;
  const voices = speechSynthesis
    .getVoices()
    .filter(v => v.lang.replace('_', '-').toLowerCase().startsWith(targetPrefix));
  if (voices.length) {
    const preferred =
      lang === 'ja'
        ? /google|natural|neural|online|kyoko|o-ren|nanami|haruka/i
        : /google|natural|neural|samantha|ava|allison|alex|daniel|aria/i;
    const picked = [...voices].sort((a, b) => {
      const sa = (preferred.test(a.name) ? 2 : 0) + (a.localService ? 0 : 1);
      const sb = (preferred.test(b.name) ? 2 : 0) + (b.localService ? 0 : 1);
      return sb - sa;
    })[0];
    if (picked) utterance.voice = picked;
  }
  speechSynthesis.speak(utterance);
}

/** 백업 JSON 불러오기 검증 */
export function parseImportedNotes(raw: unknown): StudyNote[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { notes?: unknown }).notes)
      ? (raw as { notes: unknown[] }).notes
      : null;
  if (!list) throw new Error('올바른 노트 백업 파일이 아닙니다.');
  const result: StudyNote[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<StudyNote>;
    if (typeof obj.id !== 'string' || !obj.id) continue;
    const lang: NoteLang = obj.lang === 'en' ? 'en' : 'ja';
    const sanitizeSection = (sec: unknown): NoteSection => {
      if (!sec || typeof sec !== 'object') return emptySection();
      const s = sec as Partial<NoteSection>;
      const text = typeof s.text === 'string' ? s.text : '';
      const strokes: InkStroke[] = Array.isArray(s.strokes)
        ? s.strokes
            .filter(
              (st): st is InkStroke =>
                Boolean(st) &&
                typeof st === 'object' &&
                typeof st.c === 'number' &&
                typeof st.w === 'number' &&
                Array.isArray(st.p) &&
                st.p.length >= 3,
            )
            .map(st => ({
              c: Math.max(0, Math.min(NOTE_COLORS.length - 1, Math.round(st.c))),
              w: Math.max(0, Math.min(NOTE_WIDTHS.length - 1, Math.round(st.w))),
              p: st.p.filter(n => typeof n === 'number' && Number.isFinite(n)).map(n => Math.round(n)),
            }))
        : [];
      return { text, strokes };
    };
    const now = Date.now();
    const note: StudyNote = {
      id: obj.id,
      lang,
      group: typeof obj.group === 'string' && obj.group.trim() ? obj.group.trim() : lang === 'ja' ? '일본어 노트' : '영어 노트',
      front: sanitizeSection(obj.front),
      reading: sanitizeSection(obj.reading),
      meaning: sanitizeSection(obj.meaning),
      ...(typeof obj.sourceId === 'string' && obj.sourceId ? { sourceId: obj.sourceId } : {}),
      createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
      updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : now,
      passCount: typeof obj.passCount === 'number' ? obj.passCount : 0,
      failCount: typeof obj.failCount === 'number' ? obj.failCount : 0,
      mastered: Boolean(obj.mastered),
    };
    if (noteHasAnyContent(note)) result.push(note);
  }
  return result;
}
