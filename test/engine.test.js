import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import * as C from '../src/checks.js';
import * as K from '../src/calibration.js';

const o = (id, outcomes, extra = {}) => ({ id, name: id.toUpperCase(), source: 'feel', outcomes: outcomes.map(([p, v], i) => ({ id: id + i, label: id + ' result ' + i, p, v })), ...extra });
const make = (extra = {}) => ({ unit: 'points', reversible: 'costly', lean: 'a', usual: 'b', sure: 70, answers: {}, resolved: {},
  options: [o('a', [[40, 80], [60, -30]]), o('b', [[70, 10], [30, -5]])], ...extra });
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} != ${b}`);
const get = (d, id, personal) => C.audit(d, personal).results.find(r => r.id === id);

test('expected value and unnormalised odds', () => {
  near(E.stats(o('a', [[40, 80], [60, -30]])).ev, 14);
  near(E.stats(o('a', [[4, 80], [6, -30]])).ev, 14);
  assert.equal(E.stats(o('a', [[0, 5]])), null);
});

test('every flip point really is a tie, checked by plugging it back in', () => {
  const R = E.rng(3); let n = 0;
  for (let t = 0; t < 300; t++) {
    const d = make({ unit: t % 2 ? 'money' : 'points', options: ['a', 'b', 'c'].slice(0, 2 + (t % 2)).map(id => o(id, Array.from({ length: 1 + Math.floor(R() * 4) }, () => [1 + R() * 99, R() * 200 - 100]))) });
    const first = E.rank(d)[0];
    for (const f of E.flipPoints(d)) {
      const opt = d.options.find(x => x.id === f.optionId);
      const moved = f.kind === 'odds' ? E.setMass(opt, [f.outcomeId], f.at) : { ...E.normalise(opt), outcomes: E.normalise(opt).outcomes.map(x => x.id === f.outcomeId ? { ...x, v: f.at } : x) };
      const r = E.rank(E.withOption(d, moved));
      near(r[0].ev, r[1].ev, 1e-6);
      assert.ok([r[0].id, r[1].id].includes(first.id)); n++;
    }
  }
  assert.ok(n > 1000);
});

test('a flip point says correctly who wins below it', () => {
  const R = E.rng(9);
  for (let t = 0; t < 200; t++) {
    const d = make({ options: ['a', 'b', 'c'].map(id => o(id, [[1 + R() * 99, R() * 100], [1 + R() * 99, -R() * 100], [20, 5]])) });
    for (const f of E.flipPoints(d).filter(f => f.kind === 'odds' && f.at > 0.02 && f.at < 0.98)) {
      const opt = d.options.find(x => x.id === f.optionId);
      const at = p => E.rank(E.withOption(d, E.setMass(opt, [f.outcomeId], p)))[0].name;
      assert.equal(at(f.at - 0.001), f.below); assert.notEqual(at(f.at + 0.001), f.below);
    }
  }
});

test('setMass keeps the total and the proportions', () => {
  const x = E.setMass(o('a', [[20, 1], [20, 2], [60, 3]]), ['a0', 'a1'], 0.8).outcomes;
  near(x[0].p, 40); near(x[1].p, 40); near(x[2].p, 20);
});

test('robustness is repeatable, sums to 1 and splits equals evenly', () => {
  const d = make(); const a = E.robustness(d);
  assert.deepEqual(a, E.robustness(d)); near(a.a + a.b, 1);
  const twin = make({ options: [o('a', [[50, 50], [50, -50]]), o('b', [[50, 50], [50, -50]])] });
  near(E.robustness(twin).a, 0.5, 0.04);
  const same = make({ options: [o('a', [[100, 0]]), o('b', [[100, 0]])] });
  near(E.robustness(same).a, 0.5, 0.04);
  const better = src => E.robustness(make({ options: [o('a', [[60, 50], [40, -50]], { source: src }), o('b', [[100, 0]])] })).a;
  assert.ok(better('counted') > better('feel'));
});

test('value of knowing', () => {
  // Knowing how a turns out: 0.4*80 + 0.6*5.5 = 35.3, against 14 now.
  near(E.worthKnowing(make()).find(x => x.optionId === 'a').worth, 21.3);
});

test('implied loss weight ties the lean with the leader', () => {
  const d = make({ lean: 'b' }); const { k } = E.impliedLossWeight(d, 'b');
  const [A, B] = d.options.map(E.stats);
  near(A.up - k * A.down, B.up - k * B.down); assert.ok(k > 1);
  assert.equal(E.impliedLossWeight(make(), 'a').ahead, true);
  assert.equal(E.impliedLossWeight(make({ options: [o('a', [[50, 10], [50, -90]]), o('b', [[100, 5]])] }), 'a').k, Infinity);
});

test('planning fallacy: gap, guess, and correction that flips', () => {
  assert.equal(get(make({ answers: { 'outside:a': 38 } }), 'outside').level, 0);
  const r = get(make({ answers: { 'outside:a': 10, 'outsideHow:a': 'counted' } }), 'outside');
  assert.equal(r.level, 2); assert.match(r.fixes[1].effect, /B comes out ahead instead of A/);
  assert.equal(get(make({ answers: { 'outside:a': 10 } }), 'outside').level, 1);
  assert.match(get(make({ answers: { 'outside:a': 80 } }), 'outside').headline, /below/);
  assert.equal(get(make(), 'outside'), undefined);
});

test('conjunction: impossible totals are contradictions, linked steps are not', () => {
  const s = (...ps) => ({ 'steps:a': ps.map(p => ({ t: '', p })) });
  assert.equal(get(make({ answers: s(30, 90) }), 'steps').level, 3);
  assert.ok([1, 2].includes(get(make({ answers: s(50, 50) }), 'steps').level));
  assert.equal(get(make({ answers: s(70, 60) }), 'steps').level, 0);
  assert.equal(get(make({ answers: s(70) }), 'steps'), undefined);
});

test('sunk cost, status quo, friend, frame, evidence, timing, pressure, mood', () => {
  assert.equal(get(make({ answers: { 'invested:a': 'lot', 'fresh:a': 'no' } }), 'sunk').level, 3);
  assert.equal(get(make({ answers: { 'invested:a': 'none' } }), 'sunk').level, 0);
  assert.equal(get(make({ lean: 'b', answers: { 'swap:a': 'no' } }), 'usual').level, 2);
  assert.equal(get(make({ lean: 'b', answers: { 'swap:a': 'yes' } }), 'usual').level, 0);
  assert.equal(get(make({ answers: { friend: 'b' } }), 'friend').level, 2);
  assert.equal(get(make({ answers: { vanish: 'unlisted' } }), 'frame').level, 2);
  assert.equal(get(make({ answers: { 'factsFor:a': 6, 'factsAgainst:a': 1, 'mind:a': 'no' } }), 'evidence').level, 2);
  assert.equal(get(make({ answers: { 'factsFor:a': 4, 'factsAgainst:a': 3, 'mind:a': 'yes' } }), 'evidence').level, 0);
  assert.ok(get(make({ answers: { soon: 'a', later: 'b' } }), 'later').level > 0);
  assert.equal(get(make({ reversible: 'no', answers: { clock: 'pusher' } }), 'clock').level, 2);
  assert.equal(get(make({ reversible: 'no', answers: { state: 'angry' } }), 'state').level, 2);
});

test('loss aversion and gut-versus-numbers never both fire', () => {
  const R = E.rng(5);
  for (let t = 0; t < 300; t++) {
    const d = make({ options: ['a', 'b'].map(id => o(id, [[1 + R() * 99, R() * 100], [1 + R() * 99, -R() * 100]])) });
    const fired = ['loss', 'against'].filter(id => get(d, id)?.level > 0).length;
    assert.ok(fired <= 1);
    assert.equal(fired === 1, E.rank(d)[0].id !== 'a');
  }
});

test('answers stay tied to the option they were about', () => {
  const d = make({ options: [o('a', [[40, 80], [60, -30]]), o('b', [[50, 20], [50, -5]])], answers: { 'outside:a': 5 } });
  assert.ok(get(d, 'outside')); assert.equal(get({ ...d, lean: 'b' }, 'outside'), undefined);
});

test('nothing crashes on thin or odd input', () => {
  for (const d of [make({ options: [] }), make({ options: [o('a', [[100, 0]])] }), make({ lean: null, usual: null }), make({ options: [o('a', [[100, 0]]), o('b', [[100, 0]])] }), make({ options: [o('a', []), o('b', [[10, 3]])] }), make({ lean: 'zzz' })]) {
    const a = C.audit(d), v = C.verdict(d); C.questions(d); C.ruin(d); E.otherRules(d);
    if (v) assert.ok(C.nextStep(d, a, v, E.worthKnowing(d)).title);
  }
});

test('ruin overrides a winning average', () => {
  const d = make({ answers: { 'recover:a': 'no' } });
  assert.match(C.nextStep(d, C.audit(d), C.verdict(d), E.worthKnowing(d)).title, /Shrink/);
});

test('calibration slope finds over- and under-confidence', () => {
  // Averaged over ten simulated people: one person's estimate wobbles by about 0.07 to 0.1.
  const person = (a, seed) => { const R = E.rng(seed); return Array.from({ length: 800 }, () => { const p = 0.02 + R() * 0.96; return { p, hit: R() < E.sigmoid(a * E.logit(p)) ? 1 : 0 }; }); };
  const mean = a => Array.from({ length: 10 }, (_, i) => K.slope(person(a, 7919 * (i + 1)))).reduce((x, y) => x + y) / 10;
  near(mean(0.5), 0.5, 0.08); near(mean(1), 1, 0.08); near(mean(1.6), 1.6, 0.12);
  assert.equal(K.slope([]), 1);
  near(K.brier([{ p: 1, hit: 1 }, { p: 0.5, hit: 0 }]), 0.125);
  const [lo, hi] = K.wilson(8, 10); near(lo, 0.49, 0.01); near(hi, 0.943, 0.01);
});

test('history check pulls odds in and separates warm-up from forecasts', () => {
  const d = make({ options: [o('a', [[90, 20], [10, -100]]), o('b', [[60, 6], [40, 0]])] });
  const r = get(d, 'history', { a: 0.5, n: 40, from: 'forecasts' });
  assert.equal(r.level, 2); assert.match(r.evidence[1], /90%.*75%/);
  assert.equal(get(d, 'history', { a: 0.5, n: 40, from: 'warmup' }).level, 1);
  assert.equal(get(d, 'history', { a: 1, n: 40, from: 'forecasts' }).level, 0);
});
