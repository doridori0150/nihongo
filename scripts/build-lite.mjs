import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { studyIds } from './content-ids.mjs';
import { parseJText } from './jtext.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const src = join(root, 'content-src');
const seed = 'daily-import-2026-12-03.json';
const full = join(root, 'public', 'data');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const normalize = text => text.normalize('NFKC').replace(/\s+/g, '');
const keys = {
  vocab: ({ word, reading }) => `${normalize(word)}|${normalize(reading)}`,
  grammar: ({ pattern }) => normalize(pattern).replace(/[~〜]/g, '～'),
  phrases: ({ jp }) => normalize(parseJText(jp).plain),
};

const catalog = {};
for (const [category, identify] of Object.entries(studyIds)) {
  const directory = join(src, 'lite', category);
  const batches = existsSync(directory) ? readdirSync(directory) : [];
  const names = batches.filter(name => name.endsWith('.json') && !name.startsWith('_'));
  for (const name of names) assert(/^daily-import-\d{4}-\d{2}-\d{2}(?:-\d{2})?\.json$/.test(name), `학습 배치 파일명: ${name}`);
  const inputs = [join(src, category, seed), ...names.sort((a, b) => a.slice(0, -5).localeCompare(b.slice(0, -5))).map(name => join(directory, name))];
  execFileSync(process.execPath, [join(root, 'scripts', 'validate-content.mjs'), category, ...inputs], { stdio: 'inherit' });

  const keyOf = keys[category];
  const seen = new Set();
  const ids = new Set();
  const rows = [...inputs].reverse().flatMap(path => {
    const added = path.match(/daily-import-(\d{4}-\d{2}-\d{2})/)[1];
    return read(path).map(entry => ({ entry, added }));
  });
  for (const { entry } of rows) {
    const key = keyOf(entry);
    const id = identify(entry);
    assert(!seen.has(key) && !ids.has(id), `경량판 ${category} 중복: ${key}`);
    seen.add(key);
    ids.add(id);
  }
  const recent = rows.map(({ entry, added }) => ({ ...entry, id: identify(entry), added }));
  // Reuse the full build's validated entries, stable IDs, and duplicate resolution.
  const original = read(join(full, `${category}.json`)).filter(entry => !seen.has(keyOf(entry)) && !ids.has(entry.id));
  catalog[category] = [...recent, ...original.map(entry => ({ ...entry, added: null }))];
  console.log(`lite ${category}: ${catalog[category].length}개`);
}

const out = join(root, 'public', 'lite');
mkdirSync(out, { recursive: true });
execFileSync(process.execPath, [join(root, 'scripts', 'validate-kanji.mjs')], { stdio: 'inherit' });
Object.assign(catalog, read(join(full, 'qa.json')));
writeFileSync(join(out, 'catalog.json'), JSON.stringify(catalog));
