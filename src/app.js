import {
  clamp, placed, normalise, stats, rank, setMass, flipPoints, SOURCES, worthKnowing, otherRules, robustness,
} from './engine.js';
import {
  records, brier, bins, slope, personalSlope, adjust, verdictOf, MIN_FORECASTS, MIN_WARMUP,
} from './calibration.js';
import { audit, questions, answered, verdict, nextStep, people, pct, CHECK_INFO, LEVELS, optName } from './checks.js';
import { Rooms } from './rooms.js';
import { BASE_RATES, RESEARCH, EXAMPLES, QUIZ } from './data.js';

/* ---------- state ---------- */
const KEY = 'countercheck.v1';
const uid = () => Math.random().toString(36).slice(2, 9);
const DAY = 864e5;
const empty = () => ({ decisions: [], forecasts: [], quiz: [], theme: null, lab: {} });
let state = load();
let ui = { view: 'home', id: null, step: 1, open: {}, confirm: null, quiz: null, preview: false, review: null };
let storageOk = true;

function clean(s) {
  const num = (x, f = 0) => (Number.isFinite(Number(x)) ? Number(x) : f);
  const arr = x => (Array.isArray(x) ? x : []);
  const out = empty();
  for (const d of arr(s.decisions)) {
    if (!d || !Array.isArray(d.options)) continue;
    const options = d.options.map(o => ({
      id: String(o.id), name: String(o.name ?? ''), source: SOURCES[o.source] ? o.source : 'feel',
      outcomes: arr(o.outcomes).map(x => ({ id: String(x.id), label: String(x.label ?? ''), p: x.p === '' || x.p == null ? '' : clamp(num(x.p), 0, 100), v: x.v === '' || x.v == null ? '' : num(x.v) })),
    }));
    if (d.commit && !Array.isArray(d.commit.snapshot?.options)) continue;
    out.decisions.push({ ...blank(), ...d, id: String(d.id), title: String(d.title ?? ''), options, answers: d.answers || {}, resolved: d.resolved || {}, undo: arr(d.undo), premortem: arr(d.premortem) });
  }
  out.forecasts = arr(s.forecasts).filter(f => f && f.text).map(f => ({ id: String(f.id), text: String(f.text), p: clamp(num(f.p, 50), 0, 100), due: String(f.due ?? ''), decisionId: f.decisionId ?? null, result: typeof f.result === 'boolean' ? f.result : null }));
  out.quiz = arr(s.quiz).filter(q => q && Number.isFinite(q.c)).map(q => ({ q: num(q.q), c: clamp(q.c, 50, 100), right: !!q.right }));
  for (const r of Rooms) if (typeof s.lab?.[r.id] === 'string') out.lab[r.id] = s.lab[r.id].slice(0, 12);
  out.theme = ['light', 'dark'].includes(s.theme) ? s.theme : null;
  return out;
}
function load() {
  try { const raw = localStorage.getItem(KEY); return raw ? clean(JSON.parse(raw)) : empty(); } catch { return empty(); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {
    if (storageOk) toast('This browser is not letting the page save. Your work will be lost when you close it.');
    storageOk = false;
  }
}
function blank() {
  return {
    id: uid(), title: '', unit: 'points', currency: '₹', reversible: 'costly', lean: null, usual: null, sure: 70,
    created: Date.now(), status: 'draft', answers: {}, resolved: {}, undo: [], premortem: [], step: 1,
    options: [newOption(''), newOption('')], commit: null, review: null, example: false,
  };
}
function newOption(name) {
  return { id: uid(), name, source: 'feel', outcomes: [{ id: uid(), label: '', p: '', v: '' }, { id: uid(), label: '', p: '', v: '' }] };
}

// The two-option choice on the front page, there to be dragged.
const demo = {
  id: 'demo', unit: 'points', usual: 'stay', lean: 'go', answers: {}, resolved: {}, options: [
    { id: 'go', name: 'Start the company', source: 'feel', outcomes: [{ id: 'g1', label: 'It works', p: 40, v: 85 }, { id: 'g2', label: 'It drags on', p: 25, v: -10 }, { id: 'g3', label: 'It fails', p: 35, v: -50 }] },
    { id: 'stay', name: 'Keep the job', source: 'feel', outcomes: [{ id: 's1', label: 'Steady', p: 80, v: 12 }, { id: 's2', label: 'Laid off', p: 20, v: -30 }] },
  ],
};
const cur = () => state.decisions.find(d => d.id === ui.id);
const byId = id => (id === 'demo' ? demo : state.decisions.find(d => d.id === id));

/* ---------- words and numbers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
const SYMBOLS = ['₹', '$', '€', '£'];
function money(n, c) {
  const a = Math.abs(n), t = (x, u) => `${Number(x.toPrecision(3))}${u}`;
  if (c === '₹') return a >= 1e7 ? t(a / 1e7, ' crore') : a >= 1e5 ? t(a / 1e5, ' lakh') : Math.round(a).toLocaleString('en-IN');
  return a >= 1e9 ? t(a / 1e9, 'bn') : a >= 1e6 ? t(a / 1e6, 'm') : Math.round(a).toLocaleString('en-US');
}
function val(d, v, sign = true) {
  const r = d.unit === 'money' ? Math.round(v) : Math.abs(v) < 10 ? Math.round(v * 10) / 10 : Math.round(v);
  const s = r > 0 && sign ? '+' : r < 0 ? '−' : '';
  return d.unit === 'money' ? `${s}${d.currency}${money(r, d.currency)}` : `${s}${Math.abs(r)}`;
}
const fill = (d, s) => esc(s).replace(/\{v:([^}]+)\}/g, (_, n) => `<b class="num">${val(d, Number(n))}</b>`);
const plain = (d, s) => s.replace(/\{v:([^}]+)\}/g, (_, n) => val(d, Number(n)));
const date = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const iso = t => { const x = new Date(t); return new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const labelled = o => ({ ...o, name: o.name.trim() || 'Unnamed option', outcomes: o.outcomes.map((x, i) => ({ ...x, label: x.label.trim() || `Outcome ${i + 1}` })) });
const view = d => ({ ...d, options: d.options.map(labelled) }); // blanks get names before the engine sees them
// Option names are phrases (“Take the job”), so sentences need them in quotes.
const spoken = d => { const e = view(d); return { ...e, options: e.options.map(o => ({ ...o, name: `“${o.name}”` })) }; };
const sig = n => (Math.abs(n) >= 1000 ? Number(n.toPrecision(2)) : n);

const MARKS = {
  0: '<svg class="mark m0" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13l5 6L20 4"/></svg>',
  1: '<svg class="mark m1" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8a4 4 0 1 1 5.5 3.7c-1.2.6-1.5 1.3-1.5 2.8M12 19v.5"/></svg>',
  2: '<svg class="mark m2" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M12 19.5v.5"/></svg>',
  3: '<svg class="mark m3" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16M4 16h16M16 3L8 22"/></svg>',
};

/* ---------- the skyline: width is chance, height is value, area is what it adds ---------- */
function scaleOf(d, fit) {
  const vs = d.options.flatMap(o => o.outcomes.map(x => Number(x.v) || 0));
  if (fit) {
    const hi = Math.max(0, ...vs), lo = Math.min(0, ...vs), r = hi - lo || 1;
    return { hi: hi + r * 0.08, lo: lo - r * 0.08 };
  }
  if (d.unit !== 'money') return { hi: 100, lo: -100 };
  const m = Math.max(1000, ...vs.map(Math.abs)) * 1.25;
  return { hi: m, lo: -m };
}
function sky(d, opt, { edit = false, fit = false, order = null, flip = null, scale = scaleOf(d, fit) } = {}) {
  const y = v => (100 * (scale.hi - v)) / (scale.hi - scale.lo);
  const total = Math.max(placed(opt), edit ? 100 : 0) || 100;
  let xs = opt.outcomes.map((x, i) => ({ ...x, i, w: (100 * (Number(x.p) || 0)) / total, v: Number(x.v) || 0 }));
  if (order) xs = [...xs.filter(x => x.id === order), ...xs.filter(x => x.id !== order)];
  const zero = y(0), s = stats(opt);
  let left = 0, blocks = '', grips = '', caps = '';
  const live = xs.filter(x => x.w > 0);
  live.forEach((x, n) => {
    const a = Math.min(zero, y(x.v)), h = Math.abs(y(x.v) - zero);
    const name = x.label.trim() || `Outcome ${x.i + 1}`;
    blocks += `<div class="blk ${x.v < 0 ? 'neg' : 'pos'}" style="left:${left}%;width:${x.w}%;top:${a}%;height:${h}%"></div>`;
    caps += `<div class="cap" style="width:${x.w}%">${x.w < 7 ? '' : `<b>${pct(x.w / 100)}</b><span>${x.w < 13 ? '' : esc(name)}</span>`}</div>`;
    if (edit) grips += `<div class="grip v ${x.v < 0 ? 'neg' : 'pos'}" role="slider" tabindex="0" data-grip="v" data-d="${esc(d.id)}" data-o="${esc(opt.id)}" data-x="${esc(x.id)}" data-f="v-${esc(x.id)}" style="left:${left}%;width:${x.w}%;top:${y(x.v)}%" aria-label="Value of ${esc(name)}" aria-valuemin="${Math.round(scale.lo)}" aria-valuemax="${Math.round(scale.hi)}" aria-valuenow="${Math.round(x.v)}" aria-valuetext="${esc(val(d, x.v))}"><i></i></div>`;
    left += x.w;
    if (edit && n < live.length - 1) {
      const nx = live[n + 1];
      grips += `<div class="grip p" role="slider" tabindex="0" data-grip="p" data-d="${esc(d.id)}" data-o="${esc(opt.id)}" data-x="${esc(x.id)}" data-y="${esc(nx.id)}" data-f="p-${esc(x.id)}" style="left:${left}%" aria-label="Chance of ${esc(name)}, traded against ${esc(nx.label.trim() || 'the next outcome')}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(x.w)}" aria-valuetext="${pct(x.w / 100)}"><i></i></div>`;
    }
  });
  if (edit && left < 99.5) blocks += `<div class="unplaced" style="left:${left}%;width:${100 - left}%"><span>${Math.round(100 - left)}% not placed yet</span></div>`;
  const avg = s ? `<div class="avg ${s.ev < 0 ? 'low' : ''}" style="top:${y(s.ev)}%"><span>average ${val(d, s.ev)}</span></div>` : '';
  const mark = flip ? `<div class="flip" style="left:${flip.at * 100}%"><span class="${flip.at > 0.6 ? 'l' : ''}">${esc(flip.text)}</span></div>` : '';
  return `<div class="skybox" data-sky="${esc(d.id)}/${esc(opt.id)}"><div class="sky" ${edit ? '' : `role="img" aria-label="${esc(opt.name)}: ${esc(xs.map(x => `${x.label} ${pct(x.w / 100)} at ${val(d, x.v)}`).join('; '))}. ${s ? `Average ${val(d, s.ev)}` : ''}"`}>${blocks}<div class="zero" style="top:${zero}%"></div>${avg}${mark}${grips}</div><div class="caps" aria-hidden="true">${caps}</div></div>`;
}

/* ---------- pages ---------- */
function topBar() {
  const due = dueItems().length;
  const tab = (v, t, n) => `<button class="tab" data-act="go" data-arg="${v}" ${ui.view === v || (v === 'decide' && ['decision', 'record', 'warmup'].includes(ui.view)) ? 'aria-current="page"' : ''}>${t}${n ? `<span class="count">${n}<span class="sr"> due</span></span>` : ''}</button>`;
  return `<button class="brand" data-act="go" data-arg="home">Countercheck</button>
  <nav aria-label="Main">${tab('home', 'Experiments', 0)}${tab('decide', 'Decide', due)}${tab('how', 'How it works', 0)}</nav>
  <button class="tab theme" data-act="theme" ${ui.view === 'home' ? 'hidden' : ''} aria-label="Switch between light and dark">${dark() ? 'Light' : 'Dark'}</button>`;
}
const dark = () => (state.theme ? state.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);

function demoLine() {
  const r = rank(demo), a = r[0], b = r[1];
  const f = flipPoints(demo).filter(x => x.kind === 'odds' && x.optionId === 'go' && x.outcomeId === 'g1')[0];
  if (Math.abs(a.ev - b.ev) < 0.5) return 'Dead level. The smallest nudge decides it.';
  return `<b>${esc(a.name)}</b> is ahead, ${val(demo, a.ev)} to ${val(demo, b.ev)}.${f ? ` That flips if “It works” ${f.at < f.now ? 'drops below' : 'rises above'} ${pct(f.at)}.` : ''}`;
}

/* ---------- the experiments ---------- */
const NOW = ['Your mind repeats itself more than you feel it does.', 'You can have the odds on your side and still go broke.', 'Tell a friend: the test that could prove you wrong is the only one worth running.'];
const cells = () => Rooms.map((r, i) => `<li><a href="#${r.id}" data-act="room" data-arg="${r.id}" class="${state.lab[r.id] ? 'done' : ''}" aria-label="Experiment ${i + 1}: ${esc(r.say)}${state.lab[r.id] ? ` Your result: ${esc(state.lab[r.id])}` : ''}"><b>${state.lab[r.id] ? esc(state.lab[r.id]) : i + 1}</b></a></li>`).join('');
const tally = () => Rooms.map((r, i) => `<li class="${r.tone} ${state.lab[r.id] ? 'done' : ''}"><a href="#${r.id}" data-act="room" data-arg="${r.id}"><span>${esc(r.name)}</span><b>${state.lab[r.id] ? esc(state.lab[r.id]) : '?'}</b></a></li>`).join('');
function lab() {
  return `<ol class="strip" aria-label="Your nine results">${cells()}</ol>
  ${Rooms.map((r, i) => `<section class="room ${r.tone}" id="${r.id}"><div class="in"><h${i ? 2 : 1} ${i ? '' : 'tabindex="-1"'}>${esc(r.say)}</h${i ? 2 : 1}>
    <p class="res" aria-live="polite">${esc(r.hint)}</p><div class="toy"></div>
    <details class="why"><summary>Why?</summary>${r.why.map(t => `<p>${t}</p>`).join('')}</details></div></section>`).join('')}
  <section class="room paper end"><div class="in"><ol class="tally" aria-label="Your mind, in nine numbers">${tally()}</ol>
    <now-you-know>${NOW.map(t => `<p>${t}</p>`).join('')}</now-you-know></div></section>
  <section class="room night last"><div class="in"><h2>Now try it on a real choice.</h2><button class="go" data-act="go" data-arg="decide" data-touch>Bring a decision</button></div></section>`;
}
function mountLab() {
  for (const r of Rooms) {
    const el = document.getElementById(r.id);
    r.build(el, el.querySelector('.toy'), v => {
      state.lab[r.id] = v; save();
      document.querySelector('.strip').innerHTML = cells(); document.querySelector('.tally').innerHTML = tally();
    });
  }
}

/* ---------- decide ---------- */
function decide() {
  const ds = [...state.decisions].sort((a, b) => b.created - a.created), due = dueItems();
  const hero = `<section class="hero"><div class="pitch"><h1 tabindex="-1">Drag the odds.</h1><p class="lede">Width is chance. Height is what it’s worth.</p><p class="demoline" id="demoline" aria-live="polite">${demoLine()}</p><p><button class="btn" data-act="new" data-touch>Start with my own choice</button></p></div>
    <div class="try" id="demo">${demo.options.map(o => `<h2 class="optname">${esc(o.name)}</h2>${sky(demo, o, { edit: true })}`).join('')}</div></section>`;
  const row = d => {
    const s = d.status === 'draft' ? ['Draft', `Step ${d.step} of 4`] : d.status === 'decided' ? [`Chose ${optName(d.commit.snapshot, d.commit.optionId)}`, `Review ${date(d.commit.reviewOn)}`] : ['Reviewed', QUAD[verdictOf(d).key].name];
    const sure = ui.confirm === d.id;
    return `<li class="row"><button class="rowmain" data-act="open" data-arg="${esc(d.id)}"><span class="rt">${esc(d.title || 'Untitled decision')}${d.example ? ' <em>example</em>' : ''}</span><span class="rs">${esc(s[0])}</span><span class="rs">${esc(s[1])}</span></button>
      <button class="link danger" data-act="${sure ? 'delete' : 'confirm'}" data-arg="${esc(d.id)}">${sure ? 'Delete for good' : 'Delete'}</button></li>`;
  };
  const list = ds.length ? `<section><h2>Your decisions</h2><ul class="rows">${ds.map(row).join('')}</ul></section>` : '';
  const dueBox = due.length ? `<section class="due"><h2>Ready to be settled</h2><ul>${due.map(x => `<li>${esc(x.text)} <button class="btn small" data-act="${x.act}" data-arg="${esc(x.id)}">${x.cta}</button></li>`).join('')}</ul></section>` : '';
  const ex = `<section><h2>Or open one of these</h2><div class="examples">${EXAMPLES.map(e => `<button class="ex" data-act="example" data-arg="${e.key}" data-touch>${thumb(e.d)}<b>${esc(e.title)}</b></button>`).join('')}</div></section>`;
  const more = `<p class="side"><button class="link" data-act="go" data-arg="record">How good are my odds?</button> <button class="link" data-act="go" data-arg="warmup">Ten quick questions</button></p>`;
  const start = `<section class="bar"><h1 tabindex="-1" class="h2ish">Decisions</h1><button class="btn" data-act="new">Start a decision</button></section>`;
  return ds.length ? start + dueBox + list + ex + more + keep() : hero + ex + more + keep();
}
const keep = () => `<section class="keep"><p>Your decisions live only in this browser. <button class="link" data-act="export">Save a backup file</button> or <label class="link">open one<input type="file" accept=".json,application/json" data-in="import" class="sr"></label>.</p></section>`;

// A small, still picture of a choice: one skyline per option.
function thumb(d) {
  const c = { ...d, id: 'thumb' }, scale = scaleOf(c, true);
  return `<span class="thumb" aria-hidden="true">${d.options.slice(0, 2).map(o => { let x = 0; const z = (100 * scale.hi) / (scale.hi - scale.lo); return `<i>${o.outcomes.map(q => { const y = (100 * (scale.hi - q.v)) / (scale.hi - scale.lo), k = `<u class="${q.v < 0 ? 'neg' : 'pos'}" style="left:${x}%;width:${q.p}%;top:${Math.min(y, z)}%;height:${Math.max(3, Math.abs(y - z))}%"></u>`; x += q.p; return k; }).join('')}</i>`; }).join('')}</span>`;
}

function dueItems() {
  const now = iso(Date.now()), out = [];
  for (const d of state.decisions) if (d.status === 'decided' && iso(d.commit.reviewOn) <= now) out.push({ id: d.id, act: 'open', cta: 'Review it', text: d.title || 'Untitled decision' });
  for (const f of state.forecasts) if (f.result === null && f.due && f.due <= now) out.push({ id: f.id, act: 'toRecord', cta: 'Settle it', text: f.text });
  return out;
}

/* ---------- decision, steps 1 to 4 ---------- */
const STEPS = ['The choice', 'The odds', 'Cross-check', 'The audit'];
function ready(d, step) {
  if (step >= 2 && (d.options.filter(o => o.name.trim()).length < 2)) return 'Name at least two options first.';
  if (step >= 3) {
    const bad = d.options.find(o => !(placed(o) > 0));
    if (bad) return `Place some odds for ${bad.name.trim() || 'every option'} first.`;
    const noVal = d.options.find(o => o.outcomes.some(x => Number(x.p) > 0 && x.v === ''));
    if (noVal) return `Give every outcome of ${noVal.name.trim()} a value first, even if it’s 0.`;
  }
  return null;
}
function decision() {
  const d = cur();
  if (!d) return decide();
  if (d.status !== 'draft') return record(d);
  const nav = `<ol class="steps">${STEPS.map((s, i) => `<li><button data-act="step" data-arg="${i + 1}" ${ui.step === i + 1 ? 'aria-current="step"' : ''} ${ready(d, i + 1) ? 'data-locked' : ''}><i>${i + 1}</i>${s}</button></li>`).join('')}</ol>`;
  const body = [null, stepChoice, stepOdds, stepCheck, stepAudit][ui.step](d);
  const n = ui.step;
  const foot = n < 4 ? `<div class="next">${n > 1 ? `<button class="btn ghost" data-act="step" data-arg="${n - 1}">Back</button>` : ''}<button class="btn" data-act="step" data-arg="${n + 1}">${['', 'Set the odds', 'Cross-check it', 'See the audit'][n]}</button></div>` : '';
  return nav + body + foot;
}
const field = (label, inner, hint = '') => `<div class="field"><label>${label}${hint ? `<small>${hint}</small>` : ''}${inner}</label></div>`;
const seg = (path, value, opts, label) => `<div class="seg" role="radiogroup" aria-label="${esc(label)}">${opts.map(([v, t]) => `<button role="radio" aria-checked="${value === v}" data-act="set" data-arg="${esc(path)}" data-v="${esc(v)}" data-f="${esc(path)}-${esc(v)}">${esc(t)}</button>`).join('')}</div>`;

function stepChoice(d) {
  return `<h1 tabindex="-1">What are you deciding?</h1>
  ${field('The decision', `<input type="text" data-in="title" data-f="title" value="${esc(d.title)}" placeholder="Take the job in another city?" maxlength="120">`)}
  <fieldset><legend>Your options</legend>
    <p class="hint">Between two and five. Mark the one that happens if you do nothing.</p>
    <ul class="opts">${d.options.map((o, i) => `<li>
      <input type="text" aria-label="Option ${i + 1}" data-in="oname" data-o="${esc(o.id)}" data-f="oname-${esc(o.id)}" value="${esc(o.name)}" placeholder="${['Take the job', 'Stay where I am', 'Ask to work remotely', 'Another option', 'Another option'][i]}" maxlength="50">
      <button class="chip" aria-pressed="${d.usual === o.id}" data-act="usual" data-arg="${esc(o.id)}" data-f="usual-${esc(o.id)}">Doing nothing</button>
      ${d.options.length > 2 ? `<button class="link danger" data-act="dropOption" data-arg="${esc(o.id)}">Remove</button>` : ''}</li>`).join('')}</ul>
    ${d.options.length < 5 ? '<button class="link" data-act="addOption">Add an option</button>' : ''}
  </fieldset>
  <fieldset><legend>Before any numbers, which way are you leaning?</legend>
    <p class="hint">Answer fast. The audit compares this with what you work out later.</p>
    <div id="leanbox">${leanBox(d)}</div>
  </fieldset>
  <fieldset><legend>How will you measure an outcome?</legend>
    ${seg('unit', d.unit, [['points', 'How good or bad it is'], ['money', 'Money gained or lost']], 'Unit')}
    ${d.unit === 'money' ? `<p class="hint">Which currency?</p>${seg('currency', d.currency, SYMBOLS.map(s => [s, s]), 'Currency')}` : '<p class="hint">You’ll score each one from −100 (terrible) to +100 (wonderful). 0 is life as it is today.</p>'}
  </fieldset>
  <fieldset><legend>If it goes wrong, can you undo it?</legend>
    ${seg('reversible', d.reversible, [['easy', 'Easily'], ['costly', 'At a cost'], ['no', 'No']], 'Reversible')}
  </fieldset>`;
}
function leanBox(d) {
  const named = d.options.filter(o => o.name.trim());
  if (named.length < 2) return '<p class="quiet">Name two options and they’ll show up here.</p>';
  return `${seg('lean', d.lean ?? 'none', [...named.map(o => [o.id, o.name]), ['none', 'No idea yet']], 'Leaning')}
    ${d.lean ? `<label class="range">How sure are you that it’s the right one? <output id="sureout">${d.sure}%</output><input type="range" min="50" max="100" step="5" value="${d.sure}" data-in="sure" data-f="sure"></label>` : ''}`;
}

function stepOdds(d) {
  return `<h1 tabindex="-1">What could happen?</h1>
  <p class="lede">Drag the blocks, or type.</p>
  ${d.options.map(o => `<section class="opt" id="opt-${esc(o.id)}">${optPanel(d, o)}</section>`).join('')}`;
}
function optPanel(d, o) {
  return `<h2>${esc(o.name || 'Unnamed option')}</h2>
  <div class="skywrap">${sky(d, o, { edit: true })}</div>
  <div class="out"><div class="outhead" aria-hidden="true"><span>What happens</span><span>Chance</span><span>${d.unit === 'money' ? 'Gain or loss' : 'Score, −100 to 100'}</span><span></span></div>
  ${o.outcomes.map((x, i) => `<div class="outrow">
    <input type="text" aria-label="Outcome ${i + 1}" data-in="xlabel" data-o="${esc(o.id)}" data-x="${esc(x.id)}" data-f="xl-${esc(x.id)}" value="${esc(x.label)}" placeholder="${['It goes well', 'It goes badly', 'Somewhere in between'][i] || 'Another outcome'}" maxlength="60">
    <span class="unit"><input type="number" inputmode="decimal" min="0" max="100" aria-label="Chance, percent" data-in="xp" data-o="${esc(o.id)}" data-x="${esc(x.id)}" data-f="xp-${esc(x.id)}" value="${x.p === '' ? '' : Math.round(x.p * 10) / 10}">%</span>
    <span class="unit">${d.unit === 'money' ? esc(d.currency) : ''}<input type="number" inputmode="decimal" ${d.unit === 'money' ? '' : 'min="-100" max="100"'} aria-label="Value" data-in="xv" data-o="${esc(o.id)}" data-x="${esc(x.id)}" data-f="xv-${esc(x.id)}" value="${x.v === '' ? '' : Math.round(x.v * 10) / 10}"></span>
    ${o.outcomes.length > 1 ? `<button class="link danger" data-act="dropOutcome" data-arg="${esc(o.id)}/${esc(x.id)}" aria-label="Remove ${esc(x.label || `outcome ${i + 1}`)}">Remove</button>` : '<span></span>'}</div>`).join('')}</div>
  <div class="outfoot">${o.outcomes.length < 6 ? `<button class="link" data-act="addOutcome" data-arg="${esc(o.id)}">Add an outcome</button>` : ''}<span class="left" data-left="${esc(o.id)}">${leftText(o)}</span></div>
  <p class="hint srcq">Where do these odds come from?</p>${seg(`source:${o.id}`, o.source, Object.entries(SOURCES).map(([k, s]) => [k, s.label]), `Source of the odds for ${o.name}`)}`;
}
function leftText(o) {
  const t = Math.round(placed(o) * 10) / 10;
  if (Math.abs(t - 100) < 0.5) return 'Adds up to 100%';
  return `<b>${t < 100 ? `${Math.round((100 - t) * 10) / 10}% left to place` : `${Math.round((t - 100) * 10) / 10}% too much`}</b>${t > 0 ? ` <button class="link" data-act="balance" data-arg="${esc(o.id)}">Scale to 100%</button>` : ''}`;
}

function stepCheck(d) {
  const v = view(d), qs = questions(v), n = qs.filter(x => answered(d, x)).length;
  return `<h1 tabindex="-1">Now from the side</h1>
  <p class="lede">Quick answers. Skip any. You’ll see what they were for at the end.</p>
  <p class="progress" id="progress"><span style="width:${(100 * n) / qs.length}%"></span></p><p class="quiet" id="progtext">${n} of ${qs.length} answered</p>
  <ol class="qs">${qs.map(x => `<li class="${x.child ? 'child' : ''}">${question(d, x)}</li>`).join('')}</ol>`;
}
function question(d, x) {
  const a = d.answers[x.key];
  const head = `<h2>${esc(x.ask)}</h2>${x.hint ? `<p class="hint">${esc(x.hint)}</p>` : ''}`;
  if (x.type === 'pick') return head + seg(`a:${x.key}`, a, x.options, x.ask);
  if (x.type === 'facts') {
    const st = (key, label) => { const n = d.answers[key]; return `<div class="stepper"><span>${label}</span><button data-act="bump" data-arg="${esc(key)}" data-v="-1" data-f="${esc(key)}-dn" aria-label="Fewer facts ${lower(label)}">−</button><output>${n ?? '–'}</output><button data-act="bump" data-arg="${esc(key)}" data-v="1" data-f="${esc(key)}-up" aria-label="More facts ${lower(label)}">+</button></div>`; };
    return head + `<div class="steppers">${st(x.key, 'For it')}${st(x.against, 'Against it')}</div>`;
  }
  if (x.type === 'outside') {
    return head + `<div class="crowd"><div class="people" role="slider" tabindex="0" data-people="${esc(x.key)}" data-f="${esc(x.key)}" aria-label="Out of 100 people" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${a ?? 0}" aria-valuetext="${a == null ? 'Not answered' : `${a} out of 100`}">${people100(a)}</div>
      <div class="crowdside"><p class="big num" data-crowd>${a == null ? '–' : a}<small> in 100</small></p><p class="hint">Click or drag across the crowd.</p>
      ${a != null ? `<p class="hint">How do you know?</p>${seg(`a:${x.how}`, d.answers[x.how] || 'guess', [['counted', 'Real figures'], ['heard', 'People I know of'], ['guess', 'A guess']], 'How do you know')}` : ''}</div></div>
      <details ${ui.open.rates ? 'open' : ''} data-det="rates"><summary>I have no idea. Show me some real figures</summary><ul class="rates">${BASE_RATES.map((b, i) => `<li><b class="num">${b.n}</b><span>${esc(b.text)}<a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.src)}</a></span><button class="btn small ghost" data-act="rate" data-arg="${esc(x.key)}" data-how="${esc(x.how)}" data-v="${b.n}" aria-label="Use ${b.n} in 100">Use ${b.n}</button></li>`).join('')}</ul></details>`;
  }
  const steps = a && a.length ? a : [{ t: '', p: '' }, { t: '', p: '' }];
  return head + `<div class="chain">${steps.map((s, i) => `<div class="link-row"><input type="text" aria-label="Step ${i + 1}" value="${esc(s.t)}" placeholder="${['First thing that has to go right', 'Then this has to go right', 'And this'][i] || 'And this'}" data-in="stept" data-k="${esc(x.key)}" data-i="${i}" data-f="st-${i}" maxlength="80"><span class="unit"><input type="number" inputmode="decimal" min="0" max="100" aria-label="Chance of step ${i + 1}, percent" value="${esc(s.p)}" data-in="stepp" data-k="${esc(x.key)}" data-i="${i}" data-f="sp-${i}">%</span></div>`).join('')}</div>${steps.length < 5 ? `<button class="link" data-act="addStep" data-arg="${esc(x.key)}">Add another step</button>` : ''}`;
}
const people100 = a => Array.from({ length: 100 }, (_, i) => `<i class="${a != null && i < a ? 'on' : ''}"></i>`).join('');

/* ---------- the audit ---------- */
const HEAD = {
  clear: f => `${f} is clearly ahead.`,
  lean: f => `${f} is ahead, but not by a safe margin.`,
  close: f => `${f} is ahead, but it’s too close to call.`,
};
function stepAudit(d) {
  const e = view(d), a = audit(spoken(d), personalSlope(state)), v = verdict(e), know = worthKnowing(e), flips = flipPoints(e);
  const said = spoken(d), sv = verdict(said), next = nextStep(said, a, sv, worthKnowing(said));
  const oddsFlip = flips.find(f => f.kind === 'odds');
  const { lean } = people(e);
  const contra = a.open.filter(r => r.level === 3).length;
  const scale = scaleOf({ ...e, options: e.options.map(normalise) }, true);
  return `<div class="verdict"><h1 tabindex="-1">${esc(HEAD[v.strength](sv.first.name))}</h1>
    <p class="lede">${b(d, v.first.ev)} against ${b(d, v.second.ev)} on average.${lean && lean.id !== v.first.id ? ` Your gut said “${esc(lean.name)}”.` : ''} ${a.open.length ? `${plural(a.open.length, 'thing')} to check${contra ? `, ${plural(contra, 'contradiction')}` : ''}.` : 'Nothing undermines it.'}</p></div>
  <section class="compare">${v.ranked.map(s => {
    const o = normalise(e.options.find(x => x.id === s.id));
    const f = oddsFlip && oddsFlip.optionId === s.id ? oddsFlip : null;
    return `<div class="cmp"><h2 class="optname">${esc(s.name)}</h2>${sky(e, o, { scale, order: f?.outcomeId, flip: f && { at: f.at, text: `Answer flips ${f.at < f.now ? 'below' : 'above'} ${pct(f.at)}` } })}</div>`;
  }).join('')}</section>
  <section class="nextstep"><h2>${esc(next.title)}</h2><p>${fill(d, next.text)}</p></section>
  <section><h2>Where your answers disagree</h2>
    ${a.open.length ? `<div class="flags">${a.open.map((r, i) => flagCard(d, r, i)).join('')}</div>` : '<p class="lede">Nothing left open.</p>'}
    ${a.settled.length || d.undo.length ? `<h3>Dealt with</h3><ul class="settled">${settledList(d, a)}</ul>` : ''}
    <details class="more" data-det="clear" ${ui.open.clear ? 'open' : ''}><summary>${plural(a.clear.length, 'check')} came back clear</summary><ul class="clearlist">${a.clear.map(r => `<li>${MARKS[0]}<span><b>${esc(r.name)}</b> ${esc(r.headline)}</span></li>`).join('')}</ul></details>
    ${a.skipped.length ? `<details class="more" data-det="skip" ${ui.open.skip ? 'open' : ''}><summary>${plural(a.skipped.length, 'check')} not run</summary><p class="hint">These need an answer you skipped, or don’t apply to this choice.</p><ul class="clearlist">${a.skipped.map(r => `<li><span><b>${esc(r.name)}</b> ${esc(r.about)}</span></li>`).join('')}</ul></details>` : ''}
  </section>
  ${changes(d, e, v, flips, know)}
  ${commitForm(d, e, a, v)}`;
}
const b = (d, v) => `<b class="num">${val(d, v)}</b>`;
function picture(r) {
  if (r.pair) return `<div class="vs">${r.pair.map(([n, p], i) => `<p><span>${esc(n)}</span><b>${pct(p)}</b><i class="${i ? '' : 'you'}" style="width:${Math.max(1, p * 100)}%"></i></p>`).join('')}</div>`;
  if (r.versus) return `<div class="clash"><p><span>${esc(r.versus[0][0])}</span><b>${esc(r.versus[0][1])}</b></p>${MARKS[3]}<p><span>${esc(r.versus[1][0])}</span><b>${esc(r.versus[1][1])}</b></p></div>`;
  return '';
}
function flagCard(d, r, i) {
  const open = ui.open[r.id] ?? i < 1;
  return `<details class="flag l${r.level}" data-det="${r.id}" ${open ? 'open' : ''}><summary>${MARKS[r.level]}<span class="ft"><b>${esc(r.headline)}</b><small>${LEVELS[r.level]}: ${esc(lower(r.name))}</small></span></summary>
    <div class="fbody">${picture(r)}<p class="ask">${esc(r.ask)}</p>
    ${r.fixes.length ? `<div class="fixes">${r.fixes.map(f => `<div><button class="btn small" data-act="fix" data-arg="${r.id}/${f.id}">${esc(f.label)}</button><span>${esc(f.effect)}</span></div>`).join('')}</div>` : ''}
    <div class="aside">${r.go ? `<button class="btn small ghost" data-act="step" data-arg="${r.go === 'odds' ? 2 : 1}">${r.go === 'odds' ? 'Go back to the odds' : 'Go back to the options'}</button>` : ''}
      <form data-form="aside" data-arg="${r.id}/${r.level}"><input type="text" aria-label="Why this doesn’t change your mind" placeholder="It doesn’t change my mind, because…" data-f="as-${r.id}" maxlength="200" required><button class="btn small ghost">Set aside</button></form></div>
    <details class="whyflag" data-det="why-${r.id}" ${ui.open[`why-${r.id}`] ? 'open' : ''}><summary>Why?</summary><ul class="ev">${r.evidence.map(x => `<li>${fill(d, x)}</li>`).join('')}</ul><p>${esc(r.why)}</p></details></div></details>`;
}
function settledList(d, a) {
  const names = Object.fromEntries(CHECK_INFO.map(c => [c.id, c.name]));
  const lastUndo = d.undo.at(-1)?.id;
  return Object.entries(d.resolved).filter(([id, s]) => names[id] && (s.how === 'fixed' || a.settled.some(r => r.id === id))).map(([id, s]) => `<li><b>${esc(names[id])}</b> ${s.how === 'fixed' ? `You accepted the correction: ${esc(lower(s.label))}.` : `Set aside: “${esc(s.reason)}”`} ${s.how === 'fixed' ? (lastUndo === id ? `<button class="link" data-act="undo">Undo</button>` : '') : `<button class="link" data-act="reopen" data-arg="${id}">Reopen</button>`}</li>`).join('');
}

function changes(d, e, v, flips, know) {
  const odds = flips.filter(f => f.kind === 'odds').slice(0, 3), vals = flips.filter(f => f.kind === 'value').slice(0, 3);
  const bar = f => {
    const at = f.at * 100, now = f.now * 100, gap = Math.round(Math.abs(at - now));
    const other = f.below === f.from ? f.to : f.from; // who wins above the line
    return `<li><p><b>“${esc(f.label)}”</b> <span class="quiet">${esc(f.option)}</span></p>
      <div class="track" role="img" aria-label="Below ${pct(f.at)} ${esc(f.below)} wins, above it ${esc(other)} wins. You said ${pct(f.now)}.">
        <span class="${f.below === f.from ? 'mine' : 'theirs'}" style="width:${at}%"><em>${at > 18 ? esc(f.below) : ''}</em></span><span class="${f.below === f.from ? 'theirs' : 'mine'}" style="width:${100 - at}%"><em>${at < 82 ? esc(other) : ''}</em></span><i style="left:${now}%"></i></div>
      <p class="hint">${gap < 1 ? 'A hair away' : `${plural(gap, 'point')} away`}</p></li>`;
  };
  const k = know[0], rules = otherRules(e), agree = rules.filter(r => r.picks.some(p => p.id === v.first.id)).length;
  const shares = Object.entries(v.shares).sort((x, y) => y[1] - x[1]);
  return `<section class="change"><h2>What would change the answer</h2>
    ${odds.length || vals.length ? '' : `<p class="lede">No single number can do it. “${esc(v.first.name)}” wins even if any one of your estimates is completely wrong.</p>`}
    ${odds.length ? `<p class="hint">The pointer is what you said. Cross the line and another option wins.</p><ul class="bars">${odds.map(bar).join('')}</ul>` : ''}
    ${vals.length ? `<h3>Or if you’ve misjudged what something is worth</h3><ul class="plainlist">${vals.slice(0, 2).map(f => `<li>“${esc(f.label)}” (${esc(f.option)}) at ${b(d, sig(f.at))} instead of ${b(d, f.now)} puts “${esc(f.to)}” ahead.</li>`).join('')}</ul>` : ''}
    <h3>If every number is a bit wrong at once</h3>
    <p>Shaken 4,000 times, “${esc(v.first.name)}” still wins <b class="num">${pct(v.share)}</b>.</p>
    <div class="shares" role="img" aria-label="${esc(shares.map(([id, s]) => `${optName(e, id)} best in ${pct(s)}`).join(', '))}">${shares.filter(([, s]) => s > 0.004).map(([id, s], i) => `<span class="s${i}" style="flex:${s}">${s > 0.12 ? `<em>${esc(optName(e, id))}</em>` : ''}</span>`).join('')}</div>
    <div class="two"><div><h3>What’s most worth finding out</h3>${k && k.worth > 1e-6 ? `<p>How “${esc(k.option)}” would turn out. If you could know that before choosing, it would be worth up to <b class="num">${val(d, k.worth, false)}</b>${d.unit === 'money' ? '. Never pay more than that to find out.' : ' on your scale.'}</p>` : '<p>Nothing. Whatever you learned about a single option, you would still choose the same one.</p>'}</div>
    <div><h3>Other ways to choose</h3><ul class="rules">${rules.map(r => `<li><b>${r.name}</b> <span>${r.picks.map(p => esc(p.name)).join(', ')}</span><small>${r.say}</small></li>`).join('')}</ul><p class="hint">${agree === 4 ? 'All four agree, which is a good sign.' : `${agree} of 4 pick “${esc(v.first.name)}”. Where they differ, the choice is about how much risk you want, not about the facts.`}</p></div></div></section>`;
}

const HORIZONS = [[30, '1 month'], [91, '3 months'], [182, '6 months'], [365, '1 year']];
function commitForm(d, e, a, v) {
  const c = ui.commit?.id === d.id ? ui.commit : (ui.commit = { id: d.id, pick: null, note: '', on: iso(Date.now() + 182 * DAY) });
  const pick = c.pick, off = pick && pick !== v.first.id, serious = a.open.filter(r => r.level >= 2).length;
  return `<section class="commit"><h2>Make the call</h2>
    <p>Record it before you know. Later you can tell good from lucky.</p>
    <p class="hint">What are you going to do?</p>${seg('pick', pick, e.options.map(o => [o.id, o.name]), 'Your choice')}
    ${pick ? `${field(off ? `Your numbers favour “${esc(v.first.name)}”. What do they miss?` : 'Your main reason, in one line', `<input type="text" data-in="cnote" data-f="cnote" value="${esc(c.note)}" maxlength="200">`)}
    <fieldset><legend>It’s a year from now and this went badly. What happened?</legend><p class="hint">Write up to three causes and how likely each one is. They go into your track record as forecasts.</p>
      ${[0, 1, 2].map(i => `<div class="link-row"><input type="text" aria-label="Cause ${i + 1}" data-in="pmt" data-i="${i}" data-f="pmt-${i}" value="${esc(d.premortem[i]?.t ?? '')}" placeholder="${['We ran out of money', 'I missed my friends more than I expected', 'My manager left'][i]}" maxlength="100"><span class="unit"><input type="number" inputmode="decimal" min="0" max="100" aria-label="Chance of cause ${i + 1}, percent" data-in="pmp" data-i="${i}" data-f="pmp-${i}" value="${esc(d.premortem[i]?.p ?? '')}">%</span></div>`).join('')}</fieldset>
    <fieldset><legend>When will you know how it went?</legend><div class="seg">${HORIZONS.map(([n, t]) => `<button data-act="horizon" data-arg="${n}" aria-pressed="${c.on === iso(Date.now() + n * DAY)}">${t}</button>`).join('')}</div>
      <label class="dateline">On <input type="date" data-in="con" data-f="con" value="${c.on}" min="${iso(Date.now() + DAY)}"></label></fieldset>
    <p class="standing">${soundText(serious, off, c.note)}</p>
    <button class="btn" data-act="commit">Record my decision</button>` : ''}
    <p><button class="link" data-act="memo">Copy the audit as text</button></p></section>`;
}
const isSound = (serious, off, note) => serious === 0 && (!off || !!note.trim());
function soundText(serious, off, note) {
  if (isSound(serious, off, note)) return 'This will be recorded as a well-made decision, however it turns out.';
  if (serious) return `This will be recorded as a shaky decision, because ${plural(serious, 'serious flag')} ${serious === 1 ? 'is' : 'are'} still open. Fix or set aside each one to change that.`;
  return 'This will be recorded as a shaky decision unless you say what your numbers miss.';
}

/* ---------- after deciding ---------- */
const QUAD = {
  soundWon: { name: 'Well made, went well', text: 'You earned this one. Do it the same way again.' },
  soundLost: { name: 'Well made, unlucky', text: 'The process was fine and the dice went against you. Don’t change how you decide because of this.' },
  shakyWon: { name: 'Shaky, got lucky', text: 'This is the dangerous one, because it teaches you the wrong lesson. Look at what you left open.' },
  shakyLost: { name: 'Shaky, went badly', text: 'The warnings were there. Which one would have caught it?' },
};
function record(d) {
  const c = d.commit, o = c.snapshot.options.find(x => x.id === c.optionId), snap = { ...d, options: c.snapshot.options };
  const fs = state.forecasts.filter(f => f.decisionId === d.id);
  const due = iso(c.reviewOn) <= iso(Date.now());
  const head = `<p class="crumb">${esc(d.title || 'Untitled decision')}${d.example ? ' <em>example</em>' : ''}</p>`;
  if (d.status === 'decided' && ui.review?.id === d.id) return head + reviewForm(d, snap, o);
  const names = Object.fromEntries(CHECK_INFO.map(x => [x.id, x.name]));
  const res = d.status === 'reviewed' ? reviewResult(d, snap, o) : `<h1 tabindex="-1">You chose “${esc(o.name)}”</h1>
    <p class="lede">Decided ${date(c.at)}. ${due ? 'It’s time to look back.' : `Come back on ${date(c.reviewOn)}.`}</p>
    <p class="btns"><button class="btn ${due ? '' : 'ghost'}" data-act="startReview">${due ? 'Review it' : 'Review it early'}</button>${due ? '' : '<button class="btn ghost" data-act="ics">Add the date to my calendar</button>'}</p>`;
  return `${head}${res}
    <section><h2>What you expected</h2>${sky(snap, normalise(o), { fit: true })}
      <p>${c.note ? `Your reason: “${esc(c.note)}”` : 'You didn’t write down a reason.'}</p>
      <p>Recorded as a ${c.sound ? 'well-made' : 'shaky'} decision${c.open.length ? `, with these left open: ${esc(c.open.map(id => lower(names[id] || id)).join(', '))}` : ''}.</p></section>
    ${fs.length ? `<section><h2>What you thought might go wrong</h2><ul class="fc">${fs.map(forecastRow).join('')}</ul></section>` : ''}`;
}
function reviewForm(d, snap, o) {
  const r = ui.review, outs = normalise(o).outcomes, single = outs.length < 2;
  if (r.stage === 1) {
    return `<h1 tabindex="-1">What happened?</h1><p class="lede">You chose “${esc(o.name)}” on ${date(d.commit.at)}.</p>
      ${seg('rout', r.outcomeId, [...outs.map(x => [x.id, x.label]), ['other', 'Something I never listed']], 'What happened')}
      ${r.outcomeId ? `${field(snap.unit === 'money' ? `What did it come to, in ${esc(snap.currency)}?` : 'How good or bad has it been?', `<input type="number" inputmode="decimal" data-in="rval" data-f="rval" value="${esc(r.value)}" ${snap.unit === 'money' ? '' : 'min="-100" max="100"'}>`, snap.unit === 'money' ? 'Compared with where you were when you decided. Use a minus sign for a loss.' : 'From −100 to 100, where 0 is life as it was when you decided.')}
      ${single || r.outcomeId === 'other' ? '' : field(`Without looking: what chance did you give “${esc(outs.find(x => x.id === r.outcomeId).label)}”?`, `<span class="unit"><input type="number" inputmode="decimal" min="0" max="100" data-in="rmem" data-f="rmem" value="${esc(r.recalled)}">%</span>`)}
      ${field('What would you tell yourself back then?', `<input type="text" data-in="rnote" data-f="rnote" value="${esc(r.note)}" maxlength="240">`)}
      <button class="btn" data-act="finishReview">Compare it with what I expected</button>` : ''}`;
  }
  return '';
}
function reviewResult(d, snap, o) {
  const v = verdictOf(d), r = d.review, outs = normalise(o).outcomes, hit = outs.find(x => x.id === r.outcomeId);
  const drift = hit && r.recalled != null ? r.recalled - Math.round(hit.p * 100) : null;
  return `<h1 tabindex="-1">${QUAD[v.key].name}</h1><p class="lede">${QUAD[v.key].text}</p>
    ${quadGrid({ [v.key]: 1 }, v.key)}
    <ul class="ev"><li>You expected ${b(snap, d.commit.expected)} on average and got ${b(snap, r.value)}.</li>
    <li>${hit ? `“${esc(hit.label)}” happened. You had given it ${pct(hit.p)}.` : 'What happened wasn’t on your list. Next time, ask what else could happen before you set the odds.'}</li>
    ${drift == null ? '' : `<li>You remembered giving it ${Math.round(r.recalled)}%. ${Math.abs(drift) < 8 ? 'Your memory is honest.' : drift > 0 ? 'That’s hindsight at work: once something has happened, it feels as if you saw it coming.' : 'You remember being more doubtful than you were.'}</li>`}
    ${r.note ? `<li>Note to yourself: “${esc(r.note)}”</li>` : ''}</ul>`;
}
function quadGrid(n, on) {
  const cell = k => `<div class="q ${on === k ? 'on' : ''}"><b class="num">${on ? '' : n[k] || 0}</b><span>${QUAD[k].name}</span></div>`;
  return `<div class="quad">${['soundWon', 'soundLost', 'shakyWon', 'shakyLost'].map(cell).join('')}</div>`;
}

/* ---------- track record ---------- */
function preview() {
  // Invented results for someone whose odds are too extreme, so the page can be seen full.
  const s = empty(); let k = 1;
  const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647; };
  const counts = { soundWon: 5, soundLost: 3, shakyWon: 2, shakyLost: 4 }, flagged = { outside: 8, evidence: 6, sure: 5, sunk: 2 };
  for (let i = 0; i < 70; i++) { const p = Math.round((0.05 + r() * 0.9) * 20) * 5; const t = adjust(p / 100, 0.5); s.forecasts.push({ id: `x${i}`, text: 'Example', p, due: '', result: r() < t }); }
  return { s, counts, flagged };
}
function trackRecord() {
  const pv = ui.preview ? preview() : null, s = pv ? pv.s : state;
  const rs = records(s, 'forecasts'), done = state.decisions.filter(d => d.review && !d.example);
  const counts = pv ? pv.counts : done.reduce((m, d) => { const k = verdictOf(d).key; m[k] = (m[k] || 0) + 1; return m; }, {});
  const flagged = pv ? pv.flagged : state.decisions.filter(d => d.commit && !d.example).flatMap(d => d.commit.flagged).reduce((m, id) => { m[id] = (m[id] || 0) + 1; return m; }, {});
  const usual = Object.entries(flagged).sort((x, y) => y[1] - x[1]).slice(0, 4), names = Object.fromEntries(CHECK_INFO.map(c => [c.id, c.name]));
  const open = state.forecasts.filter(f => f.result === null).sort((x, y) => (x.due || '9').localeCompare(y.due || '9')), closed = state.forecasts.filter(f => f.result !== null).reverse();
  const a = rs.length >= MIN_FORECASTS ? slope(rs) : null;
  return `${pv ? '<p class="banner">These results are invented. <button class="link" data-act="preview">Show mine</button></p>' : ''}
  <h1 tabindex="-1">How good are your odds?</h1>
  ${rs.length ? `<p class="lede">${a == null ? `${plural(rs.length, 'odd')} settled so far. After ${MIN_FORECASTS} the audit starts using your record to correct you.` : slopeText(a)}</p>
    <div class="calwrap">${chart(rs)}<div><p>Each dot groups the times you gave similar odds. On the diagonal, things happened exactly as often as you said. The thin line shows how far luck alone could have moved the dot.</p>
    <p>Your average miss, squared, is <b class="num">${brier(rs).toFixed(2)}</b>. Zero is perfect. Saying 50% to everything scores 0.25.</p>${table(rs)}</div></div>`
    : `<p class="lede">Nothing has been settled yet. Record a decision, or add a small forecast below. Short ones about next week teach you fastest.</p>${pv ? '' : '<p><button class="link" data-act="preview">See what this page looks like with results</button></p>'}`}
  ${pv ? '' : `<section><h2>Forecasts</h2><form class="fadd" data-form="forecast">
    <label class="grow">I think that…<input type="text" name="text" required maxlength="140" placeholder="the client signs this month" data-f="ft"></label><label>Chance<span class="unit"><input type="number" name="p" min="0" max="100" required data-f="fp">%</span></label><label>I’ll know by<input type="date" name="due" required value="${iso(Date.now() + 7 * DAY)}" data-f="fd"></label><button class="btn">Add</button></form>
    ${open.length ? `<ul class="fc">${open.map(forecastRow).join('')}</ul>` : '<p class="quiet">No open forecasts.</p>'}
    ${closed.length ? `<details class="more" data-det="closed" ${ui.open.closed ? 'open' : ''}><summary>${plural(closed.length, 'settled forecast')}</summary><ul class="fc">${closed.map(forecastRow).join('')}</ul></details>` : ''}</section>`}
  <section><h2>Skill or luck?</h2><p>How well a decision was made is fixed on the day you make it. How it turned out comes later.</p>${quadGrid(counts)}</section>
  <section><h2>What trips you up most</h2>${usual.length ? `<ul class="usual">${usual.map(([id, n]) => `<li><span>${esc(names[id] || id)}</span><i style="width:${(100 * n) / usual[0][1]}%"></i><b class="num">${n}</b></li>`).join('')}</ul>` : '<p class="quiet">This fills in as you record decisions.</p>'}</section>${pv ? '' : keep()}`;
}
function slopeText(a) {
  if (a < 0.8) return `Your odds are too extreme. When you say 90%, your record suggests ${pct(adjust(0.9, a))}. When you say 10%, it suggests ${pct(adjust(0.1, a))}.`;
  if (a > 1.25) return `Your odds are too timid. When you say 70%, your record suggests ${pct(adjust(0.7, a))}.`;
  return 'Your odds hold up. Things happen about as often as you say they will.';
}
function forecastRow(f) {
  const settled = f.result !== null;
  return `<li><b class="num">${Math.round(f.p)}%</b><span>${esc(f.text)}<small>${settled ? (f.result ? 'It happened' : 'It didn’t happen') : f.due ? `Due ${date(`${f.due}T12:00`)}` : ''}</small></span>
  ${settled ? `<button class="link" data-act="settle" data-arg="${esc(f.id)}" data-v="undo">Reopen</button>` : `<span class="btns"><button class="btn small ghost" data-act="settle" data-arg="${esc(f.id)}" data-v="yes">Happened</button><button class="btn small ghost" data-act="settle" data-arg="${esc(f.id)}" data-v="no">Didn’t</button></span>`}</li>`;
}
function chart(rs, from = 0) {
  const S = 340, P = 38, x = p => P + ((p - from) / (1 - from)) * S, y = p => 12 + (1 - p) * S, bs = bins(rs), most = Math.max(...bs.map(q => q.n));
  const ticks = from ? [0.5, 0.6, 0.7, 0.8, 0.9, 1] : [0, 0.25, 0.5, 0.75, 1];
  return `<figure class="cal"><svg viewBox="0 0 ${S + P + 14} ${S + 52}" role="img" aria-label="What you said against what happened. The same numbers are in the table.">
    ${[0, 0.25, 0.5, 0.75, 1].map(t => `<line class="g" x1="${P}" x2="${P + S}" y1="${y(t)}" y2="${y(t)}"/><text x="${P - 8}" y="${y(t) + 4}" text-anchor="end">${t * 100}</text>`).join('')}
    ${ticks.map(t => `<text x="${x(t)}" y="${S + 30}" text-anchor="middle">${t * 100}</text>`).join('')}
    <line class="diag" x1="${x(from)}" y1="${y(from)}" x2="${x(1)}" y2="${y(1)}"/>
    ${bs.map(q => `<line class="ci" x1="${x(q.said)}" x2="${x(q.said)}" y1="${y(q.range[0])}" y2="${y(q.range[1])}"/>`).join('')}
    ${bs.map(q => `<circle cx="${x(q.said)}" cy="${y(q.happened)}" r="${5 + 7 * Math.sqrt(q.n / most)}"><title>You said about ${pct(q.said)}. It happened ${pct(q.happened)} of the time (${q.n}).</title></circle>`).join('')}
    <text class="ax" x="${P + S / 2}" y="${S + 48}" text-anchor="middle">You said (%)</text></svg><figcaption>Up the side: how often it happened (%)</figcaption></figure>`;
}
const table = rs => `<details class="more" data-det="table" ${ui.open.table ? 'open' : ''}><summary>Show the numbers</summary><table><thead><tr><th>You said</th><th>Happened</th><th>Times</th></tr></thead><tbody>${bins(rs).map(q => `<tr><td>${pct(q.said)}</td><td>${pct(q.happened)}</td><td>${q.n}</td></tr>`).join('')}</tbody></table></details>`;

/* ---------- warm-up ---------- */
const ROUND = 10;
function startQuiz() {
  const seen = new Set(state.quiz.map(q => q.q));
  let pool = QUIZ.map((_, i) => i).filter(i => !seen.has(i));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  ui.quiz = { qs: pool.slice(0, ROUND).map(i => ({ i, swap: Math.random() < 0.5 })), at: 0, pick: null, shown: null, right: 0, conf: 0 };
}
function warmup() {
  const z = ui.quiz, rs = records(state, 'warmup'), left = QUIZ.length - new Set(state.quiz.map(q => q.q)).size;
  if (z && z.at < z.qs.length) {
    const { i, swap } = z.qs[z.at], [ask, right, wrong, note] = QUIZ[i], pair = swap ? [wrong, right] : [right, wrong];
    const last = z.shown;
    return `<p class="crumb">Question ${z.at + 1} of ${z.qs.length}</p><h1 tabindex="-1">${esc(ask)}</h1>
      <div class="pair">${pair.map(t => `<button data-act="qpick" data-arg="${esc(t)}" aria-pressed="${z.pick === t}" class="${last ? (t === right ? 'right' : t === z.pick ? 'wrong' : '') : ''}" ${last ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div>
      ${last ? `<p class="lede">${last.ok ? 'Right.' : 'Wrong.'} ${esc(note)}</p><button class="btn" data-act="qnext" data-f="qnext">${z.at + 1 < z.qs.length ? 'Next question' : 'See how I did'}</button>`
        : z.pick ? `<p class="hint">How sure are you?</p><div class="seg conf">${[50, 60, 70, 80, 90, 100].map(c => `<button data-act="qconf" data-arg="${c}" data-f="qc-${c}">${c === 50 ? '50%, a guess' : c === 100 ? '100%, certain' : `${c}%`}</button>`).join('')}</div>` : ''}`;
  }
  const done = z && z.at >= z.qs.length && z.qs.length;
  const a = rs.length >= MIN_WARMUP ? slope(rs) : null;
  return `<h1 tabindex="-1">${done ? `You got ${z.right} of ${z.qs.length}` : 'Find out what your “80% sure” is worth'}</h1>
  <p class="lede">${done ? `You expected to get about ${(z.conf / 100).toFixed(1)}. ${Math.abs(z.conf / 100 - z.right) < 1 ? 'That’s well judged.' : z.conf / 100 > z.right ? 'You were surer than you should have been.' : 'You know more than you give yourself credit for.'}` : 'Ten quick questions with two answers each. What you know isn’t the point. The point is whether you’re right 80% of the time when you say 80%.'}</p>
  ${left ? `<p><button class="btn" data-act="qstart">${rs.length ? 'Another round' : 'Start the first round'}</button></p>` : '<p>You’ve answered every question there is. From here, real forecasts will teach you more.</p>'}
  ${rs.length ? `<section><h2>All rounds so far</h2><p>${a == null ? `${plural(rs.length, 'answer')}. After ${MIN_WARMUP} the audit can use this as a rough guide.` : a < 0.8 ? 'You tend to be surer than you should be. The audit now uses this as a hint.' : a > 1.25 ? 'You tend to undersell yourself. The audit now uses this as a hint.' : 'You judge yourself well on this kind of question.'}</p><div class="calwrap">${chart(rs, 0.5)}<div>${table(rs)}</div></div></section>` : ''}`;
}

/* ---------- how it works ---------- */
function how() {
  return `<h1 tabindex="-1">How it works</h1>
  <p class="lede">Arithmetic and fixed rules. No artificial intelligence anywhere.</p>
  <div class="twins" aria-hidden="true"><p><span>You say the plan has</span><b>45%</b></p>${MARKS[3]}<p><span>Your own steps say</span><b>19%</b></p></div>
  <section class="prose"><details class="fold"><summary>It never asks if you’re biased</summary><p>Nobody can answer that. It asks for the same judgement twice, from different sides, and compares. You say 45% for the plan, then list the steps, and the steps multiply to 19%. Both came from you, and they can’t both be right.</p></details>
  <details class="fold"><summary>The marks</summary><ul class="clearlist">${[['Contradiction', 3, 'Two of your answers can’t both be true.'], ['Strong sign', 2, 'Your answers fit a known pattern well, or the correction would change the result.'], ['Worth a look', 1, 'It fits the pattern, but there are innocent explanations.'], ['Clear', 0, 'The check ran and found nothing.']].map(([n, m, t]) => `<li>${MARKS[m]}<span><b>${n}</b> ${t}</span></li>`).join('')}</ul></details>
  <details class="fold"><summary>The ${CHECK_INFO.length} checks</summary><dl class="checks">${CHECK_INFO.map(c => `<div><dt>${esc(c.name)}</dt><dd>${esc(c.about)}</dd></div>`).join('')}</dl></details>
  <details class="fold"><summary>The arithmetic</summary><p>An option’s average is each outcome’s chance times its value, added up. In the drawing that is the blue area minus the red area.</p>
  <p>A tipping point is found by moving one number, and sharing the difference among the other outcomes in proportion, until two options tie.</p>
  <p>To shake the numbers, every chance and value is redrawn 4,000 times. Odds you counted are treated as if ${SOURCES.counted.weight} past cases stood behind them, second-hand odds ${SOURCES.informed.weight}, and a feeling ${SOURCES.feel.weight}. Those three figures, and the cut-offs between marks, are judgement calls and don’t come from a study.</p>
  <p>Your track record is boiled down to one number that stretches or shrinks your odds to fit what happened. It starts at “trust them as they are” and needs ${MIN_FORECASTS} settled odds before it says anything.</p></details>
  <details class="fold"><summary>The research behind it</summary><dl class="checks">${RESEARCH.map(r => `<div><dt>${esc(r.for)}</dt><dd>${esc(r.text)} <a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.src)}</a></dd></div>`).join('')}</dl></details>
  <details class="fold"><summary>What it can’t do</summary><p>A flag means your answers fit a pattern. It doesn’t prove you’re biased, and people are often right for reasons they can’t put into a form. The audit is only as good as the options and outcomes you thought to list. Averages are a poor guide to a bet you can only make once and couldn’t recover from, so it warns you when that applies. For medical, legal or large financial choices, use it to prepare your questions for someone qualified.</p></details>
  <details class="fold"><summary>Your data</summary><p>Nothing you type is sent anywhere. It’s stored in this browser, and clearing its data deletes it, so save a backup from the Decide page.</p></details>
  </section>`;
}

/* ---------- drawing the page ---------- */
const $ = s => document.querySelector(s);
function render({ top = false } = {}) {
  const f = document.activeElement?.dataset?.f;
  document.documentElement.dataset.theme = dark() ? 'dark' : 'light';
  $('#top').innerHTML = topBar();
  $('#main').innerHTML = { home: lab, decide, decision, record: trackRecord, warmup, how }[ui.view]();
  $('#main').className = ui.view === 'home' ? 'lab' : ui.view === 'decide' && !state.decisions.length ? 'wide' : '';
  document.body.className = ui.view;
  if (ui.view === 'home') mountLab();
  window.Amogh?.refresh();
  if (top) { scrollTo(0, 0); $('#main h1')?.focus({ preventScroll: true }); }
  else if (f) document.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
}
let toastTimer;
function toast(t) {
  const el = $('#toast'); el.textContent = t; el.className = 'show';
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = ''; }, 4500);
}
function go(v, extra = {}) {
  Object.assign(ui, { view: v, confirm: null, preview: false, review: null, open: {}, ...extra });
  if (v !== 'warmup') ui.quiz = null;
  render({ top: true });
}
function changed(d, { odds = false } = {}) {
  if (odds) { // hand-edited odds make earlier corrections stale
    d.undo = [];
    for (const k in d.resolved) if (d.resolved[k].how === 'fixed') delete d.resolved[k];
  }
  if (d.id !== 'demo') save();
}
// Redraw one option without disturbing the field being typed in.
function refresh(d, o) {
  document.querySelectorAll('[data-sky]').forEach(el => {
    if (el.dataset.sky !== `${d.id}/${o.id}`) return;
    const f = document.activeElement?.closest?.('[data-grip]') ? document.activeElement.dataset.f : null;
    el.outerHTML = sky(d, o, { edit: true, scale: drag?.scale });
    if (f) document.querySelector(`[data-f="${CSS.escape(f)}"]`)?.focus({ preventScroll: true });
  });
  for (const x of o.outcomes) for (const [k, v] of [['xp', x.p], ['xv', x.v]]) {
    const el = document.querySelector(`[data-f="${k}-${CSS.escape(x.id)}"]`);
    if (el && el !== document.activeElement) el.value = v === '' ? '' : Math.round(v * 10) / 10;
  }
  const l = document.querySelector(`[data-left="${CSS.escape(o.id)}"]`);
  if (l) l.innerHTML = leftText(o);
  if (d.id === 'demo') $('#demoline').innerHTML = demoLine();
}

/* ---------- dragging ---------- */
let drag = null;
const round = (n, s) => Math.round(n / s) * s;
function moveP(d, o, ax, ay, target) {
  const total = Number(ax.p) + Number(ay.p);
  ax.p = clamp(Math.round(target), Math.min(1, total), Math.max(total - 1, 0)); ay.p = Math.round((total - ax.p) * 10) / 10;
  changed(d, { odds: true }); refresh(d, o);
}
function moveV(d, o, x, v, scale) {
  const lim = d.unit === 'money' ? Math.max(Math.abs(scale.hi), Math.abs(scale.lo)) : 100;
  x.v = clamp(d.unit === 'money' ? round(v, moneyStep(scale)) : Math.round(v), -lim, lim);
  changed(d, { odds: true }); refresh(d, o);
}
const moneyStep = s => Math.max(1, 10 ** (Math.floor(Math.log10(s.hi)) - 1));
function gripInfo(el) {
  const d = byId(el.dataset.d), o = d.options.find(z => z.id === el.dataset.o);
  return { d, o, x: o.outcomes.find(z => z.id === el.dataset.x), y: o.outcomes.find(z => z.id === el.dataset.y) };
}
document.addEventListener('pointerdown', e => {
  const g = e.target.closest?.('[data-grip]'), p = e.target.closest?.('[data-people]');
  if (g) {
    const s = g.closest('.sky').getBoundingClientRect(), i = gripInfo(g);
    drag = { ...i, kind: g.dataset.grip, box: s, scale: scaleOf(i.d), x0: e.clientX, y0: e.clientY, p0: Number(i.x.p), v0: Number(i.x.v) || 0 };
    g.focus({ preventScroll: true }); e.preventDefault();
  } else if (p) { drag = { kind: 'people', el: p }; crowdAt(e); p.focus({ preventScroll: true }); e.preventDefault(); }
});
addEventListener('pointermove', e => {
  if (!drag) return;
  if (drag.kind === 'people') crowdAt(e);
  else if (drag.kind === 'p') moveP(drag.d, drag.o, drag.x, drag.y, drag.p0 + (100 * (e.clientX - drag.x0)) / drag.box.width);
  else moveV(drag.d, drag.o, drag.x, drag.v0 - ((e.clientY - drag.y0) / drag.box.height) * (drag.scale.hi - drag.scale.lo), drag.scale);
});
const endDrag = () => {
  if (!drag) return;
  const k = drag; drag = null;
  if (k.kind === 'people') { save(); render(); } else refresh(k.d, k.o);
};
addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
function crowdAt(e) {
  const r = drag.el.getBoundingClientRect(), row = Math.floor(clamp((e.clientY - r.top) / r.height, 0, 0.999) * 5), col = clamp((e.clientX - r.left) / r.width, 0, 1) * 20;
  setCrowd(drag.el, clamp(row * 20 + Math.round(col), 0, 100));
}
function setCrowd(el, n) {
  cur().answers[el.dataset.people] = n;
  el.querySelectorAll('i').forEach((i, k) => i.classList.toggle('on', k < n));
  el.setAttribute('aria-valuenow', n); el.setAttribute('aria-valuetext', `${n} out of 100`);
  const o = el.parentElement.querySelector('[data-crowd]'); o.firstChild.nodeValue = n;
}
document.addEventListener('keydown', e => {
  const dir = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
  if (!dir) {
    return;
  }
  const g = e.target.closest?.('[data-grip]'), p = e.target.closest?.('[data-people]');
  const n = dir * (e.shiftKey ? 5 : 1);
  if (g) {
    e.preventDefault(); const i = gripInfo(g), s = scaleOf(i.d);
    if (g.dataset.grip === 'p') moveP(i.d, i.o, i.x, i.y, Number(i.x.p) + n); else moveV(i.d, i.o, i.x, (Number(i.x.v) || 0) + n * (i.d.unit === 'money' ? moneyStep(s) : 1), s);
  } else if (p) {
    e.preventDefault(); setCrowd(p, clamp((cur().answers[p.dataset.people] ?? 0) + n, 0, 100)); save(); render();
  } else if (e.target.getAttribute?.('role') === 'radio' && Math.abs(dir) === 1) {
    e.preventDefault(); const all = [...e.target.parentElement.children];
    all[(all.indexOf(e.target) + dir + all.length) % all.length].focus();
  }
});

/* ---------- typing ---------- */
const numOr = s => (s === '' || !Number.isFinite(Number(s)) ? '' : Number(s));
document.addEventListener('input', e => {
  const t = e.target, k = t.dataset.in;
  if (!k || k === 'import') return;
  const d = cur(), o = d?.options.find(x => x.id === t.dataset.o), x = o?.outcomes.find(z => z.id === t.dataset.x);
  if (k === 'title') d.title = t.value;
  if (k === 'oname') { o.name = t.value; $('#leanbox').innerHTML = leanBox(d); lockSteps(d); }
  if (k === 'sure') { d.sure = Number(t.value); $('#sureout').textContent = `${d.sure}%`; }
  if (k === 'xlabel') { x.label = t.value; changed(d); refresh(d, o); return; }
  if (k === 'xp' || k === 'xv') {
    const n = numOr(t.value);
    if (k === 'xp') x.p = n === '' ? '' : clamp(n, 0, 100); else x.v = n === '' ? '' : d.unit === 'money' ? n : clamp(n, -100, 100);
    changed(d, { odds: true });
    if (d.unit === 'money' && k === 'xv') d.options.forEach(z => refresh(d, z)); else refresh(d, o);
    lockSteps(d); return;
  }
  if (k === 'stept' || k === 'stepp') {
    const a = d.answers[t.dataset.k] ||= [{ t: '', p: '' }, { t: '', p: '' }];
    a[t.dataset.i][k === 'stept' ? 't' : 'p'] = k === 'stept' ? t.value : numOr(t.value) === '' ? '' : clamp(Number(t.value), 0, 100);
    progress(d);
  }
  if (k === 'cnote') { ui.commit.note = t.value; standing(d); return; }
  if (k === 'con') { if (t.value) ui.commit.on = t.value; return; }
  if (k === 'pmt' || k === 'pmp') { const m = d.premortem[t.dataset.i] ||= { t: '', p: '' }; m[k === 'pmt' ? 't' : 'p'] = k === 'pmt' ? t.value : numOr(t.value); }
  if (k === 'rval') { ui.review.value = t.value; return; }
  if (k === 'rmem') { ui.review.recalled = t.value; return; }
  if (k === 'rnote') { ui.review.note = t.value; return; }
  save();
});
function lockSteps(d) { document.querySelectorAll('.steps button').forEach((el, i) => el.toggleAttribute('data-locked', !!ready(d, i + 1))); }
function progress(d) { const qs = questions(view(d)), n = qs.filter(x => answered(d, x)).length; $('#progress span').style.width = `${(100 * n) / qs.length}%`; $('#progtext').textContent = `${n} of ${qs.length} answered`; }
function standing(d) {
  const e = view(d), a = audit(e, personalSlope(state));
  $('.standing').textContent = soundText(a.open.filter(r => r.level >= 2).length, ui.commit.pick !== rank(e)[0].id, ui.commit.note);
}
document.addEventListener('change', async e => {
  if (e.target.dataset.in === 'import' && e.target.files[0]) {
    try {
      const raw = JSON.parse(await e.target.files[0].text());
      if (!raw || !Array.isArray(raw.decisions)) throw 0;
      const s = clean(raw), have = new Set([...state.decisions, ...state.forecasts].map(x => x.id));
      const nd = s.decisions.filter(d => !have.has(d.id)), nf = s.forecasts.filter(f => !have.has(f.id)), seen = new Set(state.quiz.map(q => q.q));
      state.decisions.push(...nd); state.forecasts.push(...nf); state.quiz.push(...s.quiz.filter(q => !seen.has(q.q)));
      Object.assign(state.lab, s.lab); save(); render(); toast(`Added ${plural(nd.length, 'decision')} and ${plural(nf.length, 'forecast')} from the backup.`);
    } catch { toast('That file isn’t a Countercheck backup. Look for one named countercheck-backup.json.'); }
  }
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.det; if (k) ui.open[k] = e.target.open; }, true);
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-form]'); if (!f) return;
  e.preventDefault();
  if (f.dataset.form === 'aside') {
    const [id, level] = f.dataset.arg.split('/'), reason = f.querySelector('input').value.trim();
    if (!reason) return;
    cur().resolved[id] = { how: 'aside', reason, level: Number(level) }; save(); render(); toast('Set aside, with your reason on record.');
  } else {
    const v = new FormData(f);
    state.forecasts.push({ id: uid(), text: v.get('text').trim(), p: clamp(Number(v.get('p')), 0, 100), due: v.get('due'), decisionId: null, result: null });
    save(); render(); toast('Forecast added.');
  }
});

/* ---------- buttons ---------- */
function download(name, type, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const ACT = {
  room(id, el, e) { e.preventDefault(); document.getElementById(id).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  go: v => go(v),
  theme() { state.theme = dark() ? 'light' : 'dark'; save(); render(); },
  new() { const d = blank(); state.decisions.push(d); save(); go('decision', { id: d.id, step: 1 }); },
  open(id) { const d = byId(id); go('decision', { id, step: ready(d, d.step) ? 1 : d.step }); },
  example(k) {
    const e = EXAMPLES.find(x => x.key === k), d = { ...blank(), ...structuredClone(e.d), example: true, step: 4 };
    state.decisions.push(d); save(); go('decision', { id: d.id, step: 4 });
  },
  confirm(id) { ui.confirm = id; render(); },
  delete(id) { state.decisions = state.decisions.filter(d => d.id !== id); state.forecasts = state.forecasts.filter(f => f.decisionId !== id); save(); ui.confirm = null; render(); toast('Deleted.'); },
  export() { download('countercheck-backup.json', 'application/json', JSON.stringify(state, null, 1)); },
  step(n) {
    const d = cur(), s = Number(n), why = ready(d, s);
    if (why) return toast(why);
    if (s > 2) d.options.forEach(o => { if (Math.abs(placed(o) - 100) > 0.05) balance(o); });
    if (s > 1) { // empty extra options would only get in the way
      const gone = d.options.filter(o => !o.name.trim()).map(o => o.id);
      d.options = d.options.filter(o => !gone.includes(o.id));
      if (gone.includes(d.lean)) d.lean = null; if (gone.includes(d.usual)) d.usual = null;
    }
    d.step = Math.max(d.step, s); ui.step = s; save(); render({ top: true });
  },
  set(path, el) {
    const d = cur(), v = el.dataset.v, i = path.indexOf(':'), head = i < 0 ? path : path.slice(0, i), rest = path.slice(i + 1);
    if (head === 'a') d.answers[rest] = v;
    else if (head === 'source') { d.options.find(o => o.id === rest).source = v; }
    else if (head === 'pick') { ui.commit.pick = v; }
    else if (head === 'rout') { ui.review.outcomeId = v; const x = d.commit.snapshot.options.find(o => o.id === d.commit.optionId).outcomes.find(z => z.id === v); if (x && ui.review.value === '') ui.review.value = ''; }
    else if (head === 'lean') { d.lean = v === 'none' ? null : v; d.resolved = {}; d.undo = []; }
    else if (head === 'unit' && v !== d.unit) { d.unit = v; if (v === 'points') d.options.forEach(o => o.outcomes.forEach(x => { if (x.v !== '') x.v = clamp(x.v, -100, 100); })); changed(d, { odds: true }); }
    else d[head] = v;
    save(); render();
  },
  usual(id) { const d = cur(); d.usual = d.usual === id ? null : id; save(); render(); },
  addOption() { cur().options.push(newOption('')); save(); render(); document.querySelector('.opts li:last-child input').focus(); },
  dropOption(id) { const d = cur(); d.options = d.options.filter(o => o.id !== id); if (d.lean === id) d.lean = null; if (d.usual === id) d.usual = null; if (d.answers.friend === id) delete d.answers.friend; for (const k of ['soon', 'later']) if (d.answers[k] === id) delete d.answers[k]; d.resolved = {}; d.undo = []; save(); render(); },
  addOutcome(id) { const d = cur(), o = d.options.find(x => x.id === id), x = { id: uid(), label: '', p: '', v: '' }; o.outcomes.push(x); changed(d, { odds: true }); render(); document.querySelector(`[data-f="xl-${x.id}"]`).focus(); },
  dropOutcome(arg) { const d = cur(), [oid, xid] = arg.split('/'), o = d.options.find(x => x.id === oid); o.outcomes = o.outcomes.filter(x => x.id !== xid); changed(d, { odds: true }); render(); },
  balance(id) { const d = cur(), o = d.options.find(x => x.id === id); balance(o); changed(d); refresh(d, o); },
  bump(key, el) { const d = cur(); d.answers[key] = clamp((d.answers[key] ?? 0) + (d.answers[key] == null && el.dataset.v === '-1' ? 0 : Number(el.dataset.v)), 0, 20); save(); render(); },
  rate(key, el) { const d = cur(); d.answers[key] = Number(el.dataset.v); d.answers[el.dataset.how] = 'counted'; save(); render(); toast(`Set to ${el.dataset.v} in 100.`); },
  addStep(key) { const d = cur(); (d.answers[key] ||= [{ t: '', p: '' }, { t: '', p: '' }]).push({ t: '', p: '' }); save(); render(); },
  fix(arg) {
    const d = cur(), [id, fid] = arg.split('/'), r = audit(spoken(d), personalSlope(state)).open.find(x => x.id === id), f = r.fixes.find(x => x.id === fid);
    const before = rank(view(d))[0].id;
    d.undo.push({ id, options: structuredClone(d.options), was: d.resolved[id] || null });
    const next = new Map(f.next.options.flatMap(o => o.outcomes.map(x => [`${o.id}/${x.id}`, x.p])));
    d.options.forEach(o => o.outcomes.forEach(x => { const p = next.get(`${o.id}/${x.id}`); if (p !== '' && p != null) x.p = Math.round(p * 100) / 100; }));
    d.resolved[id] = { how: 'fixed', label: f.label, level: 3 }; save();
    const after = rank(view(d))[0];
    render({ top: before !== after.id }); toast(before !== after.id ? `That changes the answer. “${after.name}” is now ahead.` : `Odds updated. “${after.name}” is still ahead.`);
  },
  undo() { const d = cur(), u = d.undo.pop(); d.options = u.options; if (u.was) d.resolved[u.id] = u.was; else delete d.resolved[u.id]; save(); render(); toast('Your odds are back as they were.'); },
  reopen(id) { delete cur().resolved[id]; save(); render(); },
  horizon(n) { ui.commit.on = iso(Date.now() + n * DAY); render(); },
  commit() {
    const d = cur(), e = view(d), c = ui.commit, a = audit(e, personalSlope(state)), first = rank(e)[0], serious = a.open.filter(r => r.level >= 2);
    const pm = d.premortem.filter(m => m && m.t?.trim());
    if (pm.some(m => m.p === '' || m.p == null)) return toast('Give each cause a chance, or clear it.');
    if (!(new Date(`${c.on}T12:00`) > Date.now())) return toast('Pick a review date in the future.');
    d.commit = {
      optionId: c.pick, at: Date.now(), reviewOn: new Date(`${c.on}T12:00`).getTime(), note: c.note.trim(), expected: stats(e.options.find(o => o.id === c.pick)).ev,
      sound: isSound(serious.length, c.pick !== first.id, c.note), open: a.open.map(r => r.id), flagged: [...a.open, ...a.settled].map(r => r.id).concat(Object.keys(d.resolved).filter(k => d.resolved[k].how === 'fixed')).filter((x, i, z) => z.indexOf(x) === i),
      snapshot: { options: structuredClone(e.options) },
    };
    d.status = 'decided';
    if (!d.example) pm.forEach(m => state.forecasts.push({ id: uid(), text: m.t.trim(), p: clamp(Number(m.p), 0, 100), due: c.on, decisionId: d.id, result: null }));
    ui.commit = null; save(); render({ top: true }); toast('Recorded.');
  },
  memo() {
    const d = cur(), e = view(d), sp = spoken(d), a = audit(sp, personalSlope(state)), v = verdict(e), sv = verdict(sp), n = nextStep(sp, a, sv, worthKnowing(sp)), f = flipPoints(e).filter(x => x.kind === 'odds').slice(0, 3);
    const t = [`${d.title || 'Untitled decision'}`, '', HEAD[v.strength](sv.first.name), ...v.ranked.map(s => `  ${s.name}: average ${val(d, s.ev)}, best in ${pct(v.shares[s.id])} of versions`), '', `Next: ${n.title}. ${plain(d, n.text)}`, '',
      a.open.length ? 'Where the answers disagree' : 'No open flags', ...a.open.map(r => `  ${LEVELS[r.level]}, ${lower(r.name)}: ${r.headline}. ${plain(d, r.ask)}`), '',
      f.length ? 'What would change it' : '', ...f.map(x => `  “${x.label}” (${x.option}): said ${pct(x.now)}, ${x.to} wins ${x.at < x.now ? 'below' : 'above'} ${pct(x.at)}`)].join('\n').trim();
    navigator.clipboard?.writeText(t).then(() => toast('Copied.'), () => { download('countercheck-audit.txt', 'text/plain', t); toast('Copying was blocked, so it was saved as a file.'); }) ?? download('countercheck-audit.txt', 'text/plain', t);
  },
  ics() {
    const d = cur(), day = iso(d.commit.reviewOn).replace(/-/g, ''), title = `Review: ${d.title || 'my decision'}`.replace(/[\\;,]/g, m => `\\${m}`).replace(/\n/g, ' ');
    const end = iso(d.commit.reviewOn + DAY).replace(/-/g, '');
    download('review.ics', 'text/calendar', ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Countercheck//EN', 'BEGIN:VEVENT', `UID:${d.id}@countercheck`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${day}`, `DTEND;VALUE=DATE:${end}`, `SUMMARY:${title}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'));
  },
  startReview() { ui.review = { id: ui.id, stage: 1, outcomeId: null, value: '', recalled: '', note: '' }; render({ top: true }); },
  finishReview() {
    const d = cur(), r = ui.review;
    if (r.value === '' || !Number.isFinite(Number(r.value))) return toast('Say how it turned out first. A rough number is fine.');
    d.review = { at: Date.now(), outcomeId: r.outcomeId, value: d.unit === 'money' ? Number(r.value) : clamp(Number(r.value), -100, 100), recalled: r.recalled === '' ? null : clamp(Number(r.recalled), 0, 100), note: r.note.trim() };
    d.status = 'reviewed'; ui.review = null; save(); render({ top: true });
  },
  toRecord() { go('record'); },
  preview() { ui.preview = !ui.preview; render({ top: true }); },
  settle(id, el) { const f = state.forecasts.find(x => x.id === id); f.result = { yes: true, no: false, undo: null }[el.dataset.v]; save(); render(); },
  qstart() { startQuiz(); render({ top: true }); },
  qpick(t) { ui.quiz.pick = t; render(); document.querySelector('.conf button')?.focus({ preventScroll: true }); },
  qconf(c) {
    const z = ui.quiz, { i } = z.qs[z.at], ok = z.pick === QUIZ[i][1];
    z.shown = { ok }; z.right += ok; z.conf += Number(c); state.quiz.push({ q: i, c: Number(c), right: ok }); save(); render(); document.querySelector('[data-f=qnext]').focus({ preventScroll: true });
  },
  qnext() { const z = ui.quiz; z.at++; z.pick = null; z.shown = null; render({ top: true }); },
};
function balance(o) {
  const t = placed(o); if (!t) return;
  const xs = o.outcomes.filter(x => Number(x.p) > 0);
  xs.forEach(x => { x.p = Math.round((1000 * x.p) / t) / 10; });
  const big = xs.reduce((a, x) => (x.p > a.p ? x : a)); big.p = Math.round((big.p + 100 - placed(o)) * 10) / 10;
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  ACT[el.dataset.act](el.dataset.arg, el, e);
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!state.theme && ui.view !== 'home') render(); });
render();
