import { logit, sigmoid, normalise, clamp } from './engine.js';

// Turn everything that has been settled into (said, happened) pairs.
export function records(state, kind = 'all') {
  const out = [];
  if (kind !== 'warmup') {
    for (const f of state.forecasts) if (f.result !== null) out.push({ p: f.p / 100, hit: f.result ? 1 : 0 });
    for (const d of state.decisions) {
      if (!d.review || d.example) continue;
      const o = d.commit.snapshot.options.find(x => x.id === d.commit.optionId);
      const xs = o ? normalise(o).outcomes : [];
      if (xs.length > 1) for (const x of xs) out.push({ p: x.p, hit: x.id === d.review.outcomeId ? 1 : 0 });
    }
  }
  if (kind !== 'forecasts') for (const q of state.quiz) out.push({ p: q.c / 100, hit: q.right ? 1 : 0 });
  return out;
}

export const brier = rs => (rs.length ? rs.reduce((a, r) => a + (r.p - r.hit) ** 2, 0) / rs.length : null);

export function wilson(k, n, z = 1.96) {
  const p = k / n, d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

export function bins(rs) {
  const b = new Map();
  for (const r of rs) {
    const k = clamp(Math.round(r.p * 10), 0, 10);
    const e = b.get(k) || { said: 0, hits: 0, n: 0 };
    e.said += r.p; e.hits += r.hit; e.n++;
    b.set(k, e);
  }
  return [...b.entries()].sort((a, c) => a[0] - c[0]).map(([k, e]) => ({
    k, n: e.n, said: e.said / e.n, happened: e.hits / e.n, range: wilson(e.hits, e.n),
  }));
}

// One number for "how much should your odds be pulled in?" 1 = take them as they are,
// below 1 = too extreme. A prior centred on 1 keeps small samples from shouting.
export function slope(rs) {
  let best = 1, bestL = -Infinity;
  for (let a = 0.1; a <= 2.501; a += 0.01) {
    let L = -((a - 1) ** 2) / (2 * 0.25);
    for (const r of rs) {
      const q = clamp(sigmoid(a * logit(r.p)), 1e-6, 1 - 1e-6);
      L += r.hit ? Math.log(q) : Math.log(1 - q);
    }
    if (L > bestL) { bestL = L; best = a; }
  }
  return Math.round(best * 100) / 100;
}

export const MIN_FORECASTS = 15;
export const MIN_WARMUP = 20;

// Real forecasts beat warm-up questions as evidence, once there are enough of them.
export function personalSlope(state) {
  const real = records(state, 'forecasts');
  if (real.length >= MIN_FORECASTS) return { a: slope(real), n: real.length, from: 'forecasts' };
  const w = records(state, 'warmup');
  if (w.length >= MIN_WARMUP) return { a: slope(w), n: w.length, from: 'warmup' };
  return null;
}
export const adjust = (p, a) => sigmoid(a * logit(p));

// Was it a good call? Judged only on what was known when it was made.
export function verdictOf(d) {
  const won = d.review.value >= d.commit.expected;
  return { sound: d.commit.sound, won, key: (d.commit.sound ? 'sound' : 'shaky') + (won ? 'Won' : 'Lost') };
}
