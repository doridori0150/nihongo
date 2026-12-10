import { today } from '../lib/date';
import { buildBundles, type BundleOption, type LessonTrack, type LiteCatalog } from './lessonBuilder';
import type { MemoEntry } from './memo';
import type { DailyMap, Marks, Schedule, StudiedMap } from './progress';

export function Today({
  catalog,
  memo,
  schedule,
  marks,
  studied,
  daily,
  onStartTrack,
  onStartBundle,
  onOpenReview,
}: {
  catalog: LiteCatalog;
  memo: MemoEntry[];
  schedule: Schedule;
  marks: Marks;
  studied: StudiedMap;
  daily: DailyMap;
  onStartTrack: (track: LessonTrack) => void;
  onStartBundle: (bundle: BundleOption) => void;
  onOpenReview: () => void;
}) {
  const d = today();
  const memoDue = memo.filter(entry => entry.stage !== 4 && entry.due <= d).length;
  const memoActive = memo.filter(entry => entry.stage !== 4).length;
  const cardDue = Object.values(schedule).filter(card => card.due <= d).length;
  const totalDue = memoDue + cardDue;
  const lessonsToday = daily[d] ?? 0;
  const studiedCount = Object.keys(studied).length;
  const bundles = buildBundles(catalog, marks, studied);

  return (
    <div className="today-grid">
      <div className="section-head">
        <div>
          <h1>오늘 학습</h1>
          <p>
            오늘 마친 세트 {lessonsToday}개 · 레슨으로 익힌 항목 {studiedCount}개 · 외운 카드 {marks.known.size}개
          </p>
        </div>
      </div>

      <section className={`practice-panel today-review${totalDue > 0 ? ' has-due' : ''}`} aria-labelledby="today-review-title">
        <div className="today-step-label">1단계 · 기억 굳히기</div>
        <h2 id="today-review-title">
          {totalDue > 0 ? `오늘 복습할 항목이 ${totalDue}개 있습니다` : '오늘 예정된 복습을 마쳤습니다'}
        </h2>
        <p className="memo-guide">
          {totalDue > 0
            ? `암기 노트 ${memoDue}문제${cardDue > 0 ? ` · 담은 카드 ${cardDue}장` : ''}. 틀리거나 막힌 표현은 1일 → 7일 → 30일 간격으로 다시 나옵니다.`
            : memoActive > 0
              ? `현재 암기 노트에 ${memoActive}문제가 예정되어 있습니다. 다음 복습일에 자동으로 올라옵니다.`
              : '레슨이나 퀴즈에서 틀리거나 막힌 표현이 여기에 자동으로 모입니다.'}
        </p>
        <div className="actions">
          <button type="button" className={`button${totalDue > 0 ? ' primary' : ''}`} onClick={onOpenReview}>
            {totalDue > 0 ? `오늘 복습 시작 (${totalDue})` : '복습 노트 보기'}
          </button>
        </div>
      </section>

      <section className="practice-panel" aria-labelledby="today-lesson-title">
        <div className="today-step-label">2단계 · 새 표현·예문 익히기 (약 3~5분)</div>
        <h2 id="today-lesson-title">말하기 대신 예문 한 세트 끝내기</h2>
        <p className="memo-guide">
          한 세트(5개)를 <strong>문맥 보기 → 예문 빈칸 → 문장 조립 → 보고 말하기</strong> 4단계로 익힙니다.
          {marks.basket.size > 0 && ` 퀴즈 바구니에 담은 ${marks.basket.size}장을 먼저 포함합니다.`}
        </p>
        <div className="track-cards">
          <button type="button" className="button track-card primary" onClick={() => onStartTrack('real')}>
            <strong>실전 표현·예문 집중 (추천)</strong>
            <span>실제 일상·구어·최근 추가된 표현과 예문 중심으로 5개 학습</span>
          </button>
          <button type="button" className="button track-card" onClick={() => onStartTrack('balanced')}>
            <strong>균형 한 세트</strong>
            <span>표현 2 · 문법 1 · 단어 2를 모두 실전 예문과 함께 학습</span>
          </button>
        </div>
        <div className="actions">
          <a className="button" href="#quiz">10문제 퀴즈 풀기</a>
          <a className="button" href="#talk">상황 회화 연습</a>
        </div>
      </section>

      {bundles.length > 0 && (
        <section className="practice-panel today-bundles" aria-labelledby="today-bundles-title">
          <div className="today-step-label">주제·최근 자료별 5개 세트</div>
          <h2 id="today-bundles-title">원하는 상황 골라 배우기</h2>
          <p className="memo-guide">자주 쓸 상황이나 최근 추가한 표현 묶음을 바로 4단계 레슨으로 연습할 수 있습니다.</p>
          <div className="chat-presets">
            {bundles.map(bundle => (
              <button type="button" key={bundle.id} className="button chat-preset" onClick={() => onStartBundle(bundle)}>
                <strong>{bundle.label}</strong>
                <span>
                  {bundle.detail}
                  {bundle.remaining > 0 ? ` · 미학습 ${bundle.remaining}개` : ' · 한 바퀴 완료'}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
