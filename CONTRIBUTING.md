# Working on Orange together

Welcome! You can build on Orange without installing anything except Node.js (version 20 or newer, from nodejs.org).

## 1. Just try it

Open `orange-playground.html` (or `playground/index.html`) in any browser. Left is your code, right is the output. No internet or install needed (it uses fallback fonts offline).

## 2. Change the language

```
npm test           # runs every test; they should all pass
npm run build      # rebuilds the playground and studio/Orange_Studio.html
npm run dev        # rebuilds automatically every time you save a file
npm run run -- examples/hello.orange   # runs a program in the terminal
```

Edit files in `src/`, run `npm run build`, then refresh the browser. Everything is plain JavaScript with no packages to install.

Read `README.md` first: it has a map of what each file does. The most common job is adding a keyword, and README has a 4-step recipe for it. Because `docs.js` is checked by the tests, you cannot forget to document a new keyword.

## The studio file

`studio/Orange_Studio.html` is built from `studio/studio-base.html`. To change the studio itself
(Team, sprite editor, pygame layer...), edit `studio-base.html`; for Orange keywords on the Python side,
edit `src/pyorange.js` (the translator) and `studio/prelude.py` (the Python helpers). If you edit the built
file directly, copy your change into `studio-base.html` too, or the next build will undo it.

## Putting it online

The website is published from this repository by GitHub Pages, from the `docs/` folder
(Settings > Pages > Deploy from a branch > `main` / `/docs`).

1. Change the source: `src/` (the language), `playground/` (the Orange side), `studio/` (the studio and
   the Python side).
2. Run `npm test`, then `npm run build`. The build writes the website (Orange Studio) into `docs/index.html`.
3. Commit and push, including `docs/`. The live site updates a minute or two later.

## 3. Good habits

- Add a test for every new thing (`test/` shows how). Run `npm test` before you share changes.
- Keep error messages friendly: say what went wrong **and** how to fix it (`src/help.js`).
- Keep Orange beginner-simple. When unsure, pick the version that is easier to read aloud.
- Do not use the playground for anything that talks to the network without asking the user first.

## 4. Sharing your changes

Easiest: send the changed files (or a zip) back. Better: put the folder on GitHub together
(`git init`, `git add .`, `git commit -m "my change"`) and each make a branch, so you never overwrite each other.

## Ideas to build next

- Sprites and pictures, sounds from files, saving data between visits
- Smarter "Ask Orange" answers (add rules in `src/assistant.js`)
- More lessons (`src/lessons.js`) and more examples (`examples/`, with a `.out` file for exact output)
- A way to share a program as a link
- 3D, once the 2D basics feel solid
