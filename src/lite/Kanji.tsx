import { useEffect, useMemo, useState } from 'react';
import { WordRuby } from '../components/JP';
import type { Word } from '../lib/content';
import joyoUrl from '../../content-src/lite/kanji/joyo.json?url';

type Entry = [character: string, on: string[], kun: string[]];
const pageSize = 48;
const lookup = (text: string) => text.trim().normalize('NFKC')
  .replace(/[ァ-ヶ]/g, kana => String.fromCodePoint(kana.codePointAt(0)! - 0x60))
  .replace(/[叱剥頬填]/g, char => ({ 叱: '𠮟', 剥: '剝', 頬: '頰', 填: '塡' })[char] ?? char);

function Reading({ entry, words }: { entry: Entry; words: Word[] }) {
  const [, on, kun] = entry;
  return <>
    <dl className="kanji-readings">
      {on.length > 0 && <><dt>음독</dt><dd lang="ja">{on.join(' · ')}</dd></>}
      {kun.length > 0 && <><dt>훈독</dt><dd lang="ja">{kun.join(' · ')}</dd></>}
    </dl>
    {words.length > 0 && <ul className="kanji-words" aria-label="단어장의 관련 단어">
      {words.map(word => <li key={word.id}><b lang="ja"><WordRuby word={word.word} reading={word.reading} /></b> {word.meaning}</li>)}
    </ul>}
  </>;
}

export function Kanji({ vocab }: { vocab: Word[] }) {
  const [entries, setEntries] = useState<Entry[]>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [relatedOnly, setRelatedOnly] = useState(false);
  const [hideReadings, setHideReadings] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const wordsByKanji = useMemo(() => {
    const map = new Map<string, Word[]>();
    for (const word of vocab) {
      for (const char of new Set(lookup(word.word))) {
        const related = map.get(char) ?? [];
        related.push(word);
        map.set(char, related);
      }
    }
    return map;
  }, [vocab]);

  useEffect(() => {
    const request = new AbortController();
    fetch(joyoUrl, { signal: request.signal }).then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json() as Promise<Entry[]>;
    }).then(setEntries).catch(() => { if (!request.signal.aborted) setError(true); });
    return () => request.abort();
  }, [attempt]);

  const search = lookup(query);
  const shown = entries?.filter(([char, on, kun]) => {
    const related = wordsByKanji.get(lookup(char));
    return (!relatedOnly || related?.length) && (!search || [...search].includes(lookup(char)) ||
      [...on, ...kun].some(item => lookup(item).includes(search)) ||
      related?.some(word => [word.word, word.reading, word.meaning].some(value => lookup(value).includes(search))));
  });

  return <>
    <div className="section-head">
      <div><h1>한자</h1><p>상용한자 2,136자{shown && shown.length !== entries?.length && ` · ${shown.length}자 표시`}</p></div>
      <input type="search" aria-label="한자 검색" placeholder="한자·읽기·관련 단어 검색" value={query} onChange={event => { setQuery(event.target.value); setLimit(pageSize); }} />
    </div>
    <div className="actions kanji-actions">
      <button type="button" className="button" aria-pressed={relatedOnly} onClick={() => { setRelatedOnly(!relatedOnly); setLimit(pageSize); }}>단어장에 나온 한자만</button>
      <button type="button" className="button" aria-pressed={hideReadings} onClick={() => setHideReadings(!hideReadings)}>읽기 가리기</button>
    </div>
    {error ? <p className="empty" role="alert">한자 목록을 불러오지 못했습니다. <button type="button" className="button" onClick={() => { setError(false); setAttempt(attempt + 1); }}>다시 시도</button></p>
      : !shown ? <p className="empty" role="status">한자 목록 불러오는 중…</p>
      : shown.length === 0 ? <p className="empty" role="status">검색 결과가 없습니다.</p>
      : <>
        <div className="cards">{shown.slice(0, limit).map(entry => <article className="study-card kanji-card" key={entry[0]}>
          <h2 lang="ja" className="kanji-glyph">{entry[0]}</h2>
          {hideReadings
            ? <details><summary>읽기 보기</summary><Reading entry={entry} words={wordsByKanji.get(lookup(entry[0])) ?? []} /></details>
            : <Reading entry={entry} words={wordsByKanji.get(lookup(entry[0])) ?? []} />}
        </article>)}</div>
        {shown.length > limit && <button type="button" className="button kanji-more" onClick={() => setLimit(limit + pageSize)}>더 보기 <span>({limit} / {shown.length})</span></button>}
      </>}
    <p className="scene-text"><a href="https://www.bunka.go.jp/kokugo_nihongo/sisaku/joho/joho/kijun/naikaku/kanji/index.html">일본 문화청 상용한자표</a></p>
  </>;
}
