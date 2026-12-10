import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { JP, Speak } from '../components/JP';

/**
 * 상황 채팅: 이 기기에서 돌아가는 로컬 다리(nihongo-chat/bridge.mjs)가 로그인된 CLI(클로드·코덱스·제미나이·안티그라비티)를 불러 대화 상대를 맡는다.
 * 대화 기록과 상황 목록은 다리 쪽(로컬 폴더)에만 저장된다.
 */
type Correction = { needed: boolean; fixed: string; explain: string };
type Message = { role: 'user' | 'assistant'; text: string; ko?: string; correction?: Correction; at: string };
type Situation = { title: string; group: string; partner: string; setting_ko: string; goal_ko: string; register: 'polite' | 'casual'; adult?: boolean };
type Preset = Situation & { id: string };
type Session = { id: string; situation: Situation; created: string; updated: string; messages: Message[]; summary?: string; provider?: AiProvider; model?: string };
type SessionItem = { id: string; title: string; group: string; adult?: boolean; updated: string; count: number; preview: string };
type Health = { ok?: boolean; providers?: string[]; defaultProvider?: AiProvider };

export type AiProvider = 'claude' | 'codex' | 'gemini' | 'antigravity';
type AiConfig = { provider: AiProvider; model: string };

const aiProviders: { id: AiProvider; label: string; cli: string; placeholder: string }[] = [
  { id: 'claude', label: '클로드', cli: 'Claude Code CLI', placeholder: '비워 두면 기본값 (예: sonnet, opus)' },
  { id: 'codex', label: '코덱스', cli: 'Codex CLI', placeholder: '비워 두면 기본값 (예: gpt-5.4)' },
  { id: 'gemini', label: '제미나이', cli: 'Gemini CLI', placeholder: '비워 두면 기본값 (예: gemini-2.5-pro)' },
  { id: 'antigravity', label: '안티그라비티', cli: 'Antigravity CLI', placeholder: '비워 두면 기본값 (모델명 직접 입력)' },
];

const bridgeKey = 'nd.lite.chatBridge';
const aiKey = 'nd.lite.chatAi.v1';
const defaultBridge = 'http://127.0.0.1:7270';

function readBridge() {
  try { return localStorage.getItem(bridgeKey) || defaultBridge; } catch { return defaultBridge; }
}

function readAi(): AiConfig {
  try {
    const saved = JSON.parse(localStorage.getItem(aiKey) ?? '{}') as Partial<AiConfig>;
    const valid = aiProviders.some(p => p.id === saved.provider);
    return { provider: valid ? (saved.provider as AiProvider) : 'claude', model: typeof saved.model === 'string' ? saved.model : '' };
  } catch {
    return { provider: 'claude', model: '' };
  }
}

function saveAi(config: AiConfig) {
  try { localStorage.setItem(aiKey, JSON.stringify(config)); } catch { /* 이번 탭에서만 유지 */ }
}

const providerLabel = (id: AiProvider) => aiProviders.find(item => item.id === id)?.label ?? id;

async function call<T>(base: string, path: string, init?: { method?: string; body?: object }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${base}/api${path}`, {
      method: init?.method ?? 'GET',
      headers: init?.method && init.method !== 'GET' ? { 'Content-Type': 'application/json', 'X-Nihongo-Chat': '1' } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(260000),
    });
  } catch {
    throw new Error('offline');
  }
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `오류 (${response.status})`);
  return data;
}

const dateTime = (iso: string) => new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

function AiSelector({
  ai,
  supportedProviders,
  disabled,
  onChange,
}: {
  ai: AiConfig;
  supportedProviders: string[] | null;
  disabled?: boolean;
  onChange: (next: AiConfig) => void;
}) {
  const [showModel, setShowModel] = useState(Boolean(ai.model));
  const current = aiProviders.find(p => p.id === ai.provider) ?? aiProviders[0];
  const bridgeSupportsSelected = !supportedProviders ? ai.provider === 'claude' : supportedProviders.includes(ai.provider);

  return (
    <div className="ai-bar" aria-label="AI CLI 선택">
      <div className="ai-bar-providers">
        <span className="scene-text">대화 AI</span>
        {aiProviders.map(item => (
          <button
            type="button"
            key={item.id}
            className="save"
            aria-pressed={ai.provider === item.id}
            disabled={disabled}
            onClick={() => onChange({ provider: item.id, model: item.id === ai.provider ? ai.model : '' })}
          >
            {item.label}
          </button>
        ))}
      </div>
      <button type="button" className="save" aria-expanded={showModel} onClick={() => setShowModel(!showModel)}>
        {ai.model ? `모델: ${ai.model}` : '모델 직접 지정'}
      </button>
      {showModel && (
        <div className="ai-model-row">
          <label htmlFor="cli-ai-model" className="scene-text">{current.cli} 모델</label>
          <input
            id="cli-ai-model"
            value={ai.model}
            disabled={disabled}
            placeholder={current.placeholder}
            onChange={event => onChange({ ...ai, model: event.target.value })}
          />
          {ai.model && <button type="button" className="save" disabled={disabled} onClick={() => onChange({ ...ai, model: '' })}>기본값</button>}
        </div>
      )}
      {!bridgeSupportsSelected && (
        <p className="scene-text" style={{ width: '100%', margin: 0 }}>
          선택한 AI({current.label})는 요청에 함께 전달됩니다. 로컬 다리(bridge.mjs)가 아직 {current.label}을 지원하지 않으면 다리 업데이트가 필요합니다.
        </p>
      )}
    </div>
  );
}

function Offline({ base, onStarted }: { base: string; onStarted: () => void }) {
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState(false);
  const servedLocally = location.hostname === '127.0.0.1' || location.hostname === 'localhost';

  async function start() {
    setWaiting(true);
    setFailed(false);
    // 이 기기에 설치한 실행기(nihongochat://)가 다리를 켠다. 처음 한 번은 브라우저가 열지 물어본다.
    location.href = 'nihongochat://start';
    for (let i = 0; i < 20; i++) {
      await new Promise(done => setTimeout(done, 1000));
      try {
        const response = await fetch(`${base}/api/health`, { cache: 'no-store', signal: AbortSignal.timeout(900) });
        if (response.ok) { setWaiting(false); onStarted(); return; }
      } catch { /* 아직 켜지는 중 */ }
    }
    setWaiting(false);
    setFailed(true);
  }

  const devices = [
    { id: 'mac', label: '맥북', setup: 'zsh ~/Projects/외국어/nihongo-chat/mac/install-mac.sh', manual: 'node ~/Projects/외국어/nihongo-chat/bridge.mjs' },
    { id: 'pc', label: 'PC', setup: 'powershell -ExecutionPolicy Bypass -File .\\nihongo-chat\\windows\\install-windows.ps1', manual: 'node .\\nihongo-chat\\bridge.mjs' },
  ];
  const ordered = isMac ? devices : [...devices].reverse();

  return <div className="practice-panel">
    <h2>상황 채팅 다리가 꺼져 있습니다</h2>
    <p>이 기기에서 로그인된 CLI(클로드·코덱스·제미나이·안티그라비티)로 대화합니다. 버튼을 누르면 이 기기의 다리를 켭니다. 처음에 브라우저가 「Nihongo 채팅 다리」를 열지 물으면 허용해 주세요.</p>
    <div className="actions">
      {ordered.map((device, i) => <button type="button" key={device.id} className={`button${i === 0 ? ' primary' : ''}`} disabled={waiting} onClick={() => void start()}>
        {waiting ? '켜는 중…' : `${device.label}에서 켜기`}
      </button>)}
    </div>
    {failed && <p className="notice" role="alert">20초 안에 켜지지 않았습니다. 아래의 처음 설치를 했는지 확인해 주세요.</p>}
    {ordered.map(device => <details key={device.id} open={failed && device === ordered[0]}>
      <summary>{device.label} 처음 설치 · 직접 켜기</summary>
      <p className="memo-guide">처음 한 번만 터미널에서 실행합니다. {device.id === 'pc' ? 'PC에는 nihongo-chat 폴더를 옮겨 두고, node와 사용할 AI CLI(로그인까지)가 있어야 합니다.' : ''}</p>
      <pre className="chat-command">{device.setup}</pre>
      <p className="memo-guide">버튼 없이 직접 켤 때:</p>
      <pre className="chat-command">{device.manual}</pre>
    </details>)}
    {!servedLocally && <p className="memo-guide">켜졌는데도 연결이 안 되면(사파리 등) <a href={`${base}/lite/#talk`}>{base}/lite/</a> 에서 여세요.</p>}
  </div>;
}

function NewChat({ presets, busy, onStart }: { presets: Preset[]; busy: boolean; onStart: (body: { presetId: string } | { custom: Situation }) => void }) {
  const [showAdult, setShowAdult] = useState(false);
  const [custom, setCustom] = useState(false);
  const [form, setForm] = useState<Situation>({ title: '', group: '직접', partner: '', setting_ko: '', goal_ko: '', register: 'polite', adult: false });
  const visible = presets.filter(preset => showAdult || !preset.adult);
  const groups = [...new Set(visible.map(preset => preset.group))];

  function submit(event: FormEvent) {
    event.preventDefault();
    onStart({ custom: form });
  }

  return <section className="practice-panel" aria-labelledby="new-chat">
    <div className="section-head"><h2 id="new-chat">새 대화</h2>
      <label className="chat-toggle"><input type="checkbox" checked={showAdult} onChange={event => setShowAdult(event.target.checked)} /> 19금 상황 보기</label>
    </div>
    {groups.map(group => <div key={group} className="chat-group">
      <div className="scene-text">{group}</div>
      <div className="chat-presets">{visible.filter(preset => preset.group === group).map(preset => (
        <button type="button" key={preset.id} className="button chat-preset" disabled={busy} onClick={() => onStart({ presetId: preset.id })}>
          <strong>{preset.title}</strong><span>{preset.setting_ko}</span>
        </button>
      ))}</div>
    </div>)}
    <details open={custom} onToggle={event => setCustom((event.target as HTMLDetailsElement).open)}>
      <summary>상황 직접 만들기</summary>
      <form className="chat-custom" onSubmit={submit}>
        <label>제목<input value={form.title} onChange={event => setForm({ ...form, title: event.target.value })} maxLength={60} placeholder="예: 온천 마을 기념품 가게" /></label>
        <label>상대(일본어나 한국어)<textarea rows={2} required value={form.partner} onChange={event => setForm({ ...form, partner: event.target.value })} maxLength={400} placeholder="예: 気さくなおばあちゃん店主。方言まじり。" /></label>
        <label>상황<textarea rows={2} required value={form.setting_ko} onChange={event => setForm({ ...form, setting_ko: event.target.value })} maxLength={600} placeholder="예: 비 오는 저녁, 문 닫기 직전에 가게에 들어갔다." /></label>
        <label>내 목표<input value={form.goal_ko} onChange={event => setForm({ ...form, goal_ko: event.target.value })} maxLength={300} placeholder="예: 선물을 고르고 포장 부탁하기" /></label>
        <div className="actions">
          <label><input type="radio" checked={form.register === 'polite'} onChange={() => setForm({ ...form, register: 'polite' })} /> 존댓말</label>
          <label><input type="radio" checked={form.register === 'casual'} onChange={() => setForm({ ...form, register: 'casual' })} /> 반말</label>
          <label><input type="checkbox" checked={Boolean(form.adult)} onChange={event => setForm({ ...form, adult: event.target.checked })} /> 19금(성인끼리)</label>
        </div>
        <button type="submit" className="button primary" disabled={busy}>이 상황으로 시작</button>
      </form>
    </details>
  </section>;
}

function Chat({ session, ai, supportedProviders, busy, error, onChangeAi, onSend, onUndo, onClose }: {
  session: Session; ai: AiConfig; supportedProviders: string[] | null; busy: boolean; error: string;
  onChangeAi: (next: AiConfig) => void;
  onSend: (text: string) => Promise<boolean>; onUndo: () => Promise<string | null>; onClose: () => void;
}) {
  const [draft, setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [session.messages.length, busy]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    if (await onSend(text)) setDraft('');
  }

  return <>
    <AiSelector ai={ai} supportedProviders={supportedProviders} disabled={busy} onChange={onChangeAi} />
    <section className="practice-panel" aria-labelledby="chat-title">
      <div className="section-head">
        <div>
          <span className="ai-badge">{providerLabel(ai.provider)}{ai.model.trim() ? ` · ${ai.model.trim()}` : ''}</span>
          <h2 id="chat-title">{session.situation.title}</h2>
          <p>{session.situation.setting_ko}</p>
        </div>
        <button type="button" className="button" onClick={onClose}>대화 목록</button>
      </div>
      {session.situation.goal_ko && <p className="formation">목표 · {session.situation.goal_ko}</p>}
      <div role="log" aria-label="일본어 대화" className="transcript">
        {session.messages.map((line, index) => <div key={index} className={`message ${line.role}`}>
          <div className="scene-text">{line.role === 'user' ? '나' : '상대'}</div>
          {line.role === 'user' ? <div lang="ja">{line.text}</div>
            : <div className="example-line"><div lang="ja"><JP text={line.text} /></div><Speak jtext={line.text} /></div>}
          {line.ko && <details><summary>뜻 보기</summary><p>{line.ko}</p></details>}
          {line.correction?.needed && <p className="formation"><span lang="ja"><JP text={line.correction.fixed} /></span> · {line.correction.explain}</p>}
        </div>)}
        {busy && <div className="message assistant"><div className="scene-text">상대</div><p role="status">입력 중…</p></div>}
        <div ref={end} />
      </div>
      {error && <p className="notice" role="alert">{error}</p>}
      <form onSubmit={submit}>
        <label htmlFor="cli-answer">일본어로 답하기 (모르면 한국어로 써도 고친 문장을 알려 줍니다)</label>
        <textarea id="cli-answer" rows={2} lang="ja" value={draft} maxLength={1000} disabled={busy}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) void submit(event); }} />
        <div className="actions">
          <button type="button" className="button" disabled={busy || !session.messages.some(m => m.role === 'user')}
            onClick={async () => { const text = await onUndo(); if (text !== null) setDraft(text); }}>마지막 말 되돌리기</button>
          <button type="submit" className="button primary" disabled={busy || !draft.trim()}>{busy ? '응답 기다리는 중…' : '보내기 (⌘↵)'}</button>
        </div>
      </form>
    </section>
  </>;
}

export function CliChat() {
  const [base, setBase] = useState(readBridge);
  const [ai, setAi] = useState<AiConfig>(readAi);
  const [supportedProviders, setSupportedProviders] = useState<string[] | null>(null);
  const [status, setStatus] = useState<'checking' | 'offline' | 'online'>('checking');
  const [presets, setPresets] = useState<Preset[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showAdultHistory, setShowAdultHistory] = useState(false);

  function updateAi(next: AiConfig) {
    setAi(next);
    saveAi(next);
  }

  const aiPayload = () => {
    const model = ai.model.trim();
    return { provider: ai.provider, ...(model ? { model } : {}) };
  };

  const fail = useCallback((failure: unknown) => {
    const message = failure instanceof Error ? failure.message : String(failure);
    if (message === 'offline') setStatus('offline');
    else setError(message);
  }, []);

  const connect = useCallback(async () => {
    setStatus('checking');
    setError('');
    try {
      const health = await call<Health>(base, '/health');
      setSupportedProviders(Array.isArray(health.providers) ? health.providers : null);
      const [loadedPresets, loadedSessions] = await Promise.all([call<Preset[]>(base, '/presets'), call<SessionItem[]>(base, '/sessions')]);
      setPresets(loadedPresets);
      setSessions(loadedSessions);
      setStatus('online');
    } catch (failure) {
      setStatus('offline');
      if (failure instanceof Error && failure.message !== 'offline') setError(failure.message);
    }
  }, [base]);

  useEffect(() => { void connect(); }, [connect]);

  async function run<T>(work: () => Promise<T>): Promise<T | undefined> {
    setBusy(true);
    setError('');
    try { return await work(); }
    catch (failure) { fail(failure); return undefined; }
    finally { setBusy(false); }
  }

  const refreshList = () => call<SessionItem[]>(base, '/sessions').then(setSessions).catch(fail);

  async function start(body: { presetId: string } | { custom: Situation }) {
    const created = await run(() => call<Session>(base, '/sessions', { method: 'POST', body: { ...body, ...aiPayload() } }));
    if (created) { setSession(created); void refreshList(); }
  }

  async function send(text: string) {
    if (!session) return false;
    const pending: Session = { ...session, messages: [...session.messages, { role: 'user', text, at: new Date().toISOString() }] };
    setSession(pending);
    const next = await run(() => call<Session>(base, `/sessions/${session.id}/messages`, { method: 'POST', body: { text, ...aiPayload() } }));
    setSession(next ?? session);
    return Boolean(next);
  }

  async function undo() {
    if (!session) return null;
    const result = await run(() => call<{ session: Session; text: string }>(base, `/sessions/${session.id}/undo`, { method: 'POST' }));
    if (!result) return null;
    setSession(result.session);
    return result.text;
  }

  async function open(id: string) {
    const loaded = await run(() => call<Session>(base, `/sessions/${id}`));
    if (loaded) setSession(loaded);
  }

  async function remove(item: SessionItem) {
    if (!confirm(`「${item.title}」 대화를 지울까요? (다리 폴더의 휴지통으로 옮깁니다)`)) return;
    await run(() => call(base, `/sessions/${item.id}`, { method: 'DELETE' }));
    void refreshList();
  }

  async function stop() {
    try { await call(base, '/shutdown', { method: 'POST' }); } catch { /* 이미 꺼졌으면 그대로 */ }
    setSession(null);
    setStatus('offline');
  }

  const settings = <details className="key-settings">
    <summary>연결 주소 · 다리 끄기</summary>
    <p>로컬 다리 주소입니다. 기본값은 {defaultBridge} 입니다.</p>
    <form onSubmit={event => { event.preventDefault(); try { localStorage.setItem(bridgeKey, base); } catch { /* 저장 못 해도 이번 탭에서는 쓴다 */ } void connect(); }}>
      <input aria-label="다리 주소" value={base} onChange={event => setBase(event.target.value.trim().replace(/\/$/, ''))} />
      <button type="submit" className="button">저장하고 연결</button>
    </form>
    {status === 'online' && <button type="button" className="button" onClick={() => void stop()}>다리 끄기</button>}
  </details>;

  if (status === 'checking') return <p className="empty" role="status">상황 채팅 연결 확인 중…</p>;
  if (status === 'offline') return <>
    {error && <p className="notice" role="alert">{error}</p>}
    <AiSelector ai={ai} supportedProviders={supportedProviders} onChange={updateAi} />
    <Offline base={base} onStarted={() => void connect()} />
    {settings}
  </>;
  if (session) return <Chat session={session} ai={ai} supportedProviders={supportedProviders} busy={busy} error={error}
    onChangeAi={updateAi} onSend={send} onUndo={undo}
    onClose={() => { setSession(null); setError(''); void refreshList(); }} />;

  const history = sessions.filter(item => showAdultHistory || !item.adult);
  return <>
    {error && <p className="notice" role="alert">{error}</p>}
    <AiSelector ai={ai} supportedProviders={supportedProviders} disabled={busy} onChange={updateAi} />
    {busy && <p className="empty" role="status">대화를 여는 중…</p>}
    {sessions.length > 0 && <section className="practice-panel" aria-labelledby="chat-history">
      <div className="section-head"><h2 id="chat-history">이어서 하기</h2>
        {sessions.some(item => item.adult) && <label className="chat-toggle"><input type="checkbox" checked={showAdultHistory} onChange={event => setShowAdultHistory(event.target.checked)} /> 19금 대화 보기</label>}
      </div>
      <ul className="saved-list">{history.map(item => <li key={item.id}>
        <button type="button" className="chat-open" disabled={busy} onClick={() => void open(item.id)}>
          <b>{item.title}</b><div className="scene-text">{item.group} · {item.count}마디 · {dateTime(item.updated)}</div><div lang="ja" className="chat-preview">{item.preview}</div>
        </button>
        <button type="button" className="button" disabled={busy} onClick={() => void remove(item)} aria-label={`${item.title} 대화 지우기`}>지우기</button>
      </li>)}</ul>
    </section>}
    <NewChat presets={presets} busy={busy} onStart={start} />
    {settings}
  </>;
}
