import { useState, type FormEvent } from 'react';
import { JP, Speak } from '../components/JP';
import type { ChatTurn, Turn } from '../lib/ai';
import type { Phrase, Roleplay } from '../lib/content';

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

export function Conversation({ phrases, roleplays }: { phrases: Phrase[]; roleplays: Roleplay[] }) {
  const [mode, setMode] = useState<'speaking' | 'roleplay'>('speaking');
  const [index, setIndex] = useState(0);
  const [scenario, setScenario] = useState(0);
  const [session, setSession] = useState(0);
  const [apiKey, setApiKey] = useState('');
  const phrase = phrases[index];
  const roleplay = roleplays[scenario];

  return <>
    <div className="section-head"><div><h1>회화</h1></div></div>
    <div className="actions mode-picker" aria-label="회화 방식">
      <button type="button" className="button" aria-pressed={mode === 'speaking'} onClick={() => setMode('speaking')}>표현 말하기</button>
      <button type="button" className="button" aria-pressed={mode === 'roleplay'} onClick={() => setMode('roleplay')}>AI 역할극</button>
    </div>
    {mode === 'speaking' && phrase && <>
      <div className="pager"><button type="button" className="button" disabled={index === 0} onClick={() => setIndex(index - 1)}>이전</button><span>{index + 1} / {phrases.length}</span><button type="button" className="button" disabled={index + 1 === phrases.length} onClick={() => setIndex(index + 1)}>다음</button></div>
      <SpeakingPrompt key={phrase.id} phrase={phrase} />
    </>}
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
