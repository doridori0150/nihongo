import { isGrammar, isPhrase, isWord, type Example, type Grammar, type Level, type Opinion, type Phrase, type Roleplay, type Situation, type Src, type Word } from '../lib/content';
import { assemble, grammarCloze, phraseCloze, phraseMeaning, shuffle, wordCloze, type Graded, type QuizQuestion } from '../lib/quiz';
import type { Marks, StudiedMap } from './progress';

export type LiteCard = (Word | Grammar | Phrase) & { added: string | null };

export interface LiteCatalog {
  vocab: (Word & { added: string | null })[];
  grammar: (Grammar & { added: string | null })[];
  phrases: (Phrase & { added: string | null })[];
  situations: Situation[];
  opinions: Opinion[];
  roleplays: Roleplay[];
}

export type LessonTrack = 'real' | 'balanced';

export interface SpokenExample {
  jp: string;
  ko: string;
  scene: string;
  src: Src;
  highlight?: string;
}

export type AssembleQuestion = Extract<Graded, { kind: 'assemble' }>;

export type LessonStep =
  | { stage: 'intro'; card: LiteCard; example: SpokenExample; extra?: Example }
  | { stage: 'drill'; card: LiteCard; question: QuizQuestion }
  | { stage: 'assemble'; card: LiteCard; exercise: AssembleQuestion; scene: string; fallbackQuestion: QuizQuestion }
  | { stage: 'speak'; card: LiteCard; example: SpokenExample; hint: string; fallbackQuestion: QuizQuestion };

export interface LessonPlan {
  id: string;
  title: string;
  subtitle: string;
  cards: LiteCard[];
  steps: LessonStep[];
}

export interface BundleOption {
  id: string;
  label: string;
  detail: string;
  cards: LiteCard[];
  remaining: number;
}

const srcRank: Record<Src, number> = {
  daily: 4,
  travel: 3,
  drama: 2,
  manga: 1,
  anime: 1,
  novel: -2,
};

const levelOrder: Record<Level, number> = { N3: 0, N2: 1, N1: 2 };

export function bestExample(card: LiteCard): SpokenExample {
  if (isPhrase(card)) {
    return { jp: card.jp, ko: card.ko, scene: card.scene, src: card.src, highlight: card.expression };
  }
  const ranked = [...card.examples].sort((a, b) => srcRank[b.src] - srcRank[a.src]);
  const top = ranked[0] ?? card.examples[0];
  return { jp: top.jp, ko: top.ko, scene: top.scene, src: top.src };
}

export function cardNote(card: LiteCard): string {
  if (isGrammar(card)) return card.explanation;
  return card.note;
}

export function cardFallbackQuestion(card: LiteCard): QuizQuestion {
  if (isWord(card)) return wordCloze(card);
  if (isGrammar(card)) return grammarCloze(card, 0);
  return phraseCloze(card);
}

/** 실제 일상·회화에서 자주 쓰는 표현·예문일수록 높은 점수 */
function spokenScore(card: LiteCard): number {
  let score = card.added ? 10 : 0;
  if (isPhrase(card)) {
    score += srcRank[card.src] * 2;
    if (card.theme.includes('소설')) score -= 6;
  } else {
    const topSrc = bestExample(card).src;
    score += srcRank[topSrc];
  }
  return score;
}

function rankCandidates<T extends LiteCard>(cards: T[], marks: Marks, studied: StudiedMap, preferReal: boolean): T[] {
  const unknown = cards.filter(card => !marks.known.has(card.id));
  const pool = unknown.length ? unknown : cards;
  const fresh = pool.filter(card => !studied[card.id]);
  const revisited = pool.filter(card => Boolean(studied[card.id])).sort((a, b) => (studied[a.id]?.lastAt ?? 0) - (studied[b.id]?.lastAt ?? 0));

  const sortBucket = (list: T[]) => {
    const jitter = new Map(list.map(card => [card.id, Math.random()]));
    return [...list].sort((a, b) => {
      // 바구니 카드를 최우선
      const bDiff = Number(marks.basket.has(b.id)) - Number(marks.basket.has(a.id));
      if (bDiff) return bDiff;
      if (preferReal) {
        const sDiff = spokenScore(b) - spokenScore(a);
        if (sDiff) return sDiff;
      } else {
        const aDiff = Number(Boolean(b.added)) - Number(Boolean(a.added));
        if (aDiff) return aDiff;
      }
      const lDiff = levelOrder[a.level] - levelOrder[b.level];
      if (lDiff) return lDiff;
      return (jitter.get(a.id) ?? 0) - (jitter.get(b.id) ?? 0);
    });
  };

  return [...sortBucket(fresh), ...revisited];
}

function decoyPool(catalog: LiteCatalog): string[] {
  return [
    ...catalog.phrases.map(p => p.jp),
    ...catalog.grammar.flatMap(g => g.examples.map(e => e.jp)),
    ...catalog.vocab.slice(0, 240).flatMap(w => w.examples.map(e => e.jp)),
  ];
}

export function buildLessonFromCards(cards: LiteCard[], catalog: LiteCatalog, title: string, subtitle: string): LessonPlan {
  const chosen = cards.slice(0, 5);
  const decoys = decoyPool(catalog);

  // 1단계: 문맥으로 익히기 (소개)
  const introSteps: LessonStep[] = chosen.map(card => {
    const example = bestExample(card);
    const extra = isGrammar(card) ? card.examples.find(ex => ex.jp !== example.jp) : undefined;
    return { stage: 'intro', card, example, extra };
  });

  // 2단계: 예문 빈칸 & 문맥 이해 드릴
  const drillSteps: LessonStep[] = shuffle(
    chosen.map((card, index): LessonStep => {
      let question: QuizQuestion;
      if (isPhrase(card)) {
        question = index % 2 === 1 && catalog.phrases.length >= 4 ? phraseMeaning(card, catalog.phrases) : phraseCloze(card);
      } else if (isGrammar(card)) {
        question = grammarCloze(card, 0);
      } else {
        question = wordCloze(card);
      }
      return { stage: 'drill', card, question };
    }),
  );

  // 3단계: 문장 조립 (최대 3문장 — 표현·실전 예문 우선)
  const sentenceOrder = [...chosen].sort((a, b) => Number(isPhrase(b)) - Number(isPhrase(a)) || spokenScore(b) - spokenScore(a));
  const assembleSteps: LessonStep[] = sentenceOrder.slice(0, Math.min(3, chosen.length)).map(card => {
    const ex = bestExample(card);
    const exercise = assemble(card.id, { jp: ex.jp, ko: ex.ko }, decoys) as AssembleQuestion;
    return { stage: 'assemble', card, exercise, scene: ex.scene, fallbackQuestion: cardFallbackQuestion(card) };
  });

  // 4단계: 한국어 상황 보고 말해 보기 (최대 3문장)
  const speakSteps: LessonStep[] = sentenceOrder.slice(0, Math.min(3, chosen.length)).map(card => {
    const example = bestExample(card);
    const hint = isPhrase(card) ? card.expression : isGrammar(card) ? card.pattern : `${card.word} (${card.reading})`;
    return { stage: 'speak', card, example, hint, fallbackQuestion: cardFallbackQuestion(card) };
  });

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title,
    subtitle,
    cards: chosen,
    steps: [...introSteps, ...drillSteps, ...assembleSteps, ...speakSteps],
  };
}

export function buildTrackLesson(catalog: LiteCatalog, track: LessonTrack, marks: Marks, studied: StudiedMap): LessonPlan {
  const pRanked = rankCandidates(catalog.phrases, marks, studied, true);
  const gRanked = rankCandidates(catalog.grammar, marks, studied, track === 'real');
  const vRanked = rankCandidates(catalog.vocab, marks, studied, track === 'real');

  const picked: LiteCard[] = [];
  const take = (list: LiteCard[], count: number) => {
    for (const card of list) {
      if (picked.length >= 5 || count <= 0) break;
      if (picked.some(item => item.id === card.id)) continue;
      picked.push(card);
      count--;
    }
  };

  if (track === 'real') {
    // 표현·예문 집중: 실전 회화 표현 3 + 문법 예문 1 + 실전 단어 예문 1
    take(pRanked, 3);
    take(gRanked, 1);
    take(vRanked, 1);
    take([...pRanked, ...gRanked, ...vRanked], 5 - picked.length);
    return buildLessonFromCards(picked, catalog, '실전 표현·예문 한 세트', '실제 대화에서 쓰는 표현과 예문을 문맥·조립·말하기로 익힙니다.');
  }

  // 균형 한 세트: 표현 2 + 문법 1 + 단어 2
  take(pRanked, 2);
  take(gRanked, 1);
  take(vRanked, 2);
  take([...pRanked, ...gRanked, ...vRanked], 5 - picked.length);
  return buildLessonFromCards(picked, catalog, '오늘 균형 한 세트', '표현·문법·단어를 모두 예문과 함께 한 번에 익힙니다.');
}

/** 묶음 카드 중 아직 외우지 않고 덜 본 카드를 우선 5장 고른다 */
export function pickBundleCards(cards: LiteCard[], marks: Marks, studied: StudiedMap, size = 5): LiteCard[] {
  return rankCandidates(cards, marks, studied, true).slice(0, size);
}

/** 오늘 화면의 '묶음 골라 배우기' 후보 생성 */
export function buildBundles(catalog: LiteCatalog, marks: Marks, studied: StudiedMap): BundleOption[] {
  const all: LiteCard[] = [...catalog.phrases, ...catalog.grammar, ...catalog.vocab];
  const remainingOf = (cards: LiteCard[]) => cards.filter(card => !marks.known.has(card.id) && !studied[card.id]).length;
  const bundles: BundleOption[] = [];

  // 1. 최근 추가된 날짜별 묶음 (최대 3개)
  const byDate = new Map<string, LiteCard[]>();
  for (const card of all) {
    if (!card.added) continue;
    const list = byDate.get(card.added) ?? [];
    list.push(card);
    byDate.set(card.added, list);
  }
  for (const [date, cards] of [...byDate.entries()].sort(([a], [b]) => b.localeCompare(a)).slice(0, 3)) {
    bundles.push({
      id: `date:${date}`,
      label: `${date.replaceAll('-', '.')} 추가 자료`,
      detail: `실전 누적 ${cards.length}개 중 5개`,
      cards,
      remaining: remainingOf(cards),
    });
  }

  // 2. 실생활 회화 표현 주제 묶음
  const spokenThemes = [
    { theme: '일상·상황별 표현', label: '일상 필수 회화' },
    { theme: '구어체', label: '자연스러운 구어체' },
    { theme: 'SNS·젊은 말투', label: 'SNS·요즘 말투' },
    { theme: '식당', label: '식당·주문 표현' },
    { theme: '가게·쇼핑', label: '가게·쇼핑 표현' },
    { theme: '교통', label: '교통·길 묻기' },
    { theme: '거절', label: '부드러운 거절' },
    { theme: '감사·호의', label: '감사·호의 표현' },
    { theme: '리액션', label: '자연스러운 리액션' },
    { theme: '위로·격려', label: '위로·격려 표현' },
  ];
  for (const entry of spokenThemes) {
    const cards = all.filter(card => card.theme === entry.theme);
    if (cards.length < 3) continue;
    bundles.push({
      id: `theme:${entry.theme}`,
      label: entry.label,
      detail: `${cards.length}개 중 최대 5개`,
      cards,
      remaining: remainingOf(cards),
    });
  }

  return bundles;
}
