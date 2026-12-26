import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FILM } from '../src/landing/film.ts';
import { LANGUAGES, translate } from '../src/i18n.ts';

const file = readFileSync(new URL(`../public${FILM.src}`, import.meta.url));
/** Where a part of the MP4 starts, reading only the outer level. */
const parts = () => { const at: Record<string, number> = {}; for (let i = 0; i < file.length; i += file.readUInt32BE(i) || file.length) at[file.toString('latin1', i + 4, i + 8)] ??= i; return at; };

test('the video is small enough for a phone', () => assert.ok(file.length < 20 * 1024 * 1024, `${file.length} bytes`));
test('the video can start before all of it has arrived', () => { const at = parts(); assert.ok(at.moov! < at.mdat!, JSON.stringify(at)); });
test('the length on the button is the real length', () => {
  const head = file.indexOf('mvhd') + 4, seconds = file.readUInt32BE(head + 16) / file.readUInt32BE(head + 12);
  assert.equal(FILM.length, `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`);
});
test('the words around the video are translated', () => {
  for (const key of ['Watch how it works', 'The video is in English, with captions.'])
    for (const language of Object.keys(LANGUAGES)) if (language !== 'English') assert.notEqual(translate(language, key), key, `${language}: ${key}`);
});
