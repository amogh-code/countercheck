// The nine experiments as you see them. Each room gets an element and builds a toy inside it.
import {
  Guesser, switchRate, COIN, lives, typical, bestShare, fitsRule, HUNCHES, ruleReport,
  hostLeaves, playDoors, positive, lossWeight, monthCost, WELL, wellChance, wellStop,
} from './lab.js';

const Rooms = (() => {
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const spring = o => (window.Amogh ? window.Amogh.spring(o) : (o.onUpdate(o.to), o.onDone?.(), { to: v => o.onUpdate(v), stop() {} }));
  const lerp = (a, b, t) => a + (b - a) * t, lim = (x, a, b) => Math.min(b, Math.max(a, x));
  const rupees = n => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const el = (html, into) => { const t = document.createElement('template'); t.innerHTML = html.trim(); const n = t.content.firstElementChild; into?.append(n); return n; };
  const say = (room, html) => { const r = room.querySelector('.res'); r.innerHTML = html; r.classList.add('on'); };
  const why = room => room.querySelector('.why').classList.add('on');

  // A canvas that stays sharp and redraws itself when its size changes.
  function board(into, label, draw, cls = '') {
    const c = el(`<canvas class="board ${cls}" role="img" aria-label="${label}"></canvas>`, into), g = c.getContext('2d');
    const css = () => { const s = getComputedStyle(c), v = n => s.getPropertyValue(n).trim(); return { ink: v('--ink'), soft: v('--soft'), pos: v('--pos'), neg: v('--neg'), field: v('--field'), mark: v('--hi') }; };
    const paint = () => {
      const w = c.clientWidth, h = c.clientHeight, k = Math.min(2, devicePixelRatio || 1);
      if (!w) return;
      if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round';
      draw(g, w, h, css());
    };
    new ResizeObserver(paint).observe(c);
    document.fonts?.ready.then(paint);
    return { c, paint, label: t => c.setAttribute('aria-label', t) };
  }
  const type = (g, size, weight = 700) => { g.font = `${weight} ${size}px Besley, Georgia, serif`; };
  // Runs `step(t)` from 0 to 1, or jumps to the end if motion is off.
  function play(ms, step, done) {
    if (calm()) { step(1); done?.(); return; }
    const t0 = performance.now();
    const f = now => { const t = Math.min(1, (now - t0) / ms); step(t); if (t < 1) requestAnimationFrame(f); else done?.(); };
    requestAnimationFrame(f);
  }
  const ease = t => t * t * (3 - 2 * t);
  const slider = (into, { min, max, step = 1, value, label, show }) => {
    const n = el(`<label class="slide"><span>${label}</span><output>${show(value)}</output><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}"></label>`, into);
    const i = n.querySelector('input'), o = n.querySelector('output');
    i.addEventListener('input', () => { o.textContent = show(Number(i.value)); });
    return { n, i, get v() { return Number(i.value); }, on: f => i.addEventListener('input', () => f(Number(i.value))) };
  };
  const button = (into, text, f, cls = '') => { const x = el(`<button class="go ${cls}" data-touch>${text}</button>`, into); x.addEventListener('click', f); return x; };

  /* 1 */
  function random(room, toy, done) {
    const N = 60, m = new Guesser(); let last = null, over = false;
    toy.classList.add('t-random');
    const score = el('<p class="score" aria-hidden="true"><b>?</b></p>', toy);
    const tape = el(`<div class="tape" role="img" aria-label="Your ${N} presses. Filled squares are the ones I guessed.">${'<i></i>'.repeat(N)}</div>`, toy);
    const keys = el('<div class="keys"><button data-k="0" aria-label="Left">◀&#xFE0E;</button><div class="card" aria-hidden="true"><i>?</i></div><button data-k="1" aria-label="Right">▶&#xFE0E;</button></div>', toy);
    const card = keys.querySelector('.card i'), cells = tape.children;
    const press = bit => {
      if (over) return;
      const n = m.seen.length, { guess, hit } = m.press(bit);
      cells[n].className = hit ? 'hit' : 'miss'; cells[n].textContent = bit ? '▶\uFE0E' : '◀\uFE0E';
      card.textContent = guess ? '▶\uFE0E' : '◀\uFE0E'; card.parentElement.className = `card ${hit ? 'hit' : 'miss'}`;
      clearTimeout(last); last = setTimeout(() => { card.textContent = '?'; card.parentElement.className = 'card'; }, 420);
      const b = keys.querySelector(`[data-k="${bit}"]`); b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 90);
      if (n >= 9) score.firstChild.textContent = `${Math.round(m.rate * 100)}%`;
      if (n + 1 === 10) say(room, 'That’s how often I’m guessing right. A coin would get 50%.');
      if (n + 1 === N) {
        over = true; const r = Math.round(m.rate * 100), s = Math.round(switchRate(m.seen) * 100);
        say(room, r >= 55 ? `I saw you coming <b>${r}%</b> of the time.` : `You slipped past me. I only got <b>${r}%</b>.`);
        const box = el(`<div class="vs"><p><span>You switched sides</span><b>${s}%</b><i style="width:${s}%"></i></p><p><span>A coin would</span><b>50%</b><i style="width:50%"></i></p></div>`); keys.replaceWith(box);
        button(box, 'Again', () => { toy.replaceChildren(); room.querySelector('.res').className = 'res'; removeEventListener('keydown', onKey); random(room, toy, done); }, 'quiet');
        why(room); done(`${r}%`);
      }
    };
    keys.addEventListener('pointerdown', e => { const b = e.target.closest('[data-k]'); if (b) { e.preventDefault(); press(Number(b.dataset.k)); } });
    keys.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b && e.detail === 0) press(Number(b.dataset.k)); });
    const onKey = e => {
      if (!room.isConnected) return removeEventListener('keydown', onKey);
      if (e.repeat || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      const b = { ArrowLeft: 0, ArrowRight: 1 }[e.key], r = room.getBoundingClientRect();
      if (b == null || r.bottom < 200 || r.top > innerHeight - 200) return;
      e.preventDefault(); press(b);
    };
    addEventListener('keydown', onKey);
  }

  /* 2 */
  function coin(room, toy, done) {
    toy.classList.add('t-coin');
    let path = [1], shares = [], busy = false, crowd = null, hill = null;
    const y = (h, m) => { const lo = Math.log10(0.004), hi = Math.log10(400); return h - 18 - ((Math.log10(lim(m, 0.004, 400)) - lo) / (hi - lo)) * (h - 36); };
    const line = (g, w, h, p) => { g.beginPath(); p.forEach((m, i) => g[i ? 'lineTo' : 'moveTo'](10 + (i / COIN.flips) * (w - 20), y(h, m))); g.stroke(); };
    const b = board(toy, 'Your money after each flip', (g, w, h, c) => {
      g.strokeStyle = c.soft; g.lineWidth = 1; g.fillStyle = c.soft; g.font = '15px Atkinson, sans-serif';
      for (const m of [0.01, 0.1, 1, 10, 100]) { g.globalAlpha = m === 1 ? 1 : 0.35; g.beginPath(); g.moveTo(10, y(h, m)); g.lineTo(w - 10, y(h, m)); g.stroke(); g.globalAlpha = 1; g.fillText(rupees(m * COIN.start), 12, y(h, m) - 5); }
      if (crowd) {
        g.lineWidth = 1.2; g.globalAlpha = 0.28;
        for (const p of crowd) { g.strokeStyle = p.at(-1) >= 1 ? c.pos : c.neg; line(g, w, h, p); }
        g.globalAlpha = 1;
      }
      g.lineWidth = 5; g.strokeStyle = c.mark; line(g, w, h, path);
      g.fillStyle = c.mark; g.beginPath(); g.arc(10 + ((path.length - 1) / COIN.flips) * (w - 20), y(h, path.at(-1)), 8, 0, 7); g.fill();
    });
    const row = el('<div class="bet"></div>', toy), face = el('<div class="coin" aria-hidden="true"><i>H</i></div>', row);
    const bet = slider(row, { min: 0, max: 100, step: 5, value: 25, label: 'Bet', show: v => rupees((v / 100) * path.at(-1) * COIN.start) });
    const redraw = () => { bet.n.querySelector('output').textContent = rupees((bet.v / 100) * path.at(-1) * COIN.start); };
    const acts = el('<div class="acts"></div>', toy);
    const flip = () => {
      const s = bet.v / 100, win = Math.random() < COIN.p; shares.push(s);
      path.push(path.at(-1) * (win ? 1 + s : 1 - s));
      face.className = `coin ${win ? 'h' : 't'}`; face.firstChild.textContent = win ? 'H' : 'T'; face.animate?.([{ transform: 'rotateX(720deg)' }, { transform: 'none' }], { duration: calm() ? 0 : 260, easing: 'ease-out' });
      b.paint(); redraw();
      say(room, `<b>${rupees(path.at(-1) * COIN.start)}</b>, ${COIN.flips - path.length + 1} flips left`);
      if (path.length > COIN.flips || path.at(-1) * COIN.start < 1) end();
    };
    const one = button(acts, 'Flip', () => { if (!busy) flip(); });
    button(acts, 'Flip the rest', () => { if (busy) return; busy = true; const t = () => { if (!hill && room.isConnected) { flip(); setTimeout(t, calm() ? 0 : 60); } }; t(); }, 'quiet');
    function end() {
      if (hill) return;
      const mine = shares.reduce((x, v) => x + v, 0) / shares.length, money = path.at(-1) * COIN.start;
      acts.remove(); row.remove();
      let at = mine;
      hill = board(toy, 'The typical ending for every size of bet. It peaks at a fifth.', (g, w, h, c) => {
        const X = s => 14 + s * (w - 28), lo = Math.log(0.0004), hi = Math.log(typical(bestShare(COIN.p)) * 1.6), Y = m => h - 34 - ((Math.log(Math.max(m, 0.0004)) - lo) / (hi - lo)) * (h - 60), zero = Y(1);
        for (const [col, up] of [[c.pos, true], [c.neg, false]]) {
          g.save(); g.beginPath(); g.rect(0, up ? 0 : zero, w, up ? zero : h); g.clip();
          g.beginPath(); g.moveTo(X(0), zero); for (let i = 0; i <= 99; i++) g.lineTo(X(i / 100), Y(typical(i / 100))); g.lineTo(X(0.99), zero); g.closePath(); g.fillStyle = col; g.fill(); g.restore();
        }
        g.strokeStyle = c.ink; g.lineWidth = 2; g.beginPath(); g.moveTo(0, zero); g.lineTo(w, zero); g.stroke();
        g.fillStyle = c.ink; g.font = '15px Atkinson, sans-serif'; g.textAlign = 'left'; g.fillText('bet nothing', X(0), h - 8); g.textAlign = 'right'; g.fillText('bet it all', X(1), h - 8); g.textAlign = 'center'; if (Math.abs(X(at) - X(0.2)) > 0) g.fillText('best, 20%', lim(X(0.2), 40, w), Y(typical(0.2)) - 8);
        g.strokeStyle = c.mark; g.lineWidth = 4; g.beginPath(); g.moveTo(X(at), 8); g.lineTo(X(at), h - 28); g.stroke(); g.fillStyle = c.mark; g.beginPath(); g.arc(X(at), Y(typical(Math.min(at, 0.99))), 9, 0, 7); g.fill();
      }, 'low');
      const show = s => { at = s; crowd = lives(Math.min(s, 0.995)); b.paint(); hill.paint(); const down = crowd.filter(p => p.at(-1) < 1).length; say(room, `Bet ${Math.round(s * 100)}% every time and <b>${Math.round(down / 2)} in 100</b> lives lose money, with the odds on their side.`); };
      const s = slider(toy, { min: 0, max: 100, value: Math.round(mine * 100), label: 'Drag to live 200 lives', show: v => `bet ${v}%` });
      s.on(v => show(v / 100)); show(mine);
      say(room, `You ended with <b>${rupees(money)}</b>. Here are 200 other lives, betting like you.`);
      why(room); done(money >= 1e5 ? `₹${Math.round(money / 1e5)}L` : money >= 1000 ? `₹${Math.round(money / 1000)}k` : rupees(money));
    }
  }

  /* 3 */
  function rule(room, toy, done) {
    toy.classList.add('t-rule');
    const cur = [2, 4, 6], tests = []; let over = false;
    const mini = (t, ok, cls = '') => `<li class="${ok ? 'ok' : 'no'} ${cls}"><span class="mini" aria-hidden="true">${t.map(v => `<i style="height:${lim(8 + Math.abs(v) * 3, 8, 60)}px"></i>`).join('')}</span><b>${t.join(', ')}</b><em>${ok ? 'Fits' : 'Doesn’t'}</em></li>`;
    const list = el(`<ul class="tests">${mini(cur, true, 'first')}</ul>`, toy);
    const dials = el('<div class="dials"></div>', toy);
    cur.forEach((v, i) => {
      const d = el(`<div class="dial"><button aria-label="Number ${i + 1} up" data-touch>+</button><input type="number" value="${v}" aria-label="Number ${i + 1}"><button aria-label="Number ${i + 1} down" data-touch>−</button></div>`, dials);
      const inp = d.querySelector('input'), set = x => { cur[i] = lim(Math.round(x) || 0, -999, 999); inp.value = cur[i]; };
      d.children[0].addEventListener('click', () => set(cur[i] + 1)); d.children[2].addEventListener('click', () => set(cur[i] - 1));
      inp.addEventListener('change', () => set(Number(inp.value)));
    });
    const acts = el('<div class="acts"></div>', toy);
    button(acts, 'Test it', () => {
      if (tests.length >= 12) return;
      const t = [...cur], ok = fitsRule(t); tests.push(t); list.insertAdjacentHTML('beforeend', mini(t, ok));
      say(room, ok ? 'That fits my rule.' : 'That doesn’t fit.'); know.hidden = false;
    });
    const know = button(acts, 'I know the rule', () => {
      if (over) return; over = true; dials.remove(); acts.remove(); say(room, 'What is it?');
      const pick = el(`<div class="hunch">${HUNCHES.map(h => `<button data-h="${h.id}" data-touch>${h.say}</button>`).join('')}</div>`, toy);
      pick.addEventListener('click', e => {
        const b = e.target.closest('[data-h]'); if (!b) return;
        const r = ruleReport(tests, b.dataset.h), h = HUNCHES.find(x => x.id === b.dataset.h);
        [...list.children].slice(1).forEach((li, i) => li.classList.add(h.fits(tests[i]) ? 'safe' : 'risky'));
        if (r.surprise) list.insertAdjacentHTML('beforeend', mini(r.surprise, fitsRule(r.surprise), 'new'));
        pick.remove();
        const never = tests.length - r.risky;
        say(room, r.right ? `Yes. Any numbers, going up. <b>${r.risky}</b> of your ${tests.length} tests could have proved you wrong.` : `No. ${r.surprise.join(', ')} ${fitsRule(r.surprise) ? 'fits too' : 'doesn’t fit'}. My rule is any numbers, going up. <b>${never} of your ${tests.length}</b> tests could only agree with you.`);
        why(room); done(r.right ? '✓' : '✗');
      });
    }, 'quiet');
    know.hidden = true;
  }

  /* 4 */
  function doors(room, toy, done) {
    toy.classList.add('t-doors');
    const row = el('<div class="doors"></div>', toy), acts = el('<div class="acts"></div>', toy); let first = true;
    const deal = n => {
      const prize = Math.floor(Math.random() * n); let pick = null, left = null, over = false;
      row.style.setProperty('--n', n <= 5 ? n : Math.ceil(n / 2));
      row.innerHTML = Array.from({ length: n }, (_, i) => `<button class="door" aria-label="Door ${i + 1}"><span class="back">${i === prize ? '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M6 17h28v18H6zM4 11h32v6H4zM18 11v24h4V11M20 11C10 11 9 3 14 3s6 8 6 8 1-8 6-8 4 8-6 8"/></svg>' : ''}</span><span class="leaf"><i>${i + 1}</i></span></button>`).join('');
      [...row.children].forEach((d, i) => d.addEventListener('click', () => {
        if (over) return;
        if (pick == null) {
          pick = i; left = hostLeaves(prize, pick, n); d.classList.add('mine');
          [...row.children].forEach((x, j) => { if (j !== pick && j !== left) { x.classList.add('open'); x.disabled = true; } });
          say(room, `I opened ${n === 3 ? 'an empty one' : `${n - 2} empty ones`}. Stay with ${pick + 1}, or swap to ${left + 1}?`);
        } else if (i === pick || i === left) {
          over = true; const swap = i === left, won = i === prize; [...row.children].forEach(x => x.classList.add('open')); d.classList.add('mine'); if (swap) row.children[pick].classList.remove('mine');
          say(room, `You ${swap ? 'swapped' : 'stayed'} and ${won ? 'won' : 'lost'}. Was that luck?`);
          if (first) { first = false; done(swap ? 'Swap' : 'Stay'); }
          acts.replaceChildren(); button(acts, 'Play it 300 times', () => many(n)); button(acts, 'Again', () => { acts.replaceChildren(); deal(n); say(room, 'Pick a door.'); }, 'quiet');
        }
      }));
    };
    let pile = null, res = { stay: 0, swap: 0 }, shown = 1, size = null;
    const many = n => {
      res = playDoors(300, n); acts.replaceChildren();
      pile ||= board(toy, 'Wins out of 300, staying against swapping', (g, w, h, c) => {
        const cols = 15, r = Math.min((w / 2 - 30) / cols / 2, (h - 46) / 20 / 2), draw = (k, x0, col, name) => {
          g.fillStyle = col; for (let i = 0; i < Math.round(k * shown); i++) { g.beginPath(); g.arc(x0 + ((i % cols) - cols / 2 + 0.5) * r * 2, h - 40 - r - Math.floor(i / cols) * r * 2, r * 0.82, 0, 7); g.fill(); }
          g.fillStyle = c.ink; type(g, 22); g.textAlign = 'center'; g.fillText(`${name} ${Math.round(k * shown)}`, x0, h - 10);
        };
        draw(res.stay, w / 4, c.neg, 'Stay'); draw(res.swap, (3 * w) / 4, c.pos, 'Swap');
      });
      size ||= (() => { const s = slider(toy, { min: 3, max: 20, value: n, label: 'More doors', show: v => `${v} doors` }); s.on(v => { acts.replaceChildren(); deal(v); many(v); }); return s; })();
      play(900, t => { shown = ease(t); pile.paint(); });
      say(room, `Swapping won <b>${res.swap}</b> of 300. ${n === 3 ? 'Now add doors.' : 'With more doors, you can feel why.'}`); why(room);
    };
    deal(3);
  }

  /* 5 */
  function test(room, toy, done) {
    toy.classList.add('t-test');
    let q = { base: 0.01, hit: 0.8, alarm: 0.1 }, t = 0; const r = () => positive(q);
    // Seat numbers are shuffled once so the ill are scattered through the crowd.
    const seat = Array.from({ length: 1000 }, (_, i) => (i * 389 + 71) % 1000);
    const b = board(toy, 'A crowd of 1,000 people', (g, w, h, c) => {
      const p = r(), wide = w > 560, cols = 40, rows = 1000 / cols, cw = wide ? w * 0.6 : w, ch = wide ? h : h * 0.52, s = Math.min(cw / cols, ch / rows), side = Math.max(4, Math.ceil(Math.sqrt(p.all * (wide ? 0.8 : 2.6)))), bw = wide ? w * 0.34 : w, bh = wide ? h : h * 0.42, z = Math.min(s * 2.2, bw / side, bh / Math.ceil(p.all / side));
      const pick = lim(t * 2, 0, 1), go = ease(lim(t * 2 - 1, 0, 1));
      for (let k = 0; k < 1000; k++) {
        const at = seat[k], x = (at % cols + 0.5) * s, y = (Math.floor(at / cols) + 0.5) * s, ill = k < p.ill, pos = ill ? k < p.caught : k - p.ill < p.scared, slot = ill ? k : k - p.ill + p.caught;
        let X = x, Y = y, R = s * 0.34;
        if (pos) { X = lerp(x, (wide ? w * 0.66 : 0) + (slot % side + 0.5) * z, go); Y = lerp(y, (wide ? 0 : h * 0.57) + (Math.floor(slot / side) + 0.5) * z, go); R = lerp(R, z * 0.38, go); }
        g.globalAlpha = pos || !go ? 1 : lerp(1, 0.28, go); g.fillStyle = ill && pick > 0.3 ? c.neg : pos && pick > 0.7 ? c.pos : c.soft;
        g.beginPath(); g.arc(X, Y, R, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
    }, 'tall');
    const guess = slider(toy, { min: 0, max: 100, value: 50, label: 'Chance you’re ill', show: v => `${v}%` });
    const line = () => { const p = r(); say(room, `<b class="b">${p.all}</b> people got your result. <b class="r">${p.caught}</b> ${p.caught === 1 ? 'is' : 'are'} ill. That’s <b>${Math.round(p.chance * 100)}%</b>.`); b.label(`Of 1,000 people, ${p.all} test positive and ${p.caught} of them are ill`); };
    const go = button(toy, 'Show me', () => {
      const g = guess.v; guess.n.remove(); go.remove();
      play(2600, x => { t = x; b.paint(); }, () => {
        line(); el(`<p class="note">You guessed ${g}%.</p>`, toy);
        slider(toy, { min: 1, max: 50, value: 1, label: 'How common it is', show: v => `${v} in 100` }).on(v => { q = { ...q, base: v / 100 }; b.paint(); line(); });
        slider(toy, { min: 0, max: 30, value: 10, label: 'False alarms', show: v => `${v} in 100` }).on(v => { q = { ...q, alarm: v / 100 }; b.paint(); line(); });
        why(room); done(`${g}%`);
      });
    });
  }

  /* 6 */
  function steps(room, toy, done) {
    toy.classList.add('t-steps');
    let n = 7, p = 0.9, balls = [], t = 0, run = 0;
    const deal = () => { balls = Array.from({ length: 100 }, (_, i) => { let out = n; for (let k = 0; k < n; k++) if (Math.random() >= p) { out = k; break; } return { x: ((i * 37) % 100) / 100, late: ((i * 61) % 100) / 100, out, dir: i % 2 ? 1 : -1 }; }); };
    const alive = () => balls.filter(x => x.out === n).length;
    const b = board(toy, 'A hundred plans falling through seven gates', (g, w, h, c) => {
      const top = 26, base = h - 70, gap = (base - top) / n, tw = Math.min(w * 0.5, 340), x0 = (w - tw) / 2; let landed = 0;
      g.strokeStyle = c.ink; g.lineWidth = 3;
      for (let k = 0; k < n; k++) { const y = top + gap * (k + 0.7); g.setLineDash([10, 9]); g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + tw, y); g.stroke(); g.setLineDash([]); g.fillStyle = c.ink; g.font = '15px Atkinson, sans-serif'; g.textAlign = 'right'; g.fillText(`${Math.round(p * 100)}%`, x0 - 12, y + 5); }
      const r = lim(tw / 46, 4, 7.5);
      for (const q of balls) {
        const y = lim(t * 1.7 - q.late * 0.7, 0, 1) * (n + 0.6); let X = x0 + r + q.x * (tw - 2 * r), Y;
        if (q.out < n && y > q.out + 0.7) { const f = y - q.out - 0.7; X += q.dir * (0.2 + f) * w * 0.18; Y = top + gap * (q.out + 0.7) + f * f * gap * 1.4; g.fillStyle = c.neg; g.globalAlpha = lim(1.2 - f * 0.55, 0.12, 1) * (1 - lim((t - 0.85) / 0.15, 0, 1)); } else {
          Y = top + gap * y; g.fillStyle = c.pos;
          if (y >= n + 0.59 && q.out === n) { const i = landed++, per = Math.floor(tw / (2 * r + 1)); X = x0 + r + (i % per) * (2 * r + 1); Y = h - 8 - r - Math.floor(i / per) * (2 * r + 1); }
        }
        g.beginPath(); g.arc(X, Math.min(Y, h + 20), r, 0, 7); g.fill(); g.globalAlpha = 1;
      }
    }, 'tall');
    deal();
    const drop = f => { const id = ++run; deal(); play(2600, x => { if (id === run) { t = x; b.paint(); } }, () => id === run && f()); };
    const guess = slider(toy, { min: 0, max: 100, value: 50, label: 'How many of 100 get through?', show: v => `${v}` });
    const line = () => { say(room, `<b>${alive()}</b> of 100 made it. On average it’s ${Math.round(100 * p ** n)}.`); b.label(`${alive()} of 100 plans got through ${n} gates of ${Math.round(p * 100)} percent`); };
    const go = button(toy, 'Drop them', () => {
      const g = guess.v; guess.n.remove(); go.remove();
      drop(() => {
        line(); el(`<p class="note">You guessed ${g}.</p>`, toy);
        slider(toy, { min: 1, max: 12, value: n, label: 'Steps', show: v => `${v}` }).on(v => { n = v; drop(line); });
        slider(toy, { min: 50, max: 99, value: 90, label: 'Each one works', show: v => `${v}%` }).on(v => { p = v / 100; drop(line); });
        why(room); done(`${g}`);
      });
    });
  }

  /* 7 */
  function loss(room, toy, done) {
    toy.classList.add('t-loss');
    let gain = 1000, tilt = 0, mine = null, grow = 0;
    const want = () => Math.atan((gain - 1000) / 1600) * 0.55;
    const b = board(toy, 'A balance with a loss of 1,000 on one side and your win on the other', (g, w, h, c) => {
      if (mine == null) {
        const cx = w / 2, cy = h * 0.42, arm = Math.min(w * 0.36, 300);
        g.strokeStyle = c.ink; g.fillStyle = c.ink; g.lineWidth = 7; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx, h - 12); g.stroke(); g.beginPath(); g.moveTo(cx - 60, h - 10); g.lineTo(cx + 60, h - 10); g.stroke();
        const dx = Math.cos(tilt) * arm, dy = Math.sin(tilt) * arm; g.beginPath(); g.moveTo(cx - dx, cy - dy); g.lineTo(cx + dx, cy + dy); g.stroke(); g.beginPath(); g.arc(cx, cy, 11, 0, 7); g.fill();
        const pan = (x, y, amount, col, text) => { const s = Math.sqrt(amount / 1000) * Math.min(64, w * 0.13); g.lineWidth = 2.5; g.strokeStyle = c.ink; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 46, y + 74); g.moveTo(x, y); g.lineTo(x + 46, y + 74); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(x - 56, y + 76); g.lineTo(x + 56, y + 76); g.stroke(); g.fillStyle = col; g.fillRect(x - s / 2, y + 73 - s, s, s); g.fillStyle = c.ink; type(g, 20); g.textAlign = 'center'; g.fillText(text, x, y + 104); };
        pan(cx - dx, cy - dy, 1000, c.neg, `−${rupees(1000)}`); pan(cx + dx, cy + dy, gain, c.pos, `+${rupees(gain)}`);
        return;
      }
      const cx = w / 2, cy = h * 0.36, k = Math.min(w * 0.42, 360), up = h * 0.27;
      g.strokeStyle = c.soft; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - k, cy); g.lineTo(cx + k, cy); g.moveTo(cx, 8); g.lineTo(cx, h - 8); g.stroke();
      const curve = (l, col, wd, dash) => { g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.beginPath(); for (let i = -50; i <= 50; i++) { const x = i / 50, v = x >= 0 ? x ** 0.88 : -lerp(1, l, grow) * (-x) ** 0.88; g[i === -50 ? 'moveTo' : 'lineTo'](cx + x * k, cy - v * up); } g.stroke(); g.restore(); };
      curve(1.96, c.ink, 3, [8, 8]); curve(mine, c.neg, 7, []);
      g.fillStyle = c.ink; g.font = '16px Atkinson, sans-serif'; g.textAlign = 'right'; g.fillText('winning feels', cx + k, cy + 22); g.textAlign = 'left'; g.fillText('losing hurts', cx - k, cy - 10);
    }, 'tall');
    const s = slider(toy, { min: 200, max: 6000, step: 100, value: 1000, label: 'Heads pays', show: rupees });
    let sp = null;
    s.on(v => { gain = v; if (sp) sp.to(want()); else sp = spring({ from: tilt, to: want(), stiffness: 60, damping: 7, onUpdate: x => { tilt = x; if (mine == null) b.paint(); } }); });
    const go = button(toy, 'I’d take that bet', () => {
      const l = lossWeight(gain, 1000); mine = Math.max(0.2, l); s.n.remove(); go.remove();
      play(1100, t => { grow = ease(t); b.paint(); });
      const x = Math.round(l * 10) / 10;
      say(room, `To you, losing weighs <b>${x}×</b> as much as winning. The average is about 2, the dashed line.`); b.label(`Your curve: a loss weighs ${x} times a win`);
      why(room); done(`${x}×`);
    });
  }

  /* 8 */
  function month(room, toy, done) {
    toy.classList.add('t-month');
    const v = [1000, 1000]; let stage = 0, end = 0;
    const b = board(toy, 'Money now against money a month later', (g, w, h, c) => {
      const base = h - 44, unit = (h - 90) / Math.max(1700, ...v), bar = (x, bw, m, col, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.fillRect(x, base - m * unit, bw, m * unit); g.globalAlpha = 1; };
      const tag = (x, t, m) => { g.fillStyle = c.ink; g.textAlign = 'center'; g.font = `${w < 480 ? 13 : 16}px Atkinson, sans-serif`; g.fillText(t, x, h - 18); type(g, w < 480 ? 15 : 20); g.fillText(rupees(m), x, base - m * unit - 10); };
      const bw = w * 0.15, xs = [0.06, 0.25, 0.6, 0.79].map(x => x * w), on = [1, 1, stage ? 1 : 0.18, stage ? 1 : 0.18];
      [1000, v[0], 1000, v[1]].forEach((m, i) => { bar(xs[i], bw, m, i % 2 ? c.pos : c.ink, on[i]); if (on[i] === 1) tag(xs[i] + bw / 2, ['Today', 'In a month', 'In a year', 'A month later'][i], m); });
      if (end) for (const [i, m] of [[1, v[0]], [3, v[1]]]) { g.fillStyle = c.neg; g.fillRect(xs[i], base - lerp(1000, m, end) * unit, bw, Math.max(0, (m - 1000) * unit * end)); }
      g.strokeStyle = c.ink; g.lineWidth = 3; g.beginPath(); g.moveTo(0, base); g.lineTo(w, base); g.stroke();
    });
    const ask = () => {
      const i = stage, s = slider(toy, { min: 1000, max: 3000, step: 50, value: 1000, label: i ? 'And if it all starts a year from now?' : 'To wait a month, I’d need', show: rupees });
      s.on(x => { v[i] = x; b.paint(); });
      const go = button(toy, 'That’s worth the wait', () => {
        s.n.remove(); go.remove();
        if (!i) { stage = 1; b.paint(); ask(); return; }
        const m = monthCost(v[0], v[1]); play(900, t => { end = ease(t); b.paint(); });
        say(room, m.gap > 25 ? `The same month costs <b>${rupees(m.gap)}</b> more when it starts today.` : m.gap < -25 ? `The far month costs you <b>${rupees(-m.gap)}</b> more. That’s unusual.` : 'Both months cost you the same. No pull towards now.');
        b.label(`You need ${rupees(m.near)} extra to wait from today and ${rupees(m.far)} extra to wait from next year`); why(room); done(m.gap > 25 ? `+${m.gap}` : m.gap < -25 ? `−${-m.gap}` : '0');
      });
    };
    ask();
  }

  /* 9 */
  function well(room, toy, done) {
    toy.classList.add('t-well');
    let holes = [], depth = 0, over = false, busy = false, told = false; const stop = wellStop();
    const b = board(toy, 'A field with your holes in it', (g, w, h, c) => {
      const sky = h * 0.2, cell = w / WELL.holes; g.fillStyle = c.field; g.fillRect(0, sky, w, h - sky);
      g.strokeStyle = c.soft; g.lineWidth = 1.5; g.globalAlpha = 0.6;
      for (let k = 1; k < 6; k++) { g.beginPath(); for (let x = 0; x <= w; x += 12) g[x ? 'lineTo' : 'moveTo'](x, sky + (k * (h - sky)) / 6 + Math.sin(x / 60 + k * 2) * 7); g.stroke(); }
      g.globalAlpha = 1; g.strokeStyle = c.ink; g.lineWidth = 4; g.beginPath(); g.moveTo(0, sky); g.lineTo(w, sky); g.stroke();
      holes.forEach((q, i) => {
        const d = (i === holes.length - 1 ? depth : 1) * (h - sky - 18), x = cell * (i + 0.5), hw = Math.min(22, cell * 0.5);
        g.fillStyle = c.ink; g.fillRect(x - hw / 2, sky, hw, d);
        if (q && d > h - sky - 20) { g.fillStyle = c.pos; g.fillRect(x - hw / 2, sky + d * 0.35, hw, d * 0.65); g.beginPath(); g.arc(x, sky - 14, 15, 0, 7); g.fill(); }
        if (!q && i === holes.length - 1 && depth < 1) { g.fillStyle = c.neg; g.beginPath(); g.moveTo(x - hw / 2 - 3, sky + d); g.lineTo(x + hw / 2 + 3, sky + d); g.lineTo(x, sky + d + 18); g.fill(); }
      });
      if (over) { const x = cell * stop; g.strokeStyle = c.neg; g.lineWidth = 4; g.setLineDash([9, 8]); g.beginPath(); g.moveTo(x, 4); g.lineTo(x, h); g.stroke(); g.setLineDash([]); g.fillStyle = c.neg; type(g, 19); g.textAlign = 'left'; g.fillText('stop here', x + 9, 22); }
    });
    const info = el('<div class="wellinfo"><p><span>Next hole hits water</span><b></b></p><p><span>Spent</span><b></b></p></div>', toy), acts = el('<div class="acts"></div>', toy);
    const show = () => { info.querySelectorAll('b')[0].textContent = `${Math.round(wellChance(holes.length) * 100)}%`; info.querySelectorAll('b')[1].textContent = rupees(holes.length * WELL.cost); };
    const end = msg => {
      over = true; b.paint(); acts.replaceChildren(); const extra = holes.length - stop; info.remove(); say(room, msg); why(room);
      if (!told) { told = true; done(extra > 0 ? `${extra}` : '0'); }
      button(acts, 'New field', () => { toy.replaceChildren(); room.querySelector('.res').className = 'res'; well(room, toy, () => {}); }, 'quiet');
    };
    button(acts, `Drill, ${rupees(WELL.cost)}`, () => {
      if (busy || over) return; busy = true; const hit = Math.random() < wellChance(holes.length); holes.push(hit); depth = 0;
      play(650, t => { depth = ease(t); b.paint(); }, () => {
        busy = false; show();
        const n = holes.length, net = WELL.prize - n * WELL.cost;
        if (hit) return end(n > stop ? `Water, ${n - stop} ${n - stop === 1 ? 'hole' : 'holes'} past the line. Lucky, not smart.` : `Water. You’re ${rupees(net)} up, and you were right to drill.`);
        if (n === WELL.holes) return end(`Out of land. The last <b>${n - stop}</b> holes were never worth it.`);
        say(room, n === 1 ? 'Dry. Water is worth ₹1,000.' : ['Dry.', 'Dry again.', 'Dry. So much spent already.'][n % 3]);
      });
    });
    button(acts, 'Walk away', () => { if (busy || over || !holes.length) return; const x = holes.length - stop; end(x > 0 ? `You drilled <b>${x}</b> ${x === 1 ? 'hole' : 'holes'} past the line. What you’d spent was pulling you.` : x === 0 ? 'Exactly right. You stopped when a hole cost more than it was worth.' : `You stopped <b>${-x}</b> early. The next hole was still a good bet.`); }, 'quiet');
    show();
  }

  const src = (t, u) => ` <a href="${u}" target="_blank" rel="noopener">${t}</a>`;
  return [
    { id: 'random', tone: 'paper', say: 'Try to be random.', hint: 'Tap left and right. I guess before you do.', build: random, name: 'Caught',
      why: ['I remember what you did after each short pattern and bet you’ll repeat it. No tricks: my guess is locked in before you press.', 'People acting random switch sides about 60% of the time, because runs feel wrong. A coin doesn’t care.' + src('Falk and Konold, 1997', 'https://srri.umass.edu/sites/srri/files/FalkKonold1997/index.pdf')] },
    { id: 'coin', tone: 'night', say: 'This coin lands heads 6 times in 10. Get rich.', hint: 'You’re always on heads. Choose how much to bet.', build: coin, name: 'Ended with',
      why: ['Losing half needs a double to get back. Bet too big and losses outrun wins, even when you’re right more often. The best share here is 20%.', 'In the real study, 61 people played with the same coin and 28% went broke.' + src('Haghani and Dewey, 2016', 'https://arxiv.org/pdf/1701.01427')] },
    { id: 'rule', tone: 'blue', say: 'Crack my rule. 2, 4, 6 fits it.', hint: 'Test any three numbers.', build: rule, name: 'Cracked it',
      why: ['A test that agrees with you feels like proof. Only a test that could fail tells you anything.', 'In the first study, 6 of 29 people got it on their first try.' + src('Wason, 1960', 'https://bear.warrington.ufl.edu/brenner/mar7588/Papers/wason-qjep1960.pdf')] },
    { id: 'doors', tone: 'yellow', say: 'One door hides a prize.', hint: 'Pick a door.', build: doors, name: 'You chose to',
      why: ['Your first pick is right 1 time in 3. Opening an empty door doesn’t change that, so the other door holds the remaining 2 in 3.', 'Pigeons given the same game learned to swap 96% of the time. People got stuck near 66%.' + src('Herbranson and Schroeder, 2010', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3086893')] },
    { id: 'test', tone: 'rose', say: 'You tested positive. Are you ill?', hint: '1 in 100 people has it. The test catches 8 in 10, and scares 1 healthy person in 10.', build: test, name: 'You guessed',
      why: ['There are far more healthy people than ill ones, so even a small share of false alarms outnumbers the real cases.', 'Given percentages, 16% of people reason this out. Shown a crowd like this one, 46% do.' + src('Gigerenzer and Hoffrage, 1995', 'https://pages.ucsd.edu/~scoulson/203/GG_How_1995.pdf')] },
    { id: 'steps', tone: 'night', say: 'Seven steps. Each works 9 times in 10.', hint: 'Will the whole plan work?', build: steps, name: 'You guessed',
      why: ['Small risks multiply. That’s why plans with many parts fail more than they feel like they will.', 'In one study people guessed about 18 points too high, even after practice.' + src('Nilsson and colleagues, 2013', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3586695/')] },
    { id: 'loss', tone: 'rose', say: 'Tails, you lose ₹1,000. What must heads pay?', hint: 'Slide until you’d really take it.', build: loss, name: 'A loss weighs',
      why: ['The kink in the curve is loss aversion. Anything above 1× means you’d turn down bets that pay on average.', 'Across 150 studies, a loss weighs 1.96 times a win. This is one made-up bet, so treat yours as rough.' + src('Brown and colleagues, 2024', 'https://www.aeaweb.org/doi/10.1257/jel.20221698')] },
    { id: 'month', tone: 'yellow', say: '₹1,000 today, or more in a month?', hint: 'Slide until waiting feels worth it.', build: month, name: 'Now costs',
      why: ['It’s the same month either way. If waiting costs more when it starts today, that extra is the pull of now.', 'On average people show it, though it varies a lot between studies.' + src('Imai, Rutter and Camerer, 2021', 'https://econpapers.repec.org/RePEc:oup:econjl:v:131:y:2021:i:636:p:1788-1814.')] },
    { id: 'well', tone: 'paper', say: 'Find water. Know when to stop.', hint: 'Each dry hole makes the next less likely.', build: well, name: 'Holes too far',
      why: ['A hole is worth drilling while its chance times ₹1,000 beats ₹100. What you’ve already spent isn’t in that sum.', 'The pull to carry on is the sunk cost effect. It held up in a 2023 repeat with 821 people.' + src('Petrov and colleagues, 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12372683/')] },
  ];
})();
export { Rooms };
