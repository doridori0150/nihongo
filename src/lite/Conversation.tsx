import { useState, type FormEvent } from 'react';
import { JP, Speak } from '../components/JP';
import type { ChatTurn, Turn } from '../lib/ai';
import type { Opinion, Phrase, Roleplay, Situation } from '../lib/content';
import { CliChat } from './CliChat';

type Line = ChatTurn & { ko?: string; correction?: Turn['correction'] };

function SpeakingPrompt({ phrase }: { phrase: Phrase }) {
  const [reveal, setReveal] = useState(false);
  return <div className="practice-panel">
    <span className="scene-text">{phrase.scene}</span>
    <h2>{phrase.ko}</h2>
    <label htmlFor="speaking-answer">일본어로 말해 보거나 직접 써 보세요.</label>
    <textarea id="speaking-answer" lang="ja" rows={3} maxLength={1000} placeholder="日本語で…" />
    <button type="button" className="button primary" aria-expanded={reveal} onClick={() => setReveal(!reveal)}>{reveal ? '예시 답안 닫기' : '예시 답안 보기'}</button>
    {reveal && <div className="example">
      <div className="example-line"><div lang="ja"><JP text={phrase.jp} highlight={phrase.expression} /></div><Speak jtext={phrase.jp} /></div>
      <p>{phrase.note}</p>
    </div>}
  </div>;
}

function PromptPager({ index, total, onChange }: { index: number; total: number; onChange: (index: number) => void }) {
  return <div className="pager">
    <button type="button" className="button" disabled={index === 0} onClick={() => onChange(index - 1)}>이전</button>
    <span>{index + 1} / {total}</span>
    <button type="button" className="button" disabled={index + 1 >= total} onClick={() => onChange(index + 1)}>다음</button>
  </div>;
}

function ResponsePrompt({ item }: { item: Situation | Opinion }) {
  const situation = 'line' in item;
  const prompt = situation ? item.line : item.question;
  return <div className="practice-panel">
    <span className="scene-text">{item.theme}</span>
    {situation && <p>{item.scene}</p>}
    <div className="example-line"><h2 lang="ja"><JP text={prompt} /></h2><Speak jtext={prompt} /></div>
    <details><summary>질문 뜻 보기</summary><p>{situation ? item.line_ko : item.question_ko}</p></details>
    <p>{situation ? item.task : item.hint}</p>
    <label htmlFor="response-answer">일본어로 답해 보세요.</label>
    <textarea id="response-answer" lang="ja" rows={3} maxLength={1000} />
    <details><summary>예시 답안 보기</summary><p lang="ja"><JP text={item.sample} /></p></details>
  </div>;
}

function Scenario({ scenario, apiKey }: { scenario: Roleplay; apiKey: string }) {
  const [turns, setTurns] = useState<Line[]>([{ role: 'assistant', text: scenario.opening, ko: scenario.opening_ko }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy || done) return;
    setBusy(true);
    setError('');
    try {
      const { roleplayTurn } = await import('../lib/ai');
      const answer: Line = { role: 'user', text };
      const { turn, raw, meta } = await roleplayTurn(scenario, [...turns, answer], apiKey.trim() || undefined);
      setTurns([...turns, { ...answer, correction: turn.correction }, { role: 'assistant', text: turn.reply, ko: turn.reply_ko, raw, meta }]);
      setDraft('');
      setDone(turn.goal_done);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '대화를 이어 가지 못했습니다.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="practice-panel">
    <h2>{scenario.title}</h2><p>{scenario.setting_ko}</p><p className="formation">{scenario.goal_ko}</p>
    <div role="log" aria-label="일본어 대화" className="transcript">
      {turns.map((line, index) => <div key={index} className={`message ${line.role}`}>
        <div className="scene-text">{line.role === 'user' ? '나' : '상대'}</div>
        <div lang="ja">{line.role === 'user' ? line.text : <JP text={line.text} />}</div>
        {line.ko && <details><summary>뜻 보기</summary><p>{line.ko}</p></details>}
        {line.correction?.needed && <p className="formation"><span lang="ja"><JP text={line.correction.fixed} /></span> · {line.correction.explain}</p>}
      </div>)}
    </div>
    {error && <p className="notice" role="alert">{error}</p>}
    {done ? <p role="status">대화 목표를 달성했습니다.</p> : <form onSubmit={submit}>
      <label htmlFor="ai-answer">일본어로 답하기</label>
      <textarea id="ai-answer" rows={2} lang="ja" value={draft} onChange={event => setDraft(event.target.value)} required maxLength={1000} disabled={busy} />
      <button type="submit" className="button primary" disabled={busy || !draft.trim()}>{busy ? '응답 기다리는 중…' : '보내기'}</button>
    </form>}
  </div>;
}

const practiceModes = [
  { id: 'speaking', label: '표현 말하기' },
  { id: 'situation', label: '상황 대답' },
  { id: 'opinion', label: '의견 말하기' },
  { id: 'chat', label: '상황 채팅' },
  { id: 'roleplay', label: 'AI 역할극 (API)' },
] as const;

export function Conversation({ phrases, situations, opinions, roleplays }: { phrases: Phrase[]; situations: Situation[]; opinions: Opinion[]; roleplays: Roleplay[] }) {
  const [mode, setMode] = useState<(typeof practiceModes)[number]['id']>('speaking');
  const [index, setIndex] = useState(0);
  const [scenario, setScenario] = useState(0);
  const [session, setSession] = useState(0);
  const [apiKey, setApiKey] = useState('');
  const phrase = phrases[index];
  const responseItems = mode === 'situation' ? situations : opinions;
  const response = responseItems[index];
  const roleplay = roleplays[scenario];

  return <>
    <div className="section-head"><div><h1>회화</h1></div></div>
    <div className="actions mode-picker" aria-label="회화 방식">
      {practiceModes.map(({ id, label }) => <button type="button" key={id} className="button" aria-pressed={mode === id} onClick={() => {
        if (mode !== id) { setMode(id); setIndex(0); }
      }}>{label}</button>)}
    </div>
    {mode === 'speaking' && phrase && <>
      <PromptPager index={index} total={phrases.length} onChange={setIndex} />
      <SpeakingPrompt key={phrase.id} phrase={phrase} />
    </>}
    {(mode === 'situation' || mode === 'opinion') && response && <>
      <PromptPager index={index} total={responseItems.length} onChange={setIndex} />
      <ResponsePrompt key={response.id} item={response} />
    </>}
    {mode === 'chat' && <CliChat />}
    {mode === 'roleplay' && roleplay && <>
      <div className="roleplay-settings">
        <label>상황 선택<select value={scenario} onChange={event => setScenario(Number(event.target.value))}>{roleplays.map((item, i) => <option key={item.title} value={i}>{item.title}</option>)}</select></label>
        <button type="button" className="button" onClick={() => setSession(session + 1)}>다시 시작</button>
      </div>
      <details className="key-settings"><summary>Anthropic API 키</summary><p>대화를 보내면 입력한 일본어 답변과 대화 내용이 Anthropic으로 전송됩니다. 기존 사이트에 등록한 키를 쓰거나 이 탭에서만 쓸 키를 입력하세요.</p><label htmlFor="lite-key">이 탭에서 쓸 키</label><input id="lite-key" type="password" autoComplete="off" value={apiKey} onChange={event => setApiKey(event.target.value)} /></details>
      <Scenario key={`${scenario}-${session}`} scenario={roleplay} apiKey={apiKey} />
    </>}
  </>;
}
