import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES, TEXT, translate } from '../src/i18n.ts';
import { plainError } from '../src/useCase.ts';
import { explain, ModelError } from '../server/agent.ts';

const SCRIPT = [/\p{Script=Devanagari}/u, /\p{Script=Tamil}/u, /\p{Script=Telugu}/u, /\p{Script=Bengali}/u];
test('every string has four translations in the right script, with the same placeholders and figures', () => {
  for (const [key, rows] of Object.entries(TEXT)) {
    assert.equal(rows.length, 4, key);
    rows.forEach((text, i) => {
      assert.match(text, SCRIPT[i]!, key);
      SCRIPT.forEach((s, j) => { if (j !== i) assert.doesNotMatch(text, s, `${key}: ${text}`); });
      const marks = (s: string) => (s.match(/\{\w+\}|\d+/g) ?? []).sort().join();
      assert.equal(marks(text), marks(key), `${key}: ${text}`);
    });
  }
});
test('fills placeholders and falls back to English', () => {
  assert.equal(translate('Hindi', 'Day {d} of 15', { d: 7 }), '15 में से दिन 7');
  assert.equal(translate('Tamil', 'Something new {n}', { n: 2 }), 'Something new 2');
});

test('a lost connection is explained in plain words, in every language', () => {
  const lost = plainError(new TypeError('Failed to fetch'));
  assert.equal(lost, 'The connection dropped before the agent finished. Try again.');
  assert.equal(plainError(new SyntaxError('Unexpected end of JSON input')), lost);
  assert.equal(plainError(new Error('The recorded run could not be loaded.')), 'The recorded run could not be loaded.');
  for (const language of Object.keys(LANGUAGES)) if (language !== 'English') assert.notEqual(translate(language, lost), lost);
});
test('what the server says about the AI is translated, without its code', () => {
  for (const status of [400, 402, 429, 503]) {
    const said = explain(new ModelError(status, 'detail'));
    assert.match(said, new RegExp(`\\(code ${status}\\)`));
    const key = said.replace(/ \(code \d+\)/, '');
    for (const language of Object.keys(LANGUAGES)) if (language !== 'English') assert.notEqual(translate(language, key), key, `${language}: ${key}`);
  }
});
test('waiting for a busy AI is translated', () => {
  const key = 'The AI model is busy. Waiting a moment…';
  for (const language of Object.keys(LANGUAGES)) if (language !== 'English') assert.notEqual(translate(language, key), key, language);
});
