import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEXT, translate } from '../src/i18n.ts';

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
