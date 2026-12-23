# Countercheck

Nine quick experiments you play on your own mind. Then bring a real choice and see where your own answers disagree.

**Play it:** https://amogh-code.github.io/countercheck/

![Two hundred lives, all betting on the same coin](docs/shots/coin.png)

Built by Amogh Sai Krishnan. Part of [All my cool projects](https://amogh-code.github.io/).

## The experiments

| Room | What happens |
| --- | --- |
| Try to be random | The page guesses your next key |
| This coin lands heads 6 times in 10 | You see 200 other lives that bet like you |
| Crack my rule | You find out whether your tests could ever have failed |
| One door hides a prize | Swap or stay, 300 times, with up to 20 doors |
| You tested positive | A crowd of 1,000 sorts itself |
| Seven steps, each works 9 times in 10 | 100 plans fall through seven gates |
| Tails, you lose ₹1,000 | A balance finds what a loss weighs for you |
| ₹1,000 today, or more in a month | The same month gets two prices |
| Find water | You choose when to stop drilling |

## The decision auditor

It never asks whether you are biased. It asks for the same judgement in different ways and compares the answers: 19 fixed checks, exact tipping points, and a shake test that redraws your numbers 4,000 times.

There is no language model and no server. Nothing you type is sent anywhere. The only thing the page fetches is one font from the home site.

## Files

| File | What it does |
| --- | --- |
| `src/lab.js` | The rules behind the nine experiments |
| `src/rooms.js` | The nine rooms: what you see and touch |
| `src/engine.js` | Averages, tipping points, the shake test, value of finding out |
| `src/checks.js` | The questions, the 19 checks, the verdict and the next step |
| `src/calibration.js` | Track record and personal correction |
| `src/data.js` | Published base rates, sources, examples, warm-up questions |
| `src/app.js`, `src/style.css` | The interface |
| `src/signature.js` | The dot, credit and home link shared by all the projects |
| `build.js` | Folds it all into `docs/play.html` |

## Work on it

    npm run build
    npm test
    PLAYWRIGHT=/path/to/node_modules node --test test/browser.test.js

Without `PLAYWRIGHT`, the browser test is skipped. GitHub Pages serves `docs/`, so build before you push.

The fonts are Besley and Atkinson Hyperlegible Next, under the SIL Open Font License (see `src/fonts/`).

## The start page

`index.html` is the start page: what this is, how to use it, then Start. The project itself is `play.html` beside it. The start page is written by [`start/make.mjs`](https://github.com/amogh-code/amogh-code.github.io/tree/main/start) in the home page repo, so change it there. Links with a `?` or `#` skip straight to `play.html`.
