import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const path = join(root, 'content-src', 'lite', 'kanji', 'joyo.json');
const entries = JSON.parse(readFileSync(path, 'utf8'));
const levels = new Set(['N5', 'N4', 'N3', 'N2', 'N1']);

assert(Array.isArray(entries) && entries.length === 2136, `상용한자 개수 오류: ${entries.length}`);

const seen = new Set();
let withFreq = 0;
let withJlpt = 0;

for (const entry of entries) {
  assert(Array.isArray(entry) && entry.length === 6, `한자 항목 형식 오류: ${JSON.stringify(entry)}`);
  const [char, on, kun, ko, freq, jlpt] = entry;
  assert(typeof char === 'string' && [...char].length === 1, `한자 글자 오류: ${char}`);
  assert(!seen.has(char), `중복 한자: ${char}`);
  seen.add(char);
  assert(Array.isArray(on) && on.every(item => typeof item === 'string' && item.length > 0), `${char} 음독 형식 오류`);
  assert(Array.isArray(kun) && kun.every(item => typeof item === 'string' && item.length > 0), `${char} 훈독 형식 오류`);
  assert(typeof ko === 'string' && ko.trim().length > 0 && /[가-힣]/.test(ko), `${char} 한국어 훈음 누락`);
  assert(freq === null || (Number.isInteger(freq) && freq > 0), `${char} 빈도 오류: ${freq}`);
  assert(jlpt === null || levels.has(jlpt), `${char} 급수 오류: ${jlpt}`);
  if (freq !== null) withFreq++;
  if (jlpt !== null) withJlpt++;
}

console.log(`lite kanji: ${entries.length}자 검증 완료 (훈음 100%, 빈도 ${withFreq}자, JLPT ${withJlpt}자)`);
