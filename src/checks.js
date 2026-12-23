// The audit. Each check compares two things the person said, or one thing they said with
// what their own numbers imply. Nothing here reads free text: labels are only quoted back.
import {
  rank, stats, claimOf, claimOption, rivalOf, setMass, withOption, robustness,
  impliedLossWeight, logit, flipPoints,
} from './engine.js';
import { adjust } from './calibration.js';

export const LEVELS = ['Clear', 'Worth a look', 'Strong sign', 'Contradiction'];
export const pct = p => {
  const n = p * 100;
  return `${n > 0 && n < 1 ? '<1' : n < 100 && n > 99 ? '>99' : Math.round(n)}%`;
};
const q = s => (s.startsWith('“') ? s : `“${s}”`); // safe to apply twice
const list = xs => (xs.length < 2 ? xs.map(q).join('') : `${xs.slice(0, -1).map(q).join(', ')} or ${q(xs.at(-1))}`);
export const optName = (d, id) => d.options.find(o => o.id === id)?.name ?? '';

const read = (d, key, o) => d.answers[o ? `${key}:${o.id}` : key];
export const answerKey = (key, o) => (o ? `${key}:${o.id}` : key);

export function people(d) {
  const lean = d.options.find(o => o.id === d.lean) || null;
  const usual = d.options.find(o => o.id === d.usual) || null;
  const bet = claimOption(d);
  const rival = lean ? rivalOf(d, lean.id) : null;
  return { lean, usual, bet, rival, claim: bet ? claimOf(bet) : null };
}

const winner = d => rank(d)[0];
// Does this change to the numbers hand the win to someone else?
const flips = (d, next) => winner(d).id !== winner(next).id;
const outcomeOfFix = (d, next) => {
  const a = winner(d), b = winner(next);
  return a.id === b.id ? `${b.name} still comes out ahead.` : `${b.name} comes out ahead instead of ${a.name}.`;
};
const move = (d, bet, ids, p) => withOption(d, setMass(bet, ids, p));

const clear = headline => ({ level: 0, headline });
const flag = (level, headline, rest) => ({ level, headline, ...rest });

const CHECKS = [
  {
    id: 'outside', name: 'Planning fallacy',
    about: 'People forecast from the plan in their head and overlook how similar plans turned out.',
    run(d, { bet, claim }) {
      if (!bet) return null;
      const said = read(d, 'outside', bet);
      if (said == null) return null;
      const how = read(d, 'outsideHow', bet) || 'guess';
      const out = said / 100, gap = logit(claim.p) - logit(out);
      const next = move(d, bet, claim.ids, out);
      const half = move(d, bet, claim.ids, (claim.p + out) / 2);
      if (Math.abs(gap) < 0.5 || Math.abs(claim.p - out) < 0.08) {
        return clear(`Your odds (${pct(claim.p)}) sit close to how it went for others (${pct(out)}).`);
      }
      if (gap < 0) {
        return flag(1, `You rate your chances below the record of people like you`, {
          pair: [['You', claim.p], ['Others', out]],
          evidence: [`You gave ${list(claim.labels)} ${pct(claim.p)}.`, `You think ${said} in 100 similar people got there.`],
          why: 'Being unusually cautious can cost as much as being unusually hopeful. You need a specific reason to expect worse than the record.',
          ask: 'What makes your case harder than theirs?',
          fixes: [{ id: 'record', label: `Use ${pct(out)}`, next, effect: outcomeOfFix(d, next) }],
        });
      }
      let level = gap > 1.1 ? 2 : 1;
      if (flips(d, next)) level = 2;
      if (how === 'guess') level = 1;
      return flag(level, `You expect to beat the record of people like you`, {
        pair: [['You', claim.p], ['Others', out]],
        evidence: [
          `You gave ${list(claim.labels)} ${pct(claim.p)}.`,
          `You think ${said} in 100 similar people got there${how === 'guess' ? ', though that is a guess' : ''}.`,
        ],
        why: 'Some people do beat the record. Most who expected to did not. Start from the record and move away from it only for reasons you can name.',
        ask: 'What do you have that most of those people lacked?',
        fixes: [
          { id: 'half', label: `Meet halfway, ${pct((claim.p + out) / 2)}`, next: half, effect: outcomeOfFix(d, half) },
          { id: 'record', label: `Use the record, ${pct(out)}`, next, effect: outcomeOfFix(d, next) },
        ],
      });
    },
  },
  {
    id: 'steps', name: 'Conjunction error',
    about: 'A plan with several steps feels as likely as its weakest step. It is less likely than that.',
    run(d, { bet, claim }) {
      if (!bet) return null;
      const steps = (read(d, 'steps', bet) || []).filter(s => s.p !== '' && s.p != null);
      if (steps.length < 2) return null;
      const ps = steps.map(s => s.p / 100);
      const all = ps.reduce((a, b) => a * b, 1), weakest = Math.min(...ps);
      const chain = steps.map(s => pct(s.p / 100)).join(' × ');
      const next = move(d, bet, claim.ids, all);
      const fixes = [{ id: 'chain', label: `Use ${pct(all)}`, next, effect: outcomeOfFix(d, next) }];
      const evidence = [`You gave ${list(claim.labels)} ${pct(claim.p)}.`, `The ${steps.length} things that must all go right come to ${chain} = ${pct(all)} if they are unrelated.`];
      if (claim.p > weakest + 0.02) {
        return flag(3, 'The whole plan is rated safer than its weakest step', {
          pair: [['Whole plan', claim.p], ['Weakest step', weakest], ['All steps', all]],
          evidence: [...evidence, `The weakest step alone is ${pct(weakest)}, so the whole cannot be above that.`],
          why: 'If every step is needed, the chance of all of them can never be higher than the chance of the least likely one. One of these numbers has to change.',
          ask: 'Is the weakest step really needed, or is there a way around it?', fixes,
        });
      }
      if (claim.p > all + 0.1) {
        return flag(flips(d, next) ? 2 : 1, 'Your steps multiply to less than your total', {
          pair: [['Whole plan', claim.p], ['All steps', all]],
          evidence,
          why: 'Your total can still be right if the steps rise and fall together, so that success at one makes the next more likely. If they are separate hurdles, the lower number is the honest one.',
          ask: 'If the first step works, does that make the others much easier?', fixes,
        });
      }
      return clear(`Your steps multiply to ${pct(all)}, in line with the ${pct(claim.p)} you gave.`);
    },
  },
  {
    id: 'sunk', name: 'Sunk cost',
    about: 'Money and time already spent are gone under every option, yet they pull people towards carrying on.',
    run(d, { lean, rival }) {
      if (!lean) return null;
      const put = read(d, 'invested', lean), fresh = read(d, 'fresh', lean);
      if (!put) return null;
      if (put === 'none') return clear(`You have put nothing into ${lean.name} yet, so nothing is pulling you to carry on.`);
      if (!fresh) return null;
      if (fresh === 'yes') return clear(`You would pick ${lean.name} even starting from zero.`);
      const evidence = [`You lean towards ${lean.name}.`, `You have already put ${put === 'lot' ? 'a lot' : 'something'} into it.`, fresh === 'no' ? 'Starting from zero today, you would not choose it.' : 'Starting from zero today, you are not sure you would choose it.'];
      return flag(fresh === 'no' ? 3 : 1, fresh === 'no' ? 'You are choosing something you would not choose' : 'What you have already spent may be steering this', {
        versus: [['Now', lean.name], ['From zero', fresh === 'no' ? 'not this' : 'not sure']],
        evidence,
        why: 'What you spent is spent whichever way you go. The only difference between the options is what happens from here.',
        ask: rival ? `If someone handed you both today, untouched, why would ${lean.name} beat ${rival.name}?` : 'What does it offer from today onwards?',
      });
    },
  },
  {
    id: 'usual', name: 'Status quo bias',
    about: 'The current state of things gets chosen more often than it would if it were just another option.',
    run(d, { lean, usual, rival }) {
      if (!usual) return null;
      if (lean && lean.id !== usual.id) return clear(`You are not leaning towards leaving things as they are.`);
      const other = lean ? rival : rank(d).filter(s => s.id !== usual.id).map(s => d.options.find(o => o.id === s.id))[0];
      if (!other) return null;
      const swap = read(d, 'swap', other);
      if (!swap) return null;
      if (swap === 'yes') return clear(`You would move from ${other.name} to ${usual.name}, so it is not just habit.`);
      return flag(swap === 'no' && lean ? 2 : 1, `${usual.name} may be winning because it is already yours`, {
        versus: [['You keep', usual.name], ['If you had the other', other.name]],
        evidence: [lean ? `You lean towards ${usual.name}, which is how things are now.` : `${usual.name} is how things are now.`, swap === 'no' ? `If you already had ${other.name}, you would not give it up for ${usual.name}.` : `If you already had ${other.name}, you are not sure you would switch back.`],
        why: 'If you would not swap in either direction, it is the position you like, not the option. The cost and hassle of moving can be a fair reason to stay. Put a number on that cost and see if it is big enough.',
        ask: `What exactly would moving to ${other.name} cost, and does it last?`,
      });
    },
  },
  {
    id: 'default-priced', name: 'Uncounted cost of doing nothing',
    about: 'Doing nothing is usually written down as a fixed point, though it can also go well or badly.',
    run(d, { usual }) {
      if (!usual) return null;
      const s = stats(usual);
      if (!s) return null;
      if (s.outcomes.length > 1) return clear(`You gave ${usual.name} its own odds.`);
      const flip = flipPoints(d).find(f => f.kind === 'value' && f.optionId === usual.id);
      return flag(1, `${usual.name} is written down as if it were certain`, {
        evidence: [`${usual.name} has one outcome, ${q(s.outcomes[0].label)}, at 100%.`, ...(flip ? [`The answer changes if it is really worth {v:${flip.at}} and not {v:${flip.now}}.`] : [])],
        why: 'Staying put is a bet too. Things can drift, improve or be taken away while you wait.',
        ask: 'A year from now, having done nothing, what are the good version and the bad version?',
        go: 'odds',
      });
    },
  },
  {
    id: 'downside', name: 'Missing downside',
    about: 'An option with nothing listed against it has usually not been looked at hard enough.',
    run(d, { lean, bet }) {
      const o = lean || bet;
      if (!o || o.id === d.usual) return null;
      const s = stats(o);
      if (!s) return null;
      if (s.pLoss > 0) return clear(`You wrote down how ${o.name} could leave you worse off.`);
      return flag(s.outcomes.length < 2 ? 2 : 1, `Nothing you listed for ${o.name} is worse than today`, {
        evidence: [`Its worst listed outcome is ${q(s.worst.label)}, at {v:${s.worst.v}}.`],
        why: 'Every option that changes something can go wrong. If the bad version is missing, the average for this option is too high.',
        ask: `It is a year later and choosing ${o.name} was a mistake. What happened?`,
        go: 'odds',
      });
    },
  },
  {
    id: 'too-clean', name: 'Affect heuristic',
    about: 'When people like something, they tend to rate it as both more rewarding and less risky.',
    run(d, { lean }) {
      if (!lean || lean.id === d.usual) return null;
      const L = stats(lean), rest = rank(d).filter(s => s.id !== lean.id);
      if (!L || !rest.length) return null;
      const highest = rest.every(s => L.best.v > s.best.v), safest = rest.every(s => L.pLoss < s.pLoss);
      if (!(highest && safest)) return clear('Your favourite carries a real trade-off against the others.');
      if (lean.source === 'counted') return clear('Your favourite looks best on every side, and its odds come from real cases.');
      return flag(1, 'Your favourite has both the biggest upside and the smallest risk', {
        evidence: [`${lean.name} has the best possible result, {v:${L.best.v}}.`, `It also has the lowest chance of leaving you worse off, ${pct(L.pLoss)}.`, `Those odds are ${lean.source === 'informed' ? 'second-hand' : 'your feel for it'}.`],
        why: 'Upside and risk usually travel together. When one option wins on both, either you found a bargain or liking it has coloured the numbers.',
        ask: 'Who thinks this option is a bad idea, and what do they see?',
      });
    },
  },
  {
    id: 'loss', name: 'Loss aversion',
    about: 'A loss tends to weigh about twice as much as a gain of the same size.',
    run(d, { lean }) {
      if (!lean || rank(d).length < 2) return null;
      const w = impliedLossWeight(d, lean.id), best = winner(d);
      if (w.ahead) return clear('Your lean and your numbers point the same way.');
      const L = stats(lean);
      if (!L || w.k === Infinity) return null; // covered by "Lean against the numbers"
      const k = Math.round(w.k * 10) / 10;
      return flag(k > 2.1 ? 2 : 1, k > 2.1 ? 'Your lean needs losses to count for more than most people’s do' : 'Fear of losing explains the gap between your lean and your numbers', {
        versus: [['Your gut', lean.name], ['Your numbers', best.name]],
        evidence: [`${best.name} is ahead on average, {v:${best.ev}} to {v:${L.ev}}.`, `${lean.name} only wins if a loss counts at least ${k} times as much as an equal gain.`, 'Across 150 studies the average is close to 2.'],
        why: d.unit === 'money'
          ? 'Playing safe is sensible when a loss would really hurt your life. It is expensive when the loss is one you could absorb.'
          : 'You scored each outcome by how good or bad it would be, so the pain of losing should already be in the score. Counting it again tips the scale twice.',
        ask: 'Would this loss still matter to you in five years?',
      });
    },
  },
  {
    id: 'against', name: 'Lean against the numbers',
    about: 'Your gut and your own estimates disagree. One of them knows something the other does not.',
    run(d, { lean }) {
      if (!lean || rank(d).length < 2) return null;
      const w = impliedLossWeight(d, lean.id);
      if (w.ahead) return clear('Your first instinct is also what your numbers favour.');
      if (w.k !== Infinity) return null; // covered by "Loss aversion"
      const best = winner(d), L = stats(lean);
      if (!L) return null;
      const share = robustness(d)[lean.id];
      return flag(share < 0.15 ? 2 : 1, 'Your gut and your numbers disagree', {
        versus: [['Your gut', lean.name], ['Your numbers', best.name]],
        evidence: [`You leaned towards ${lean.name} before you did any numbers.`, `Your numbers put ${best.name} ahead, {v:${best.ev}} to {v:${L.ev}}.`, `Caution doesn’t explain it, because ${lean.name} isn’t the safer choice.`],
        why: 'Either something you care about is missing from the list of outcomes, or you want this for a reason you would rather not weigh. Both are worth saying out loud.',
        ask: `What does ${lean.name} give you that none of its outcomes mention?`,
        go: 'odds',
      });
    },
  },
  {
    id: 'sure', name: 'Overconfidence',
    about: 'People feel surer of a choice than their own estimates can support.',
    run(d, { lean }) {
      if (!lean || rank(d).length < 2 || d.sure == null) return null;
      const share = robustness(d)[lean.id] ?? 0, gap = d.sure / 100 - share;
      if (gap < 0.15) return clear(`You said ${d.sure}% sure, and your numbers can carry that.`);
      return flag(gap > 0.3 ? 2 : 1, 'You are surer than your numbers are', {
        pair: [['How sure you feel', d.sure / 100], ['What your odds support', share]],
        evidence: [`You said you were ${d.sure}% sure of ${lean.name}.`, `Allowing for how rough your odds are, it comes out best ${pct(share)} of the time.`],
        why: 'The feeling of being sure comes from how neat the story is. How often you would be right depends on how good the evidence is.',
        ask: 'What would you check first if you were only half as sure?',
      });
    },
  },
  {
    id: 'evidence', name: 'Confirmation bias',
    about: 'People look for reasons they are right and stop before finding reasons they are wrong.',
    run(d, { lean }) {
      if (!lean) return null;
      const f = read(d, 'factsFor', lean), a = read(d, 'factsAgainst', lean), mind = read(d, 'mind', lean);
      if (f == null || a == null || !mind) return null;
      const lopsided = f >= 3 && a * 3 <= f;
      if (!lopsided && mind === 'yes') return clear('You have looked at both sides and know what would change your mind.');
      return flag(lopsided && mind === 'no' ? 2 : 1, lopsided ? `Your facts nearly all favour ${lean.name}` : 'Nothing you can think of would change your mind', {
        evidence: [`Facts for ${lean.name}: ${f}. Facts against: ${a}.`, mind === 'no' ? 'You could not name a fact that would change your mind.' : 'You can name a fact that would change your mind.'],
        why: 'A lopsided pile can mean the case is strong, or that the search was. The difference is whether you went looking for the other side.',
        ask: `Spend 20 minutes looking only for reasons ${lean.name} is wrong. What is the best one?`,
      });
    },
  },
  {
    id: 'frame', name: 'Narrow framing',
    about: 'A yes-or-no question hides the other things you could do.',
    run(d) {
      const v = read(d, 'vanish');
      if (!v) return null;
      if (v === 'unlisted') {
        return flag(2, 'You have another option that is not on the list', {
          evidence: ['If everything here disappeared, you know what you would do.', 'It is not one of the options you are comparing.'],
          why: 'A plan you would really turn to deserves the same treatment as the rest. It may beat them.',
          ask: 'What is it, and what are its odds?', go: 'choice',
        });
      }
      if (d.options.length <= 2 && d.usual) {
        return flag(1, 'This is a yes-or-no question', {
          evidence: [`You are comparing ${d.options.map(o => o.name).join(' and ')}, and one of them is how things are now.`],
          why: 'A choice between one new thing and nothing makes it hard to see what else the same time or money could do.',
          ask: 'What is a smaller, cheaper or later version of the same idea?', go: 'choice',
        });
      }
      return clear(`You are comparing ${d.options.length} options and have nothing better in reserve.`);
    },
  },
  {
    id: 'friend', name: 'Too close to it',
    about: 'People reason more wisely about someone else’s problem than about their own.',
    run(d, { lean }) {
      const f = read(d, 'friend');
      if (!f || !lean) return null;
      if (f === lean.id) return clear('You would tell a friend to do the same thing.');
      return flag(2, 'You would tell a friend to do something else', {
        versus: [['You', lean.name], ['Your friend', optName(d, f)]],
        evidence: [`You lean towards ${lean.name}.`, `You would tell a friend in your place to choose ${optName(d, f)}.`],
        why: 'The facts are the same for both of you. What differs is the fear, pride or obligation that only you feel.',
        ask: 'What do you know about yourself that makes your friend’s answer wrong for you?',
      });
    },
  },
  {
    id: 'later', name: 'Present bias',
    about: 'Rewards that arrive now get picked over larger ones that arrive later.',
    run(d, { lean }) {
      const soon = read(d, 'soon'), later = read(d, 'later');
      if (!lean || !soon || !later) return null;
      if (soon !== lean.id || later === lean.id || later === 'same') return clear('You are not trading the long run for a quick reward.');
      return flag(winner(d).id === lean.id ? 1 : 2, 'You lean towards the one that feels good first', {
        versus: [['In a month', lean.name], ['In five years', optName(d, later)]],
        evidence: [`${lean.name} feels best in the next month.`, `You think ${optName(d, later)} looks best in five years.`],
        why: 'The near reward is vivid and the far one is not. That says nothing about their size.',
        ask: 'If both rewards arrived on the same day, which would you take?',
      });
    },
  },
  {
    id: 'pusher', name: 'Advice with a stake in it',
    about: 'Advisers who gain from your choice shade their advice, often without noticing.',
    run(d, { lean }) {
      if (!lean) return null;
      const a = read(d, 'pusher', lean);
      if (!a) return null;
      if (a !== 'gains') return clear(a === 'none' ? 'Nobody is pushing you.' : 'The people advising you gain nothing from your choice.');
      return flag(lean.source === 'informed' ? 2 : 1, `Someone who gains from ${lean.name} is pushing it`, {
        evidence: ['You said a person pushing this choice has something to gain.', ...(lean.source === 'informed' ? [`Your odds for ${lean.name} came from other people.`] : [])],
        why: 'They may be right. But their confidence is not evidence, and any number that came from them needs a second source.',
        ask: 'Which of your numbers would you change if they had stayed silent?',
      });
    },
  },
  {
    id: 'clock', name: 'Borrowed urgency',
    about: 'A deadline set by someone who gains from it is a sales tool.',
    run(d) {
      const c = read(d, 'clock');
      if (!c) return null;
      if (c !== 'pusher') return clear('No one is rushing you for their own benefit.');
      return flag(d.reversible === 'no' ? 2 : 1, 'The person who set the deadline gains if you hurry', {
        evidence: ['The deadline comes from someone who benefits from a quick yes.', ...(d.reversible === 'no' ? ['You cannot undo this choice.'] : [])],
        why: 'Pressure shortens the search for problems. If an offer cannot survive a few more days, that tells you something about the offer.',
        ask: 'What happens if you ask for one more week?',
      });
    },
  },
  {
    id: 'state', name: 'Carried-over mood',
    about: 'Anger, fear and excitement from elsewhere leak into choices they have nothing to do with.',
    run(d) {
      const s = read(d, 'state');
      if (!s) return null;
      if (s === 'calm') return clear('You answered this in a calm state.');
      const lean = { excited: 'Excitement makes risks look smaller.', anxious: 'Anxiety makes risks look bigger.', angry: 'Anger makes people surer and quicker to take risks.', low: 'A low mood makes good outcomes look less likely.' }[s];
      return flag(d.reversible === 'no' ? 2 : 1, `You are deciding while ${s === 'low' ? 'feeling low' : s}`, {
        evidence: [`You said you feel ${s} right now.`, ...(d.reversible === 'no' ? ['You cannot undo this choice.'] : [])],
        why: `${lean} The mood will pass before the consequences do.`,
        ask: 'Come back tomorrow and answer the odds again without looking. Do they match?',
      });
    },
  },
  {
    id: 'fifty', name: 'Fifty-fifty as “no idea”',
    about: 'People often say 50% when they mean they do not know.',
    run(d, { bet }) {
      if (!bet) return null;
      const s = stats(bet);
      if (s.outcomes.length !== 2 || Math.abs(s.outcomes[0].p - 0.5) > 1e-6) return clear('Your odds are more specific than a coin flip.');
      if (bet.source === 'counted') return clear('Your even odds come from real cases.');
      return flag(1, `Your odds for ${bet.name} are an exact coin flip`, {
        evidence: [`${s.outcomes.map(x => q(x.label)).join(' and ')} are both at 50%.`],
        why: 'Sometimes that is the true chance. More often it stands for “I have not looked”.',
        ask: 'Would you rather bet on this going well, or on a coin landing heads? If you have a preference, it is not 50%.',
        go: 'odds',
      });
    },
  },
  {
    id: 'history', name: 'Your own track record',
    about: 'How your past odds compared with what happened.',
    run(d, { bet, claim }, personal) {
      if (!personal || !bet) return null;
      const { a, n, from } = personal;
      const src = from === 'forecasts' ? 'settled forecasts' : 'warm-up answers';
      if (a > 0.8 && a < 1.25) return clear(`Your ${n} ${src} have been well judged, so your odds stand as they are.`);
      const fixed = adjust(claim.p, a);
      const next = move(d, bet, claim.ids, fixed);
      const flipped = flips(d, next);
      if (Math.abs(fixed - claim.p) < 0.03) return clear('Your past record would barely move these odds.');
      return flag(flipped && from === 'forecasts' ? 2 : 1, a < 1 ? 'Your past odds have been too extreme' : 'Your past odds have been too timid', {
        pair: [['You say', claim.p], ['Your record says', fixed]],
        evidence: [`Based on ${n} ${src}.`, `When you say ${pct(claim.p)}, your record suggests about ${pct(fixed)}.`],
        why: from === 'forecasts' ? 'This is the best evidence there is about your odds, because it comes from you.' : 'General-knowledge questions are only a rough guide to how you judge your own life. Treat this as a hint.',
        ask: 'Is this a subject you know better than the ones you got wrong?',
        fixes: [{ id: 'history', label: `Use ${pct(fixed)}`, next, effect: outcomeOfFix(d, next) }],
      });
    },
  },
];

export const CHECK_INFO = CHECKS.map(({ id, name, about }) => ({ id, name, about }));

export function audit(d, personal = null) {
  if (rank(d).length < 2) return { results: [], open: [], clear: [], skipped: CHECK_INFO, settled: [] };
  const who = people(d), done = d.resolved || {};
  const results = [], skipped = [];
  for (const c of CHECKS) {
    const r = c.run(d, who, personal);
    if (r) results.push({ id: c.id, name: c.name, about: c.about, fixes: [], ...r });
    else skipped.push({ id: c.id, name: c.name, about: c.about });
  }
  // Setting a flag aside holds only while it is no more serious than when you did it.
  const isDone = r => done[r.id] && r.level <= done[r.id].level;
  const weigh = r => r.level * 10 + (r.fixes.some(f => flips(d, f.next)) ? 5 : 0);
  const flags = results.filter(r => r.level > 0).sort((a, b) => weigh(b) - weigh(a));
  return {
    results, skipped,
    open: flags.filter(r => !isDone(r)),
    settled: flags.filter(isDone),
    clear: results.filter(r => r.level === 0),
  };
}

// Not a bias, but it overrides the averages: a bet you cannot come back from.
export function ruin(d) {
  const { bet } = people(d);
  if (!bet || read(d, 'recover', bet) !== 'no') return null;
  const s = stats(bet);
  if (s.worst.v >= 0) return null;
  return { optionId: bet.id, name: bet.name, label: s.worst.label, p: s.worst.p };
}

export function questions(d) {
  const { lean, usual, bet, rival, claim } = people(d);
  const qs = [];
  const opts = d.options.map(o => [o.id, o.name]);
  const same = [['same', 'No real difference']];
  if (bet) {
    qs.push({ key: answerKey('outside', bet), type: 'outside', how: answerKey('outsideHow', bet), needs: 1,
      ask: `Picture 100 people in a position like yours who chose something like ${q(bet.name)}. How many ended up with ${list(claim.labels)}?` });
    qs.push({ key: answerKey('steps', bet), type: 'steps', ask: `What has to go right for ${q(bet.name)} to lead to ${list(claim.labels)}?`,
      hint: 'List the separate things that all need to happen, and how likely each one is. Two to five is plenty.' });
    const w = stats(bet).worst;
    if (w.v < 0) qs.push({ key: answerKey('recover', bet), type: 'pick', ask: `If ${q(w.label)} happens, could you recover?`,
      options: [['yes', 'Yes, within a year'], ['slow', 'Yes, but it would take years'], ['no', 'No, not really']] });
  }
  if (lean) {
    qs.push({ key: answerKey('invested', lean), type: 'pick', ask: `How much time, money or reputation have you already put into ${q(lean.name)}?`,
      options: [['none', 'Nothing yet'], ['some', 'Some'], ['lot', 'A lot']] });
    if (['some', 'lot'].includes(read(d, 'invested', lean))) {
      qs.push({ key: answerKey('fresh', lean), type: 'pick', child: true, ask: 'Suppose you had put in nothing and were starting from zero today. Would you still choose it?',
        options: [['yes', 'Yes'], ['unsure', 'Not sure'], ['no', 'No']] });
    }
  }
  if (usual && (!lean || lean.id === usual.id)) {
    const other = lean ? rival : d.options.find(o => o.id === rank(d).find(s => s.id !== usual.id)?.id);
    if (other) qs.push({ key: answerKey('swap', other), type: 'pick', ask: `Imagine you already had ${q(other.name)}. Would you give it up to get ${q(usual.name)}?`,
      options: [['yes', 'Yes, I’d switch'], ['unsure', 'Not sure'], ['no', 'No, I’d keep it']] });
  }
  if (lean) {
    qs.push({ key: answerKey('factsFor', lean), type: 'facts', against: answerKey('factsAgainst', lean),
      ask: `Count the solid facts you have found about ${q(lean.name)}.`, hint: 'Things you checked or saw, not feelings.' });
    qs.push({ key: answerKey('mind', lean), type: 'pick', ask: `Can you name one fact that, if it turned out true, would make you drop ${q(lean.name)}?`,
      options: [['yes', 'Yes'], ['no', 'Nothing comes to mind']] });
  }
  qs.push({ key: 'friend', type: 'pick', ask: 'A good friend is in your exact position, with the same numbers. What do you tell them to choose?', options: opts });
  qs.push({ key: 'soon', type: 'pick', ask: 'Which one will feel best a month from now?', options: [...opts, ...same] });
  qs.push({ key: 'later', type: 'pick', ask: 'Which one will look best five years from now?', options: [...opts, ...same] });
  qs.push({ key: 'vanish', type: 'pick', ask: 'If every option on this list disappeared tonight, would you know what to do instead?',
    options: [['nothing', 'No idea'], ['listed', 'Only a version of these'], ['unlisted', 'Yes, something not listed']] });
  if (lean) qs.push({ key: answerKey('pusher', lean), type: 'pick', ask: `Is anyone encouraging you towards ${q(lean.name)}?`,
    options: [['none', 'No one'], ['neutral', 'Yes, with nothing to gain'], ['gains', 'Yes, and they’d gain from it']] });
  qs.push({ key: 'clock', type: 'pick', ask: 'Who set the deadline for this choice?',
    options: [['none', 'There isn’t one'], ['me', 'I did'], ['event', 'Events outside anyone’s control'], ['pusher', 'Someone who gains if I hurry']] });
  qs.push({ key: 'state', type: 'pick', ask: 'How do you feel right now?',
    options: [['calm', 'Calm'], ['excited', 'Excited'], ['anxious', 'Anxious'], ['angry', 'Angry'], ['low', 'Low']] });
  return qs;
}
export function answered(d, item) {
  const a = d.answers[item.key];
  if (item.type === 'steps') return (a || []).filter(s => s.p !== '' && s.p != null).length >= 2;
  if (item.type === 'facts') return a != null && d.answers[item.against] != null;
  return a != null && a !== '';
}

// The headline of the audit: who is ahead, and how firmly.
export function verdict(d) {
  const r = rank(d);
  if (r.length < 2) return null;
  const shares = robustness(d), share = shares[r[0].id];
  const strength = share >= 0.85 ? 'clear' : share >= 0.65 ? 'lean' : 'close';
  return { first: r[0], second: r[1], share, shares, strength, ranked: r };
}

// One next step, chosen by a fixed order of priority.
export function nextStep(d, a, v, know) {
  const { bet } = people(d);
  const danger = ruin(d);
  const first = a.open[0];
  if (first && first.level === 3) return { title: 'Settle the contradiction first', text: first.id === 'sunk'
    ? 'You lean towards something you say you would not pick today. Take what you have already spent out of it, then ask yourself which option you want.'
    : 'Two of your numbers can’t both be true. Until you change one of them, the result above rests on odds you don’t believe yourself.' };
  if (danger && v.first.id === danger.optionId) return { title: 'Shrink the bet before you take it', text: `${danger.name} is ahead on average, but you said you couldn’t recover from ${q(danger.label)}, and you put that at ${pct(danger.p)}. An average is no help if you only get one try. Look for a smaller version, a fallback or a partner to share the loss.` };
  const mood = a.open.find(r => r.id === 'state');
  if (mood && mood.level === 2) return { title: 'Sleep on it', text: 'You can’t undo this one and you aren’t calm. Come back tomorrow, redo the odds without looking at today’s, and compare.' };
  const flipping = a.open.find(r => r.fixes.some(f => flips(d, f.next)));
  if (flipping) return { title: `Look hard at “${flipping.name.toLowerCase()}”`, text: 'Accepting that correction changes which option wins, so it matters more than everything else on this page.' };
  if (v.strength === 'close') {
    const k = know[0];
    if (k && k.worth > 0) return { title: `Find out more about ${k.option}`, text: `The options are too close to separate with odds this rough. Learning how ${k.option} would turn out is worth more than thinking harder. Look for a cheap trial, a week’s test, or three people who have done it.` };
    return { title: 'Pick either one', text: 'They are too close to separate, and more information wouldn’t change much. Choose the one that’s easier to undo.' };
  }
  if (first && first.level === 2) return { title: `Answer one question first`, text: first.ask };
  if (d.reversible === 'easy') return { title: 'Go, and check early', text: `${v.first.name} is ahead and you can undo it. More analysis is likely to cost more than being wrong. Write down what you expect, and set an early date to check.` };
  return { title: 'Write down what you expect, then commit', text: `${v.first.name} is ahead and holds up when your numbers are shaken. Record it below so that later you can tell a good call from a lucky one.` };
}
