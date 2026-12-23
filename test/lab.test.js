import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/lab.js';
import { rng } from '../src/engine.js';
const near = (a, b, e) => assert.ok(Math.abs(a - b) < e, `${a} is not near ${b}`);
const play = (next, n = 60, people = 300) => { const R = rng(3); let sum = 0; for (let k = 0; k < people; k++) { const g = new L.Guesser(), seq = []; for (let i = 0; i < n; i++) { const b = next(seq, R); seq.push(b); g.press(b); } sum += g.rate; } return sum / people; };

test('the guesser gets half of a real coin, and more of anyone with a habit', () => {
  near(play((s, R) => (R() < 0.5 ? 1 : 0)), 0.5, 0.015);
  assert.ok(play((s, R) => (s.length && R() < 0.7 ? 1 - s.at(-1) : R() < 0.5 ? 1 : 0)) > 0.57);
  assert.ok(play(s => (s.length % 3 ? 0 : 1)) > 0.85);
  near(L.switchRate([0, 1, 0, 0]), 2 / 3, 1e-9);
});
test('the coin: a fifth is best, and betting too much ruins the typical life', () => {
  let best = 0; for (let s = 0; s < 1; s += 0.01) if (L.typical(s) > L.typical(best)) best = s;
  near(best, L.bestShare(0.6), 0.011); assert.ok(L.typical(0.5) < 1); assert.equal(L.typical(0), 1);
  const down = s => L.lives(s, { runs: 2000 }).filter(p => p.at(-1) < 1).length / 2000;
  assert.ok(down(0.2) < 0.4 && down(0.6) > 0.7);
});
test('the rule: only a test that breaks your hunch counts', () => {
  const r = L.ruleReport([[4, 6, 8], [1, 2, 9]], 'step2'); assert.equal(r.right, false); assert.equal(r.risky, 1); assert.ok(L.fitsRule(r.surprise));
  for (const h of L.HUNCHES) assert.equal(!!L.ruleReport([], h.id).surprise, h.id !== 'up');
});
test('the doors: swapping wins all but one in n, and the host never gives the prize away', () => {
  const R = rng(8); for (const n of [3, 10]) near(L.playDoors(30000, n, R).swap / 30000, 1 - 1 / n, 0.01);
  for (let i = 0; i < 500; i++) { const prize = Math.floor(R() * 5), pick = Math.floor(R() * 5), left = L.hostLeaves(prize, pick, 5, R); assert.notEqual(left, pick); assert.ok(left === prize || pick === prize); }
});
test('the test, the month and the well', () => {
  assert.deepEqual(L.positive({ base: 0.01, hit: 0.8, alarm: 0.1 }), { ill: 10, caught: 8, scared: 99, all: 107, chance: 8 / 107 });
  assert.equal(L.positive({ base: 0, hit: 1, alarm: 0 }).chance, 0); assert.equal(L.monthCost(1500, 1200).gap, 300);
  const n = L.wellStop(); assert.equal(n, 5); assert.ok(L.wellChance(n - 1) * L.WELL.prize > L.WELL.cost && L.wellChance(n) * L.WELL.prize <= L.WELL.cost);
});
