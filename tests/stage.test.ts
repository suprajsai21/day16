import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardAt, cover, flight, mix, restAt, span } from '../src/stage.ts';

test('span turns a position into 0 to 1 and never leaves that range', () => {
  assert.equal(span(5, 0, 10), .5);
  assert.equal(span(-3, 0, 10), 0);
  assert.equal(span(30, 0, 10), 1);
  assert.equal(mix(10, 20, .25), 12.5);
});
test('a card is full size and fully visible when it is its turn', () => {
  const c = cardAt(0, 1);
  assert.equal(c.scale, 1);
  assert.equal(c.opacity, 1);
  assert.equal(c.live, true);
});
test('a card comes from far away, passes the reader and cannot be clicked at either end', () => {
  const far = cardAt(-1.2, 1), near = cardAt(-.5, 1), past = cardAt(1, 1);
  assert.ok(far.scale < near.scale && near.scale < 1 && past.scale > 1.5);
  assert.equal(far.opacity, 0);
  assert.equal(past.opacity, 0);
  assert.equal(far.live, false);
  assert.equal(past.live, false);
});
test('cards on the left and right mirror each other', () => {
  assert.equal(cardAt(.2, 1).x, -cardAt(.2, -1).x);
});
test('on a phone, a card at rest stays inside the screen and leaves faster to the side', () => {
  const wide = .8; // the card's share of the screen's width
  for (const side of [1, -1] as const) assert.ok(Math.abs(cardAt(0, side, true).x) + wide / 2 <= .5, `side ${side}`);
  assert.ok(Math.abs(cardAt(.5, 1, true).x) > Math.abs(cardAt(.5, 1).x));
});
test('scrolling to a card puts that card at rest, for every card', () => {
  for (const n of [1, 3, 5]) for (let i = 0; i < n; i++) assert.ok(Math.abs(flight(restAt(i, n), n) - i) < 1e-9, `card ${i} of ${n}`);
});
test('the dot grows enough to cover the farthest corner of the screen', () => {
  const k = cover({ x: 300, y: 200, size: 20, width: 1000, height: 800 });
  assert.ok((20 * k) / 2 >= Math.hypot(700, 600));
});
