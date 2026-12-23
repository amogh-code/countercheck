// The rules behind the nine experiments. Pure functions, no drawing.
import { rng } from './engine.js';

/* ---------- 1. guess the next key ---------- */
// Remembers what you pressed after each recent pattern and bets you will do it again.
// The guess is fixed before the key is seen, so it can't cheat.
export class Guesser {
  constructor(depth = 5) { this.depth = depth; this.seen = []; this.counts = new Map(); this.right = 0; this.tries = 0; }
  predict() {
    let score = 0;
    for (let k = 1; k <= Math.min(this.depth, this.seen.length); k++) {
      const c = this.counts.get(this.seen.slice(-k).join(''));
      if (c) score += ((c[1] - c[0]) / (c[0] + c[1] + 1)) * k; // longer patterns count for more
    }
    // With nothing to go on: people acting random switch sides more often than a coin does.
    if (Math.abs(score) < 1e-9) return this.seen.length ? 1 - this.seen.at(-1) : 1;
    return score > 0 ? 1 : 0;
  }
  press(bit) {
    const guess = this.predict(), hit = guess === bit;
    for (let k = 1; k <= Math.min(this.depth, this.seen.length); k++) {
      const key = this.seen.slice(-k).join(''), c = this.counts.get(key) || [0, 0];
      c[bit]++; this.counts.set(key, c);
    }
    this.seen.push(bit); this.tries++; if (hit) this.right++;
    return { guess, hit };
  }
  get rate() { return this.tries ? this.right / this.tries : 0; }
}
export function switchRate(seq) {
  let n = 0;
  for (let i = 1; i < seq.length; i++) if (seq[i] !== seq[i - 1]) n++;
  return seq.length > 1 ? n / (seq.length - 1) : 0;
}

/* ---------- 2. the coin that favours you ---------- */
export const COIN = { start: 1000, p: 0.6, flips: 40 };
export function lives(share, { runs = 200, flips = COIN.flips, p = COIN.p, seed = 5 } = {}) {
  const R = rng(seed);
  return Array.from({ length: runs }, () => {
    const path = [1];
    for (let j = 0; j < flips; j++) path.push(path[j] * (R() < p ? 1 + share : 1 - share));
    return path;
  });
}
// Where the typical life ends up if it always bets the same share.
export function typical(share, flips = COIN.flips, p = COIN.p) {
  return (1 + share) ** (flips * p) * (1 - share) ** (flips * (1 - p));
}
export const bestShare = p => Math.max(0, 2 * p - 1);

/* ---------- 3. crack the rule ---------- */
export const fitsRule = ([a, b, c]) => a < b && b < c;
export const HUNCHES = [
  { id: 'step2', say: 'Going up by 2', fits: ([a, b, c]) => b - a === 2 && c - b === 2 },
  { id: 'even', say: 'Even numbers, going up', fits: t => t.every(x => x % 2 === 0) && fitsRule(t) },
  { id: 'steps', say: 'Going up in equal steps', fits: ([a, b, c]) => b > a && b - a === c - b },
  { id: 'sum', say: 'First two add to the third', fits: ([a, b, c]) => a + b === c },
  { id: 'up', say: 'Any numbers, going up', fits: fitsRule },
  { id: 'any', say: 'Any three numbers', fits: () => true },
];
const SURPRISES = [[1, 2, 9], [5, 8, 40], [3, 6, 9], [6, 4, 2]];
export function ruleReport(tests, hunchId) {
  const h = HUNCHES.find(x => x.id === hunchId);
  return {
    right: hunchId === 'up',
    risky: tests.filter(t => !h.fits(t)).length, // only these could have proved the hunch wrong
    surprise: SURPRISES.find(t => h.fits(t) !== fitsRule(t)) || null,
  };
}

/* ---------- 4. the doors ---------- */
// The host never opens your door or the prize. All but one of the rest get opened.
export function hostLeaves(prize, pick, n, R = Math.random) {
  if (pick !== prize) return prize;
  const others = Array.from({ length: n }, (_, i) => i).filter(i => i !== pick);
  return others[Math.floor(R() * others.length)];
}
export function playDoors(runs, n, R = Math.random) {
  let stay = 0;
  for (let i = 0; i < runs; i++) if (Math.floor(R() * n) === Math.floor(R() * n)) stay++;
  return { stay, swap: runs - stay };
}

/* ---------- 5. the positive test ---------- */
export function positive({ base, hit, alarm }, people = 1000) {
  const ill = Math.round(people * base), caught = Math.round(ill * hit), scared = Math.round((people - ill) * alarm);
  return { ill, caught, scared, all: caught + scared, chance: caught + scared ? caught / (caught + scared) : 0 };
}

/* ---------- 7 and 8. what a loss weighs, what a month costs ---------- */
export const lossWeight = (gain, loss) => gain / loss;
export const monthCost = (near, far) => ({ near: near - 1000, far: far - 1000, gap: near - far });

/* ---------- 9. the dry field ---------- */
// Every hole costs the same and the chance falls each time. What you've spent never enters into it.
export const WELL = { cost: 100, prize: 1000, start: 0.16, fade: 0.9, holes: 14 };
export const wellChance = n => WELL.start * WELL.fade ** n;
export function wellStop() {
  let n = 0;
  while (wellChance(n) * WELL.prize > WELL.cost) n++;
  return n;
}
