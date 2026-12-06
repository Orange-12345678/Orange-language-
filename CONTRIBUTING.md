# Working on Orange together

Welcome! You can build on Orange without installing anything except Node.js (version 20 or newer, from nodejs.org).

## 1. Just try it

Run `npm run build` and open `docs/studio/index.html` in any browser (or use the website). Left is your code, right is the output. Orange works offline; Orange+ downloads Python the first time you press Run.

## 2. Change the language

```
npm test           # runs every test; they should all pass
npm run build      # rebuilds Orange Studio (app/dist) and the website (docs/)
npm run dev        # rebuilds automatically every time you save a file
npm run run -- examples/hello.orange   # runs a program in the terminal
```

Edit files in `src/`, run `npm run build`, then refresh the browser. Everything is plain JavaScript with no packages to install.

Read `README.md` first: it has a map of what each file does. The most common job is adding a keyword, and README has a 4-step recipe for it. Because `docs.js` is checked by the tests, you cannot forget to document a new keyword.

## Orange Studio (the app)

The app's source is in `app/src/`: `app.html` (layout), `app.css` (look), `app.js` (what it does).
The Python side of Orange+ is in `app/python/` (`orange_prelude.py` = the Orange keywords in Python,
`pygame_shim.py` = pygame-style games). The translator from Orange keywords to Python is `src/pyorange.js`.
`npm run build` bundles it all into one page; the desktop app in `desktop/` shows that page.

## Putting it online

The website is published by GitHub Pages from the `docs/` folder
(Settings > Pages > Deploy from a branch > `main` / `/docs`).

1. Change the source: `src/` (the languages), `app/` (Orange Studio), `website/` (the download page).
2. Run `npm test`, then `npm run build`. The build writes the website into `docs/`.
3. Commit and push, including `docs/`. The live site updates a minute or two later.

The downloadable apps are built by GitHub when a version tag is pushed: see "Making a new release" in README.md.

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
