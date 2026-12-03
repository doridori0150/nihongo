import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { parseJText } from './jtext.mjs';

const [, , beforeDir, afterDir, ...files] = process.argv;
if (!beforeDir || !afterDir || files.length === 0) {
  console.error('usage: node scripts/check-content-import.mjs <baseline-data> <built-data> <import.json>...');
  process.exit(2);
}

const keys = {
  vocab: ({ word, reading }) => `${word.normalize('NFKC')}|${reading.normalize('NFKC')}`,
  grammar: ({ pattern }) => pattern.normalize('NFKC').replace(/[~〜]/g, '～').replace(/\s+/g, ''),
  phrases: ({ jp }) => parseJText(jp).plain.normalize('NFKC').replace(/\s+/g, ''),
};
const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const imported = new Map(Object.keys(keys).map(category => [category, []]));
for (const file of files) {
  const category = basename(dirname(file));
  assert(imported.has(category), `지원하지 않는 자료 경로: ${file}`);
  const entries = readJson(file);
  assert(Array.isArray(entries) && entries.length > 0, `비어 있거나 배열이 아닌 자료: ${file}`);
  imported.get(category).push(...entries);
}

for (const [category, entries] of imported) {
  const filename = `${category}.json`;
  const before = readJson(join(beforeDir, filename));
  const after = readJson(join(afterDir, filename));
  const keyOf = keys[category];
  const originalById = new Map(before.map(item => [item.id, item]));
  const currentById = new Map(after.map(item => [item.id, item]));
  const expected = new Set();
  const known = new Set(before.map(keyOf));
  assert.equal(currentById.size, after.length, `${filename}: 빌드에 중복 ID가 있음`);
  for (const item of before) {
    assert.deepEqual(currentById.get(item.id), item, `${filename}: 기존 카드가 변경됨 (${item.id})`);
  }
  for (const entry of entries) {
    const key = keyOf(entry);
    assert(!known.has(key), `${filename}: 중복 후보 ${key}`);
    known.add(key);
    expected.add(key);
  }
  const added = after.filter(item => !originalById.has(item.id));
  assert.equal(added.length, expected.size, `${filename}: 빌드된 신규 카드 수 불일치`);
  for (const item of added) assert(expected.delete(keyOf(item)), `${filename}: 예상하지 않은 신규 카드 ${item.id}`);
  console.log(`${category}: 기존 ${before.length}개 보존, 신규 ${added.length}개 확인`);
}

const unchangedFiles = readdirSync(beforeDir, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath, entry.name))
  .filter(file => dirname(file) !== join(beforeDir) || !imported.has(basename(file, '.json')));
for (const file of unchangedFiles) {
  // Story terms can share a card ID with newly added vocabulary. Compare each built episode, too.
  const afterFile = join(afterDir, relative(beforeDir, file));
  assert(readFileSync(file).equals(readFileSync(afterFile)), `기존 빌드 자료가 변경됨: ${file}`);
}
console.log(`스토리 회차와 스토리 표현을 포함한 기존 데이터 파일 ${unchangedFiles.length}개 보존`);
