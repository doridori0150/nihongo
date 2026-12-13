import { useMemo, useRef, useState } from 'react';
import { isPhrase, itemMeaning, itemTitle } from '../lib/content';
import { today } from '../lib/date';
import { kana, plain } from '../lib/jtext';
import { shuffle } from '../lib/quiz';
import { InkCanvas, InkPreview, type InkTool } from './InkCanvas';
import type { LiteCard, LiteCatalog } from './lessonBuilder';
import {
  NOTE_COLORS,
  NOTE_WIDTHS,
  SECTION_KEYS,
  createEmptyNote,
  noteFromLiteCard,
  noteHasAnyContent,
  parseImportedNotes,
  sectionHasContent,
  sectionLabels,
  sectionPlaceholders,
  speakNoteText,
  type GuideStyle,
  type InkStroke,
  type NoteLang,
  type NoteSectionKey,
  type StudyNote,
} from './noteStore';
import type { Marks, Schedule } from './progress';

type SubMode = 'write' | 'list' | 'quiz';
type LangFilter = 'all' | NoteLang;
type StatusFilter = 'all' | 'learning' | 'mastered';

interface QuizPreset {
  id: string;
  label: string;
  show: NoteSectionKey[];
}

const QUIZ_PRESETS: QuizPreset[] = [
  { id: 'front', label: '일본어·영어 → 요미가나·한국어', show: ['front'] },
  { id: 'meaning', label: '한국어 → 일본어·영어·요미가나', show: ['meaning'] },
  { id: 'reading', label: '요미가나·메모 → 일본어·한국어', show: ['reading'] },
  { id: 'front-meaning', label: '일본어·한국어 → 요미가나', show: ['front', 'meaning'] },
];

interface PenToolbarProps {
  tool: InkTool;
  colorIndex: number;
  widthIndex: number;
  guide: GuideStyle;
  penOnly: boolean;
  penDetected: boolean;
  onTool: (tool: InkTool) => void;
  onColor: (idx: number) => void;
  onWidth: (idx: number) => void;
  onGuide: (guide: GuideStyle) => void;
  onPenOnly: (next: boolean) => void;
  compact?: boolean;
}

function PenToolbar({
  tool,
  colorIndex,
  widthIndex,
  guide,
  penOnly,
  penDetected,
  onTool,
  onColor,
  onWidth,
  onGuide,
  onPenOnly,
  compact = false,
}: PenToolbarProps) {
  return (
    <div className={`ink-toolbar ${compact ? 'compact' : ''}`} role="toolbar" aria-label="필기 도구">
      <div className="ink-tool-group">
        <button
          type="button"
          className="save"
          aria-pressed={tool === 'pen'}
          onClick={() => onTool('pen')}
        >
          펜
        </button>
        <button
          type="button"
          className="save"
          aria-pressed={tool === 'eraser'}
          onClick={() => onTool('eraser')}
        >
          지우개
        </button>
      </div>

      <div className="ink-tool-group" aria-label="펜 색상">
        {NOTE_COLORS.map((color, idx) => (
          <button
            key={color.name}
            type="button"
            className="color-dot"
            aria-label={`색상 ${color.name}`}
            aria-pressed={tool === 'pen' && colorIndex === idx}
            style={{ backgroundColor: color.hex }}
            onClick={() => {
              onTool('pen');
              onColor(idx);
            }}
          />
        ))}
      </div>

      <div className="ink-tool-group" aria-label="펜 굵기">
        {NOTE_WIDTHS.map((w, idx) => (
          <button
            key={w.name}
            type="button"
            className="save"
            aria-pressed={widthIndex === idx}
            onClick={() => {
              onTool('pen');
              onWidth(idx);
            }}
          >
            {w.name}
          </button>
        ))}
      </div>

      <div className="ink-tool-group" aria-label="종이 줄">
        {(
          [
            ['lines', '가로줄'],
            ['grid', '한자칸'],
            ['blank', '무지'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="save"
            aria-pressed={guide === id}
            onClick={() => onGuide(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="save palm-toggle"
        aria-pressed={penOnly}
        onClick={() => onPenOnly(!penOnly)}
        title="켜면 손가락·손바닥 터치는 무시하고 애플펜슬(또는 마우스)만 필기됩니다"
      >
        {penOnly ? '펜 전용 켜짐 (손바닥 방지)' : '손가락+펜 필기'}
        {penDetected && ' · 애플펜슬'}
      </button>
    </div>
  );
}

interface ActiveQuiz {
  deck: StudyNote[];
  index: number;
  show: Set<NoteSectionKey>;
  revealed: boolean;
  passed: StudyNote[];
  failed: StudyNote[];
}

export function Notebook({
  notes,
  catalog,
  schedule,
  marks,
  onSave,
  onDelete,
  onRate,
  onToggleMastered,
  onImport,
}: {
  notes: StudyNote[];
  catalog?: LiteCatalog;
  schedule: Schedule;
  marks: Marks;
  onSave: (note: StudyNote) => void;
  onDelete: (id: string) => void;
  onRate: (id: string, passed: boolean) => void;
  onToggleMastered: (id: string, mastered: boolean) => void;
  onImport: (incoming: StudyNote[]) => void;
}) {
  const [mode, setMode] = useState<SubMode>(() => (notes.length > 0 ? 'list' : 'write'));
  const [statusMessage, setStatusMessage] = useState('');
  const [deletedNote, setDeletedNote] = useState<StudyNote | null>(null);

  // Shared pen settings across writer and quiz scratchpad
  const [tool, setTool] = useState<InkTool>('pen');
  const [colorIndex, setColorIndex] = useState(0);
  const [widthIndex, setWidthIndex] = useState(1);
  const [guide, setGuide] = useState<GuideStyle>('lines');
  const [penOnly, setPenOnly] = useState(false);
  const [penDetected, setPenDetected] = useState(false);

  // Write / edit state
  const [draft, setDraft] = useState<StudyNote>(() => createEmptyNote('ja'));
  const [editingExisting, setEditingExisting] = useState(false);

  // List filter & peek state
  const [langFilter, setLangFilter] = useState<LangFilter>('all');
  const [groupFilter, setGroupFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');
  const [hiddenCols, setHiddenCols] = useState<Set<NoteSectionKey>>(() => new Set());
  const [peekedCells, setPeekedCells] = useState<Set<string>>(() => new Set());
  const [showLitePicker, setShowLitePicker] = useState(false);
  const [liteTab, setLiteTab] = useState<'saved' | 'vocab' | 'grammar' | 'phrases'>('saved');
  const [liteQuery, setLiteQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Quiz setup & runner state
  const [quizLang, setQuizLang] = useState<LangFilter>('all');
  const [quizGroup, setQuizGroup] = useState('');
  const [quizStatus, setQuizStatus] = useState<'all' | 'learning'>('all');
  const [quizShow, setQuizShow] = useState<Set<NoteSectionKey>>(() => new Set(['front']));
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [scratchOpen, setScratchOpen] = useState(true);
  const [scratchStrokes, setScratchStrokes] = useState<InkStroke[]>([]);

  const handlePenDetected = () => {
    if (!penDetected) {
      setPenDetected(true);
      setPenOnly(true);
    }
  };

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) if (n.group.trim()) set.add(n.group.trim());
    return [...set].sort((a, b) => a.localeCompare(b, 'ko'));
  }, [notes]);

  const noteSourceIds = useMemo(
    () => new Set(notes.map(n => n.sourceId).filter((id): id is string => Boolean(id))),
    [notes],
  );

  const jaCount = notes.filter(n => n.lang === 'ja').length;
  const enCount = notes.filter(n => n.lang === 'en').length;

  // Filtered notes for list
  const filteredNotes = useMemo(() => {
    const q = query.trim().normalize('NFKC').toLowerCase();
    return notes.filter(note => {
      if (langFilter !== 'all' && note.lang !== langFilter) return false;
      if (groupFilter && note.group !== groupFilter) return false;
      if (statusFilter === 'learning' && note.mastered) return false;
      if (statusFilter === 'mastered' && !note.mastered) return false;
      if (!q) return true;
      return [note.group, note.front.text, note.reading.text, note.meaning.text].some(t =>
        t.normalize('NFKC').toLowerCase().includes(q),
      );
    });
  }, [notes, langFilter, groupFilter, statusFilter, query]);

  // Eligible cards for quiz settings
  const quizEligible = useMemo(() => {
    const hiddenKeys = SECTION_KEYS.filter(k => !quizShow.has(k));
    if (quizShow.size === 0 || hiddenKeys.length === 0) return [];
    return notes.filter(note => {
      if (quizLang !== 'all' && note.lang !== quizLang) return false;
      if (quizGroup && note.group !== quizGroup) return false;
      if (quizStatus === 'learning' && note.mastered) return false;
      const hasPrompt = [...quizShow].some(k => sectionHasContent(note[k]));
      const hasAnswer = hiddenKeys.some(k => sectionHasContent(note[k]));
      return hasPrompt && hasAnswer;
    });
  }, [notes, quizLang, quizGroup, quizStatus, quizShow]);

  // Lite catalog cards for import picker
  const liteCandidates = useMemo(() => {
    if (!catalog) return [];
    const all: LiteCard[] = [...catalog.vocab, ...catalog.grammar, ...catalog.phrases];
    const base =
      liteTab === 'saved'
        ? all.filter(c => Boolean(schedule[c.id]) || marks.basket.has(c.id))
        : catalog[liteTab];
    const q = liteQuery.trim().normalize('NFKC').toLowerCase();
    const list = q
      ? base.filter(c =>
          [itemTitle(c), itemMeaning(c), isPhrase(c) ? `${plain(c.jp)} ${kana(c.jp)}` : '', c.theme, c.level].some(
            t => t.normalize('NFKC').toLowerCase().includes(q),
          ),
        )
      : base;
    return list.slice(0, 30);
  }, [catalog, liteTab, liteQuery, schedule, marks]);

  function startNewDraft(lang: NoteLang = draft.lang, group = draft.group) {
    setDraft(createEmptyNote(lang, group));
    setEditingExisting(false);
    setMode('write');
    setStatusMessage('');
  }

  function startEditNote(note: StudyNote) {
    setDraft({
      ...note,
      front: { text: note.front.text, strokes: [...note.front.strokes] },
      reading: { text: note.reading.text, strokes: [...note.reading.strokes] },
      meaning: { text: note.meaning.text, strokes: [...note.meaning.strokes] },
    });
    setEditingExisting(true);
    setMode('write');
    setStatusMessage('');
    window.scrollTo(0, 0);
  }

  function switchDraftLang(nextLang: NoteLang) {
    setDraft(prev => {
      const isDefaultGroup =
        !prev.group.trim() || prev.group === '일본어 노트' || prev.group === '영어 노트';
      return {
        ...prev,
        lang: nextLang,
        group: isDefaultGroup ? (nextLang === 'ja' ? '일본어 노트' : '영어 노트') : prev.group,
      };
    });
  }

  function updateDraftSection(key: NoteSectionKey, patch: Partial<{ text: string; strokes: InkStroke[] }>) {
    setDraft(prev => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  }

  function undoSection(key: NoteSectionKey) {
    setDraft(prev => {
      const list = prev[key].strokes;
      if (!list.length) return prev;
      return { ...prev, [key]: { ...prev[key], strokes: list.slice(0, -1) } };
    });
  }

  function clearSection(key: NoteSectionKey) {
    setDraft(prev => ({ ...prev, [key]: { ...prev[key], strokes: [] } }));
  }

  function commitDraft(continueWriting: boolean) {
    if (!noteHasAnyContent(draft)) return;
    const cleaned: StudyNote = {
      ...draft,
      group: draft.group.trim() || (draft.lang === 'ja' ? '일본어 노트' : '영어 노트'),
      updatedAt: Date.now(),
    };
    onSave(cleaned);
    setDeletedNote(null);
    if (continueWriting) {
      setDraft(createEmptyNote(cleaned.lang, cleaned.group));
      setEditingExisting(false);
      setStatusMessage('카드를 저장했어요! 이어서 새 카드를 써 보세요.');
      window.scrollTo(0, 0);
    } else {
      setEditingExisting(false);
      setMode('list');
      setStatusMessage(editingExisting ? '카드를 수정했어요.' : '카드를 노트에 저장했어요.');
    }
  }

  function handleDelete(note: StudyNote) {
    onDelete(note.id);
    setDeletedNote(note);
    setStatusMessage('');
  }

  function restoreDeleted() {
    if (!deletedNote) return;
    onSave(deletedNote);
    setDeletedNote(null);
    setStatusMessage('삭제한 카드를 되돌렸어요.');
  }

  function addFromLite(card: LiteCard, openEditor = false) {
    const converted = noteFromLiteCard(card);
    onSave(converted);
    setStatusMessage(`「${itemTitle(card)}」 카드를 노트에 담았어요.`);
    if (openEditor) startEditNote(converted);
  }

  function toggleHiddenCol(col: NoteSectionKey) {
    setHiddenCols(prev => {
      const next = new Set(prev);
      if (next.has(col)) next.delete(col);
      else next.add(col);
      return next;
    });
    setPeekedCells(new Set());
  }

  function togglePeek(cellKey: string) {
    setPeekedCells(prev => {
      const next = new Set(prev);
      if (next.has(cellKey)) next.delete(cellKey);
      else next.add(cellKey);
      return next;
    });
  }

  function toggleQuizShow(col: NoteSectionKey) {
    setQuizShow(prev => {
      const next = new Set(prev);
      if (next.has(col)) {
        if (next.size <= 1) return prev; // 최소 1칸은 문제로 보여야 함
        next.delete(col);
      } else {
        if (next.size >= SECTION_KEYS.length - 1) return prev; // 최소 1칸은 정답으로 가려야 함
        next.add(col);
      }
      return next;
    });
  }

  function startQuiz(deckInput?: StudyNote[], customShow?: Set<NoteSectionKey>) {
    const showSet = customShow ?? quizShow;
    const pool = deckInput ?? quizEligible;
    if (!pool.length) return;
    setActiveQuiz({
      deck: shuffle(pool),
      index: 0,
      show: new Set(showSet),
      revealed: false,
      passed: [],
      failed: [],
    });
    setScratchStrokes([]);
    setMode('quiz');
    window.scrollTo(0, 0);
  }

  function answerQuiz(passed: boolean) {
    if (!activeQuiz) return;
    const current = activeQuiz.deck[activeQuiz.index];
    onRate(current.id, passed);
    setActiveQuiz(prev => {
      if (!prev) return null;
      return {
        ...prev,
        index: prev.index + 1,
        revealed: false,
        passed: passed ? [...prev.passed, current] : prev.passed,
        failed: passed ? prev.failed : [...prev.failed, current],
      };
    });
    setScratchStrokes([]);
  }

  function exportBackup() {
    const payload = { version: 1, exportedAt: new Date().toISOString(), notes };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nihongo-notebook-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage(`카드 ${notes.length}장을 백업 파일로 저장했어요.`);
  }

  async function handleImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const incoming = parseImportedNotes(parsed);
      if (!incoming.length) {
        setStatusMessage('불러올 수 있는 카드가 파일에 없어요.');
        return;
      }
      onImport(incoming);
      setStatusMessage(`백업에서 카드 ${incoming.length}장을 불러왔어요.`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : '백업 파일을 읽지 못했어요.');
    }
  }

  const draftLabels = sectionLabels(draft.lang);
  const draftPlaceholders = sectionPlaceholders(draft.lang);
  const canSaveDraft = noteHasAnyContent(draft);

  return (
    <div className="notebook-root">
      <div className="section-head">
        <div>
          <h1>필기노트</h1>
          <p>
            저장된 카드 {notes.length}장 · 일본어 {jaCount} · 영어 {enCount} · 애플펜슬로 쓰고 섹션별 랜덤 문제 풀기
          </p>
        </div>
        <div className="actions review-actions">
          <button
            type="button"
            className={`button ${mode === 'write' ? 'primary' : ''}`}
            onClick={() => {
              setActiveQuiz(null);
              if (mode !== 'write') startNewDraft();
            }}
          >
            새 카드 쓰기
          </button>
          <button
            type="button"
            className={`button ${mode === 'list' ? 'primary' : ''}`}
            onClick={() => {
              setActiveQuiz(null);
              setMode('list');
            }}
          >
            내 노트 ({notes.length})
          </button>
          <button
            type="button"
            className={`button ${mode === 'quiz' ? 'primary' : ''}`}
            onClick={() => setMode('quiz')}
          >
            랜덤 문제
          </button>
        </div>
      </div>

      {statusMessage && (
        <p className="sync-status" role="status">
          {statusMessage}
        </p>
      )}
      {deletedNote && (
        <p className="sync-status" role="status">
          카드를 삭제했어요.{' '}
          <button type="button" className="save" onClick={restoreDeleted}>
            되돌리기
          </button>
        </p>
      )}

      {/* 1. 쓰기 / 수정 화면 */}
      {mode === 'write' && (
        <section className="note-editor">
          <div className="note-editor-meta">
            <div className="actions mode-picker" style={{ marginBottom: 0 }}>
              <button
                type="button"
                className={`button ${draft.lang === 'ja' ? 'primary' : ''}`}
                onClick={() => switchDraftLang('ja')}
              >
                일본어 (일본어 · 요미가나 · 한국어)
              </button>
              <button
                type="button"
                className={`button ${draft.lang === 'en' ? 'primary' : ''}`}
                onClick={() => switchDraftLang('en')}
              >
                영어 (영어 · 발음·메모 · 한국어)
              </button>
            </div>

            <div className="note-group-row">
              <label htmlFor="note-group-input">묶음 이름</label>
              <input
                id="note-group-input"
                type="text"
                value={draft.group}
                onChange={e => setDraft(prev => ({ ...prev, group: e.target.value }))}
                placeholder={draft.lang === 'ja' ? '예: 일본어 단어, JLPT N2' : '예: 영어 회화, 토익 단어'}
              />
              {groups.length > 0 && (
                <div className="note-group-chips">
                  {groups.slice(0, 8).map(g => (
                    <button
                      key={g}
                      type="button"
                      className="save"
                      aria-pressed={draft.group === g}
                      onClick={() => setDraft(prev => ({ ...prev, group: g }))}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <PenToolbar
            tool={tool}
            colorIndex={colorIndex}
            widthIndex={widthIndex}
            guide={guide}
            penOnly={penOnly}
            penDetected={penDetected}
            onTool={setTool}
            onColor={setColorIndex}
            onWidth={setWidthIndex}
            onGuide={setGuide}
            onPenOnly={setPenOnly}
          />

          <div className="note-sections-editor">
            {SECTION_KEYS.map((key, idx) => {
              const sec = draft[key];
              return (
                <div className="note-section-panel" key={key}>
                  <div className="note-section-head">
                    <span className="note-section-badge">
                      {idx + 1}. {draftLabels[key]}
                    </span>
                    <div className="note-section-controls">
                      {key === 'front' && sec.text.trim() && (
                        <button
                          type="button"
                          className="save"
                          onClick={() => speakNoteText(sec.text, draft.lang)}
                        >
                          🔊 듣기
                        </button>
                      )}
                      <button
                        type="button"
                        className="save"
                        disabled={!sec.strokes.length}
                        onClick={() => undoSection(key)}
                      >
                        되돌리기
                      </button>
                      <button
                        type="button"
                        className="save"
                        disabled={!sec.strokes.length}
                        onClick={() => clearSection(key)}
                      >
                        필기 지우기
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    className="note-text-input"
                    lang={key === 'meaning' ? 'ko' : draft.lang}
                    value={sec.text}
                    onChange={e => updateDraftSection(key, { text: e.target.value })}
                    placeholder={draftPlaceholders[key]}
                    aria-label={`${draftLabels[key]} 글자 입력`}
                  />

                  <InkCanvas
                    strokes={sec.strokes}
                    onChange={next => updateDraftSection(key, { strokes: next })}
                    tool={tool}
                    colorIndex={colorIndex}
                    widthIndex={widthIndex}
                    guide={guide}
                    penOnly={penOnly}
                    onPenDetected={handlePenDetected}
                    placeholder={`여기에 ${draftLabels[key]} 필기`}
                    ariaLabel={`${draftLabels[key]} 필기 칸`}
                  />
                </div>
              );
            })}
          </div>

          <div className="actions note-save-bar">
            <button
              type="button"
              className="button primary"
              disabled={!canSaveDraft}
              onClick={() => commitDraft(true)}
            >
              {editingExisting ? '수정하고 새 카드 쓰기' : '저장하고 다음 카드 쓰기'}
            </button>
            <button
              type="button"
              className="button"
              disabled={!canSaveDraft}
              onClick={() => commitDraft(false)}
            >
              {editingExisting ? '수정 완료' : '저장 후 목록 보기'}
            </button>
            {editingExisting && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  setEditingExisting(false);
                  setMode('list');
                }}
              >
                취소
              </button>
            )}
            {!canSaveDraft && (
              <span className="scene-text">세 칸 중 한 곳 이상 필기하거나 글자를 입력해 주세요.</span>
            )}
          </div>
        </section>
      )}

      {/* 2. 내 노트 목록 + 데일리 일본어 불러오기 */}
      {mode === 'list' && (
        <section className="note-list-view">
          <div className="note-list-toolbar">
            <div className="actions" style={{ marginTop: 0 }}>
              {catalog && (
                <button
                  type="button"
                  className="button"
                  aria-pressed={showLitePicker}
                  onClick={() => setShowLitePicker(!showLitePicker)}
                >
                  {showLitePicker ? '불러오기 닫기' : '+ 데일리 일본어에서 불러오기'}
                </button>
              )}
              <button type="button" className="button" disabled={!notes.length} onClick={exportBackup}>
                백업 저장
              </button>
              <button type="button" className="button" onClick={() => fileInputRef.current?.click()}>
                백업 불러오기
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                hidden
                onChange={e => void handleImportFile(e)}
              />
            </div>

            <div className="note-peek-toggles">
              <span className="scene-text">목록 가리기:</span>
              {(
                [
                  ['front', '1. 일본어·영어'],
                  ['reading', '2. 요미가나·메모'],
                  ['meaning', '3. 한국어'],
                ] as const
              ).map(([col, label]) => (
                <button
                  key={col}
                  type="button"
                  className="save"
                  aria-pressed={hiddenCols.has(col)}
                  onClick={() => toggleHiddenCol(col)}
                >
                  {hiddenCols.has(col) ? `${label} 숨김` : label}
                </button>
              ))}
            </div>
          </div>

          {showLitePicker && catalog && (
            <div className="practice-panel note-lite-picker">
              <div className="card-meta">
                <span>데일리 일본어 Lite 자료를 3섹션 노트 카드로 가져오기</span>
              </div>
              <div className="actions" style={{ marginTop: 10 }}>
                {(
                  [
                    ['saved', '복습·바구니 카드'],
                    ['vocab', `단어 (${catalog.vocab.length})`],
                    ['grammar', `문법 (${catalog.grammar.length})`],
                    ['phrases', `표현 (${catalog.phrases.length})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className="save"
                    aria-pressed={liteTab === id}
                    onClick={() => setLiteTab(id)}
                  >
                    {label}
                  </button>
                ))}
                <input
                  type="search"
                  value={liteQuery}
                  onChange={e => setLiteQuery(e.target.value)}
                  placeholder="단어·읽기·뜻 검색"
                  aria-label="데일리 일본어 카드 검색"
                  className="note-lite-search"
                />
              </div>

              {liteCandidates.length === 0 ? (
                <p className="scene-text" style={{ marginTop: 12 }}>
                  {liteTab === 'saved'
                    ? '복습에 담거나 퀴즈 바구니에 넣은 카드가 아직 없어요. 위의 단어·문법·표현 탭에서 골라 보세요.'
                    : '검색 결과가 없어요.'}
                </p>
              ) : (
                <ul className="saved-list note-lite-list">
                  {liteCandidates.map(card => {
                    const already = noteSourceIds.has(card.id);
                    return (
                      <li key={card.id}>
                        <div className="note-lite-item-text">
                          <strong lang="ja">{itemTitle(card)}</strong>
                          <span className="scene-text">
                            {' '}
                            · {card.level} · {itemMeaning(card)}
                          </span>
                        </div>
                        <div className="actions" style={{ marginTop: 0 }}>
                          <button
                            type="button"
                            className="save"
                            aria-pressed={already}
                            onClick={() => addFromLite(card, false)}
                          >
                            {already ? '다시 담기' : '노트에 추가'}
                          </button>
                          <button
                            type="button"
                            className="save"
                            onClick={() => addFromLite(card, true)}
                          >
                            담고 바로 필기
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <div className="listing-filters note-filters">
            <select
              aria-label="언어 필터"
              value={langFilter}
              onChange={e => setLangFilter(e.target.value as LangFilter)}
            >
              <option value="all">전체 언어 ({notes.length})</option>
              <option value="ja">일본어 ({jaCount})</option>
              <option value="en">영어 ({enCount})</option>
            </select>
            <select
              aria-label="묶음 필터"
              value={groupFilter}
              onChange={e => setGroupFilter(e.target.value)}
            >
              <option value="">전체 묶음</option>
              {groups.map(g => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              aria-label="암기 상태 필터"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as StatusFilter)}
            >
              <option value="all">전체 상태</option>
              <option value="learning">외우는 중</option>
              <option value="mastered">외움</option>
            </select>
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="글자·묶음 검색"
              aria-label="노트 검색"
            />
          </div>

          {filteredNotes.length === 0 ? (
            <div className="empty" role="status">
              {notes.length === 0 ? (
                <>
                  아직 저장한 필기 카드가 없어요.{' '}
                  <button type="button" className="button primary" onClick={() => startNewDraft('ja')}>
                    첫 카드 쓰기
                  </button>
                </>
              ) : (
                '조건에 맞는 카드가 없어요.'
              )}
            </div>
          ) : (
            <div className="note-cards-grid">
              {filteredNotes.map(note => {
                const labels = sectionLabels(note.lang);
                return (
                  <article
                    className="study-card note-card"
                    key={note.id}
                    data-lang={note.lang}
                    data-known={note.mastered || undefined}
                  >
                    <div className="card-meta">
                      <span>
                        <strong className="note-lang-pill">{note.lang === 'ja' ? '일본어' : '영어'}</strong>{' '}
                        {note.group}
                        {note.mastered && ' · 외움'}
                        {!note.mastered && note.failCount > 0 && ` · 다시 볼 카드`}
                      </span>
                      <div className="note-card-top-actions">
                        {note.front.text.trim() && (
                          <button
                            type="button"
                            className="speak"
                            aria-label="발음 듣기"
                            onClick={() => speakNoteText(note.front.text, note.lang)}
                          >
                            🔊
                          </button>
                        )}
                        <button type="button" className="save" onClick={() => startEditNote(note)}>
                          수정
                        </button>
                        <button type="button" className="save" onClick={() => handleDelete(note)}>
                          삭제
                        </button>
                      </div>
                    </div>

                    <div className="note-card-sections">
                      {SECTION_KEYS.map(col => {
                        const sec = note[col];
                        const has = sectionHasContent(sec);
                        const cellKey = `${note.id}:${col}`;
                        const masked = hiddenCols.has(col) && !peekedCells.has(cellKey) && has;
                        return (
                          <div className="note-card-row" key={col}>
                            <div className="note-row-label">{labels[col]}</div>
                            {!has ? (
                              <div className="note-row-empty">—</div>
                            ) : masked ? (
                              <button
                                type="button"
                                className="masked-text note-masked-cell"
                                onClick={() => togglePeek(cellKey)}
                              >
                                {labels[col]} 눌러서 확인
                              </button>
                            ) : (
                              <div
                                className="note-row-content"
                                onClick={hiddenCols.has(col) ? () => togglePeek(cellKey) : undefined}
                              >
                                {sec.text.trim() && (
                                  <div
                                    className={`note-row-text ${col === 'front' ? 'is-front' : ''}`}
                                    lang={col === 'meaning' ? 'ko' : note.lang}
                                  >
                                    {sec.text}
                                  </div>
                                )}
                                {sec.strokes.length > 0 && <InkPreview strokes={sec.strokes} />}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="card-marks">
                      <button
                        type="button"
                        className="save"
                        aria-pressed={note.mastered}
                        onClick={() => onToggleMastered(note.id, !note.mastered)}
                      >
                        {note.mastered ? '외움 취소' : '외웠어요'}
                      </button>
                      <button
                        type="button"
                        className="save"
                        onClick={() => {
                          setQuizLang(note.lang);
                          setQuizGroup(note.group);
                          setQuizStatus('all');
                          setMode('quiz');
                          setActiveQuiz(null);
                        }}
                      >
                        이 묶음 랜덤 문제
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. 섹션별 랜덤 문제 */}
      {mode === 'quiz' && !activeQuiz && (
        <section className="practice-panel note-quiz-setup">
          <h2>섹션별 랜덤 문제 설정</h2>
          <p className="memo-guide">
            보여 줄 칸(문제)과 가릴 칸(정답)을 자유롭게 고를 수 있어요. 문제를 보면서 애플펜슬로 직접 써 보고 정답을 확인해 보세요.
          </p>

          <div className="note-quiz-block">
            <div className="today-step-label">1. 출제 범위</div>
            <div className="listing-filters note-quiz-filters">
              <select
                aria-label="문제 언어"
                value={quizLang}
                onChange={e => setQuizLang(e.target.value as LangFilter)}
              >
                <option value="all">전체 언어 ({notes.length})</option>
                <option value="ja">일본어만 ({jaCount})</option>
                <option value="en">영어만 ({enCount})</option>
              </select>
              <select
                aria-label="문제 묶음"
                value={quizGroup}
                onChange={e => setQuizGroup(e.target.value)}
              >
                <option value="">전체 묶음</option>
                {groups.map(g => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <select
                aria-label="문제 상태"
                value={quizStatus}
                onChange={e => setQuizStatus(e.target.value as 'all' | 'learning')}
              >
                <option value="all">전체 카드</option>
                <option value="learning">못 외운 카드만</option>
              </select>
            </div>
          </div>

          <div className="note-quiz-block">
            <div className="today-step-label">2. 빠른 섹션 조합</div>
            <div className="actions" style={{ marginTop: 8 }}>
              {QUIZ_PRESETS.map(preset => {
                const selected =
                  preset.show.length === quizShow.size && preset.show.every(k => quizShow.has(k));
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className="save"
                    aria-pressed={selected}
                    onClick={() => setQuizShow(new Set(preset.show))}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="note-quiz-block">
            <div className="today-step-label">3. 섹션별로 직접 고르기 (눌러서 문제/정답 전환)</div>
            <div className="note-section-picker">
              {(
                [
                  ['front', quizLang === 'en' ? '1. 영어' : quizLang === 'ja' ? '1. 일본어' : '1. 일본어 / 영어'],
                  [
                    'reading',
                    quizLang === 'en' ? '2. 발음·메모' : quizLang === 'ja' ? '2. 요미가나' : '2. 요미가나 / 발음·메모',
                  ],
                  ['meaning', '3. 한국어'],
                ] as const
              ).map(([col, label]) => {
                const isPrompt = quizShow.has(col);
                return (
                  <button
                    key={col}
                    type="button"
                    className={`button note-section-toggle ${isPrompt ? 'primary' : ''}`}
                    onClick={() => toggleQuizShow(col)}
                  >
                    <span>{label}</span>
                    <small>{isPrompt ? '문제 (보이기)' : '정답 (가리기)'}</small>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="actions">
            <button
              type="button"
              className="button primary"
              disabled={!quizEligible.length}
              onClick={() => startQuiz()}
            >
              랜덤 문제 시작 ({quizEligible.length}장)
            </button>
            {notes.length === 0 && (
              <button type="button" className="button" onClick={() => startNewDraft('ja')}>
                카드 먼저 쓰기
              </button>
            )}
          </div>
          {notes.length > 0 && quizEligible.length === 0 && (
            <p className="scene-text" style={{ marginTop: 10 }}>
              선택한 문제·정답 칸에 내용이 있는 카드가 없어요. 범위나 섹션 조합을 바꿔 보세요.
            </p>
          )}
        </section>
      )}

      {/* 3-B. 랜덤 문제 진행 화면 */}
      {mode === 'quiz' && activeQuiz && activeQuiz.index < activeQuiz.deck.length && (() => {
        const card = activeQuiz.deck[activeQuiz.index];
        const labels = sectionLabels(card.lang);
        const promptKeys = SECTION_KEYS.filter(k => activeQuiz.show.has(k));
        const answerKeys = SECTION_KEYS.filter(k => !activeQuiz.show.has(k));
        const progressPct = Math.round(((activeQuiz.index + 1) / activeQuiz.deck.length) * 100);

        return (
          <section className="lesson-shell note-quiz-runner">
            <div className="lesson-topbar">
              <div>
                <div className="today-step-label">
                  {card.lang === 'ja' ? '일본어' : '영어'} · {card.group} · {activeQuiz.index + 1} /{' '}
                  {activeQuiz.deck.length}
                </div>
              </div>
              <div className="actions" style={{ marginTop: 0 }}>
                <button
                  type="button"
                  className="save"
                  onClick={() => {
                    setActiveQuiz(null);
                    startEditNote(card);
                  }}
                >
                  이 카드 수정
                </button>
                <button type="button" className="save" onClick={() => setActiveQuiz(null)}>
                  그만하기
                </button>
              </div>
            </div>

            <div className="lesson-progress" aria-hidden="true">
              <div className="lesson-progress-bar" style={{ width: `${progressPct}%` }} />
            </div>

            <article className="practice-panel note-quiz-card">
              <div className="note-quiz-part">
                <div className="today-step-label">문제</div>
                {promptKeys.map(col => {
                  const sec = card[col];
                  if (!sectionHasContent(sec)) return null;
                  return (
                    <div className="note-quiz-section" key={col}>
                      <div className="card-meta">
                        <span>{labels[col]}</span>
                        {col === 'front' && sec.text.trim() && (
                          <button
                            type="button"
                            className="speak"
                            onClick={() => speakNoteText(sec.text, card.lang)}
                          >
                            🔊 듣기
                          </button>
                        )}
                      </div>
                      {sec.text.trim() && (
                        <div
                          className={`note-quiz-text ${col === 'front' ? 'is-front' : ''}`}
                          lang={col === 'meaning' ? 'ko' : card.lang}
                        >
                          {sec.text}
                        </div>
                      )}
                      {sec.strokes.length > 0 && <InkPreview strokes={sec.strokes} className="is-quiz" />}
                    </div>
                  );
                })}
              </div>

              {/* 애플펜슬 연습 필기장 */}
              <div className="note-scratch-wrap">
                <div className="note-section-head">
                  <span className="note-section-badge">직접 써 보기 (연습장)</span>
                  <div className="note-section-controls">
                    <button
                      type="button"
                      className="save"
                      disabled={!scratchStrokes.length}
                      onClick={() => setScratchStrokes(prev => prev.slice(0, -1))}
                    >
                      되돌리기
                    </button>
                    <button
                      type="button"
                      className="save"
                      disabled={!scratchStrokes.length}
                      onClick={() => setScratchStrokes([])}
                    >
                      지우기
                    </button>
                    <button
                      type="button"
                      className="save"
                      aria-pressed={scratchOpen}
                      onClick={() => setScratchOpen(!scratchOpen)}
                    >
                      {scratchOpen ? '연습장 접기' : '연습장 열기'}
                    </button>
                  </div>
                </div>

                {scratchOpen && (
                  <>
                    <PenToolbar
                      compact
                      tool={tool}
                      colorIndex={colorIndex}
                      widthIndex={widthIndex}
                      guide={guide}
                      penOnly={penOnly}
                      penDetected={penDetected}
                      onTool={setTool}
                      onColor={setColorIndex}
                      onWidth={setWidthIndex}
                      onGuide={setGuide}
                      onPenOnly={setPenOnly}
                    />
                    <InkCanvas
                      strokes={scratchStrokes}
                      onChange={setScratchStrokes}
                      tool={tool}
                      colorIndex={colorIndex}
                      widthIndex={widthIndex}
                      guide={guide}
                      penOnly={penOnly}
                      onPenDetected={handlePenDetected}
                      placeholder="정답을 떠올리며 애플펜슬로 써 보세요"
                      ariaLabel="정답 연습 필기장"
                    />
                  </>
                )}
              </div>

              {/* 정답 확인 영역 */}
              {!activeQuiz.revealed ? (
                <div className="actions">
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => setActiveQuiz(prev => (prev ? { ...prev, revealed: true } : null))}
                  >
                    정답 확인
                  </button>
                </div>
              ) : (
                <div className="note-quiz-answer">
                  <div className="today-step-label">정답</div>
                  {answerKeys.map(col => {
                    const sec = card[col];
                    return (
                      <div className="note-quiz-section" key={col}>
                        <div className="card-meta">
                          <span>{labels[col]}</span>
                          {col === 'front' && sec.text.trim() && (
                            <button
                              type="button"
                              className="speak"
                              onClick={() => speakNoteText(sec.text, card.lang)}
                            >
                              🔊 듣기
                            </button>
                          )}
                        </div>
                        {!sectionHasContent(sec) ? (
                          <div className="note-row-empty">비어 있음</div>
                        ) : (
                          <>
                            {sec.text.trim() && (
                              <div
                                className={`note-quiz-text ${col === 'front' ? 'is-front' : ''}`}
                                lang={col === 'meaning' ? 'ko' : card.lang}
                              >
                                {sec.text}
                              </div>
                            )}
                            {sec.strokes.length > 0 && <InkPreview strokes={sec.strokes} className="is-quiz" />}
                          </>
                        )}
                      </div>
                    );
                  })}

                  <div className="actions">
                    <button type="button" className="button" onClick={() => answerQuiz(false)}>
                      다시 볼래요 (틀림)
                    </button>
                    <button type="button" className="button primary" onClick={() => answerQuiz(true)}>
                      외웠어요 (통과)
                    </button>
                  </div>
                </div>
              )}
            </article>
          </section>
        );
      })()}

      {/* 3-C. 랜덤 문제 완료 화면 */}
      {mode === 'quiz' && activeQuiz && activeQuiz.index >= activeQuiz.deck.length && (
        <section className="practice-panel">
          <div className="today-step-label">랜덤 문제 완료</div>
          <h2>
            총 {activeQuiz.deck.length}장 중 {activeQuiz.passed.length}장 통과!
          </h2>
          <p className="memo-guide">
            {activeQuiz.failed.length > 0
              ? `다시 볼 카드가 ${activeQuiz.failed.length}장 있어요. 바로 한 번 더 풀어 볼까요?`
              : '이번 세트 카드를 모두 통과했어요!'}
          </p>
          <div className="actions">
            {activeQuiz.failed.length > 0 && (
              <button
                type="button"
                className="button primary"
                onClick={() => startQuiz(activeQuiz.failed, activeQuiz.show)}
              >
                틀린 카드만 다시 풀기 ({activeQuiz.failed.length}장)
              </button>
            )}
            <button
              type="button"
              className="button"
              onClick={() => startQuiz(activeQuiz.deck, activeQuiz.show)}
            >
              전체 다시 섞어 풀기
            </button>
            <button type="button" className="button" onClick={() => setActiveQuiz(null)}>
              설정으로 돌아가기
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
