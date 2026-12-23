// The arithmetic. No opinions in this file: odds, values, and what they imply.

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const logit = p => { const q = clamp(p, 0.005, 0.995); return Math.log(q / (1 - q)); };
export const sigmoid = x => 1 / (1 + Math.exp(-x));
const sum = (xs, f = x => x) => xs.reduce((a, x) => a + f(x), 0);

export const placed = o => sum(o.outcomes, x => Number(x.p) || 0);

// An option is usable once some odds have been placed. Odds are scaled to total 1.
export function normalise(o) {
  const total = placed(o);
  return {
    ...o,
    outcomes: o.outcomes
      .filter(x => Number(x.p) > 0)
      .map(x => ({ ...x, p: Number(x.p) / total, v: Number(x.v) || 0 })),
  };
}

export function stats(option) {
  const o = normalise(option);
  const xs = o.outcomes;
  if (!xs.length) return null;
  const up = sum(xs, x => x.p * Math.max(0, x.v));
  const down = sum(xs, x => x.p * Math.max(0, -x.v));
  return {
    id: o.id, name: o.name, outcomes: xs, up, down, ev: up - down,
    pLoss: sum(xs, x => (x.v < 0 ? x.p : 0)),
    best: xs.reduce((a, x) => (x.v > a.v ? x : a)),
    worst: xs.reduce((a, x) => (x.v < a.v ? x : a)),
    likeliest: xs.reduce((a, x) => (x.p > a.p ? x : a)),
  };
}

export function rank(d) {
  return d.options.map(stats).filter(Boolean).sort((a, b) => b.ev - a.ev);
}

export function span(d) {
  const vs = d.options.flatMap(o => normalise(o).outcomes.map(x => x.v));
  return Math.max(1e-9, Math.max(0, ...vs) - Math.min(0, ...vs));
}

// Move the odds of a set of outcomes to `target`, keeping proportions inside and outside it.
export function setMass(option, ids, target) {
  const o = normalise(option);
  const inside = sum(o.outcomes, x => (ids.includes(x.id) ? x.p : 0));
  const t = clamp(target, 0, 1);
  if (inside <= 0 || inside >= 1) return option;
  const next = new Map(o.outcomes.map(x => [
    x.id, 100 * (ids.includes(x.id) ? (x.p * t) / inside : (x.p * (1 - t)) / (1 - inside)),
  ]));
  return { ...option, outcomes: option.outcomes.map(x => ({ ...x, p: next.has(x.id) ? next.get(x.id) : x.p })) };
}

export const withOption = (d, o) => ({ ...d, options: d.options.map(x => (x.id === o.id ? o : x)) });

// Every single number that could hand the win to a different option if it moved, nearest first.
export function flipPoints(d) {
  const r = rank(d);
  if (r.length < 2) return [];
  const [win, second] = r;
  const range = span(d);
  const out = [];
  for (const s of r) {
    const isWin = s.id === win.id;
    const target = isWin ? second.ev : win.ev;
    const rival = isWin ? second : win;
    for (const x of s.outcomes) {
      if (s.outcomes.length > 1 && x.p < 1) {
        const rest = (s.ev - x.p * x.v) / (1 - x.p);
        if (Math.abs(x.v - rest) > 1e-9) {
          const p = (target - rest) / (x.v - rest);
          if (p >= 0 && p <= 1) {
            out.push({
              kind: 'odds', optionId: s.id, option: s.name, outcomeId: x.id, label: x.label,
              now: x.p, at: p, distance: Math.abs(logit(p) - logit(x.p)),
              below: p < x.p ? (isWin ? rival : s).name : (isWin ? s : rival).name,
              from: win.name, to: isWin ? second.name : s.name,
            });
          }
        }
      }
      const v = x.v + (target - s.ev) / x.p;
      const allowed = d.unit === 'money' || Math.abs(v) <= 100;
      if (allowed) {
        out.push({
          kind: 'value', optionId: s.id, option: s.name, outcomeId: x.id, label: x.label,
          now: x.v, at: v, distance: (4 * Math.abs(v - x.v)) / range,
          from: win.name, to: isWin ? second.name : s.name,
        });
      }
    }
  }
  return out.sort((a, b) => a.distance - b.distance);
}

// Seeded so the same numbers always give the same answer.
export function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = R => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
function gamma(R, k) {
  if (k < 1) return gamma(R, k + 1) * Math.pow(1 - R(), 1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normal(R), v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(1 - R()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

// How far the odds may plausibly be off, by where they came from.
// `weight` acts like "number of past cases behind the odds"; `blur` is the spread on each value.
export const SOURCES = {
  counted: { label: 'I counted real cases', weight: 60, blur: 0.1 },
  informed: { label: 'I asked people who know', weight: 20, blur: 0.2 },
  feel: { label: 'It’s my feel for it', weight: 8, blur: 0.3 },
};

// Redraw every number within its plausible error, many times. How often is each option best?
export function robustness(d, runs = 4000) {
  const opts = d.options.map(normalise).filter(o => o.outcomes.length);
  const wins = Object.fromEntries(opts.map(o => [o.id, 0]));
  if (opts.length < 2) return wins;
  const R = rng(20);
  for (let i = 0; i < runs; i++) {
    let best = -Infinity, id = null;
    for (const o of opts) {
      const s = SOURCES[o.source] || SOURCES.feel;
      const g = o.outcomes.map(x => (o.outcomes.length === 1 ? 1 : gamma(R, x.p * s.weight)));
      const total = sum(g) || 1;
      let ev = 0;
      o.outcomes.forEach((x, j) => { ev += (g[j] / total) * (x.v + normal(R) * s.blur * Math.abs(x.v)); });
      // Exact ties are split evenly instead of always going to the first option.
      ev += (R() - 0.5) * 1e-9;
      if (ev > best) { best = ev; id = o.id; }
    }
    wins[id]++;
  }
  for (const k in wins) wins[k] /= runs;
  return wins;
}

// What it is worth to know, before choosing, how one option would turn out.
export function worthKnowing(d) {
  const r = rank(d);
  if (r.length < 2) return [];
  return r.map(s => {
    const other = Math.max(...r.filter(x => x.id !== s.id).map(x => x.ev));
    const informed = sum(s.outcomes, x => x.p * Math.max(x.v, other));
    return { optionId: s.id, option: s.name, worth: Math.max(0, informed - r[0].ev) };
  }).sort((a, b) => b.worth - a.worth);
}

const top = (xs, f) => {
  const m = Math.max(...xs.map(f));
  return xs.filter(x => Math.abs(f(x) - m) < 1e-9);
};
export function otherRules(d) {
  const r = rank(d);
  if (r.length < 2) return [];
  return [
    { id: 'average', name: 'Best on average', say: 'if you could make this choice many times over', picks: top(r, s => s.ev) },
    { id: 'worst', name: 'Best worst case', say: 'if what matters most is avoiding disaster', picks: top(r, s => s.worst.v) },
    { id: 'likely', name: 'Best likely case', say: 'if only the single most likely result happens', picks: top(r, s => s.likeliest.v) },
    { id: 'loss', name: 'Losses count double', say: 'if losing hurts twice as much as winning helps', picks: top(r, s => s.up - 2 * s.down) },
  ];
}

// How many times worse must a loss feel than an equal gain for `leanId` to tie with the leader?
export function impliedLossWeight(d, leanId) {
  const r = rank(d);
  const L = r.find(s => s.id === leanId), B = r[0];
  if (!L || !B || L.id === B.id || B.ev - L.ev < 1e-9) return { ahead: true };
  let need = Infinity;
  // It has to beat every rival at once, so check each crossing point.
  const beatsAll = k => r.every(s => L.up - k * L.down >= s.up - k * s.down - 1e-9);
  for (const s of r) {
    if (s.id === L.id || s.down <= L.down) continue;
    const k = (s.up - L.up) / (s.down - L.down);
    if (k > 1 && beatsAll(k + 1e-9)) need = Math.min(need, k);
  }
  return { ahead: false, k: need };
}

// The claim an option rests on: ending up ahead of today, or its best case if that doesn't split it.
export function claimOf(option) {
  const s = stats(option);
  if (!s || s.outcomes.length < 2) return null;
  let good = s.outcomes.filter(x => x.v > 0);
  if (!good.length || good.length === s.outcomes.length) good = [s.best];
  return { ids: good.map(x => x.id), labels: good.map(x => x.label), p: sum(good, x => x.p) };
}

// The option whose odds deserve the hard questions: the lean, or else the strongest uncertain one.
export function claimOption(d) {
  const lean = d.options.find(o => o.id === d.lean);
  if (lean && claimOf(lean)) return lean;
  const r = rank(d).find(s => s.outcomes.length > 1);
  return r ? d.options.find(o => o.id === r.id) : null;
}
export function rivalOf(d, id) {
  const r = rank(d).find(s => s.id !== id);
  return r ? d.options.find(o => o.id === r.id) : null;
}
