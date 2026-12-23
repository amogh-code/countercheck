# Countercheck

Lay out a choice with its options and odds. Countercheck finds where your own answers disagree, shows which single number would change the result, and keeps score of whether you were right.

**Use it:** https://amogh-code.github.io/countercheck/

Built by Amogh Sai Krishnan. Part of [All my cool projects](https://amogh-code.github.io/).

## What makes it different

It never asks whether you are biased. It asks for the same judgement in different ways and compares the answers. You give a plan a 45% chance, then list the steps it depends on, and they multiply to 19%. Both numbers are yours, and they can't both be right.

- **19 checks**, each a fixed rule: planning fallacy, conjunction error, sunk cost, status quo bias, loss aversion, overconfidence and others.
- **Tipping points** for every chance and value.
- **A shake test** that redraws all your numbers 4,000 times, harder where they were only a feeling.
- **A track record** that fixes how well a decision was made before you know how it turned out, and learns how far your odds can be trusted.

There is no language model and no server. The page makes no network requests, and everything you type stays in your browser.

## Files

| File | What it does |
| --- | --- |
| `src/engine.js` | Averages, tipping points, the shake test, value of finding out |
| `src/checks.js` | The questions, the 19 checks, the verdict and the next step |
| `src/calibration.js` | Track record and personal correction |
| `src/data.js` | Published base rates, sources, examples, warm-up questions |
| `src/app.js`, `src/style.css` | The interface |
| `build.js` | Folds it all into `docs/index.html` |

## Work on it

    npm run build
    npm test
    PLAYWRIGHT=/path/to/node_modules node --test test/browser.test.js

Without `PLAYWRIGHT`, the browser test is skipped. GitHub Pages serves `docs/`, so build before you push.

The fonts are Besley and Atkinson Hyperlegible Next, under the SIL Open Font License (see `src/fonts/`).
