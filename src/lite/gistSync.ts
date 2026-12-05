import type { DeviceProgress, Progress } from './progress';

const manifest = 'nihongo-lite-sync.json';
const deviceFile = /^nihongo-lite-device-([0-9a-f-]{36})\.json$/i;
export const tokenKey = 'nd.lite.githubToken';

interface Gist {
  id: string;
  public: boolean;
  truncated?: boolean;
  files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }>;
}

export function readToken(): string {
  try { return localStorage.getItem(tokenKey) ?? ''; } catch { return ''; }
}

async function github<T>(token: string, path: string, method = 'GET', data?: object): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(data ? { 'Content-Type': 'application/json' } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401) throw new Error('GitHub 토큰이 만료됐거나 유효하지 않습니다.');
  if (response.status === 403) throw new Error('GitHub에 접근할 수 없습니다. Gist 권한과 API 사용 한도를 확인하세요.');
  if (!response.ok) throw new Error(`GitHub 동기화 오류 (${response.status})`);
  return response.json() as Promise<T>;
}

async function findGist(token: string) {
  for (let page = 1; ; page++) {
    const entries = await github<Gist[]>(token, `/gists?per_page=100&page=${page}`);
    const hit = entries.find(gist => !gist.public && manifest in gist.files);
    if (hit || entries.length < 100) return hit;
  }
}

async function fileText(file: Gist['files'][string]) {
  if (file.truncated) {
    const url = new URL(file.raw_url ?? '');
    if (url.origin !== 'https://gist.githubusercontent.com') throw new Error('Gist 파일 주소를 확인할 수 없습니다.');
    const response = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!response.ok) throw new Error('Gist 학습 기록을 내려받지 못했습니다.');
    return response.text();
  }
  if (typeof file.content !== 'string') throw new Error('Gist 학습 기록이 비어 있습니다.');
  return file.content;
}

/** Each browser writes only its own file, so concurrent writes from different devices preserve both histories. */
export async function syncGist(token: string, getProgress: () => Progress): Promise<Progress['peers']> {
  const listed = await findGist(token);
  const filename = `nihongo-lite-device-${getProgress().device}.json`;
  if (!listed) {
    await github(token, '/gists', 'POST', { description: 'Daily Nihongo Lite 학습 기록', public: false, files: {
      [manifest]: { content: '{"version":1}' }, [filename]: { content: JSON.stringify(getProgress().own) },
    } });
    return {};
  }

  const path = `/gists/${encodeURIComponent(listed.id)}`;
  const gist = await github<Gist>(token, path);
  if (gist.public || !gist.files[manifest] || gist.truncated) throw new Error('동기화용 Secret Gist의 파일 목록을 확인할 수 없습니다.');
  const meta = JSON.parse(await fileText(gist.files[manifest])) as { version?: number };
  if (meta.version !== 1) throw new Error('지원하지 않는 학습 기록 형식입니다.');
  const peers = Object.fromEntries(await Promise.all(Object.entries(gist.files).flatMap(([name, file]) => {
    const device = deviceFile.exec(name)?.[1];
    if (!device || name === filename) return [];
    return [(async () => {
      const payload = JSON.parse(await fileText(file)) as DeviceProgress;
      if (!payload?.review || !Array.isArray(payload.wrong)) throw new Error('다른 기기의 학습 기록 형식이 올바르지 않습니다.');
      return [device, payload] as const;
    })()];
  })));
  const remoteOwn = gist.files[filename] ? await fileText(gist.files[filename]) : null;
  const content = JSON.stringify(getProgress().own);
  if (remoteOwn !== content) await github(token, path, 'PATCH', { files: { [filename]: { content } } });
  return peers;
}
