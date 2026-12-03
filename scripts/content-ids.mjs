import { parseJText } from './jtext.mjs';

export function hash(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return (value >>> 0).toString(36);
}

export const studyIds = {
  vocab: ({ word, reading }) => `w:${word}:${reading}`,
  grammar: ({ pattern }) => `g:${pattern}`,
  phrases: ({ expression, jp }) => `p:${expression}:${hash(parseJText(jp).plain)}`,
};
