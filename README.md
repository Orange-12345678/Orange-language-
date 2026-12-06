# Orange

**Website:** https://orange-12345678.github.io/Orange-language-/ (download Orange Studio, or try it in your browser)

Two friendly programming languages and an app to write them in:

- **Orange**: the simple language. `end` closes every block (except items), `claim` / `reason` is if / else, and `Write(...)` shows a message. Files end in `.orange`.
- **Orange+**: every Orange keyword plus all of Python. Files end in `.orangeplus`.
- **Orange Studio**: the app (Mac, Windows, Linux, and a web version) where both run.

```orange
function double(n)
  return n * 2
end
Write(double(4))
```

## Try it

- **In the browser:** the website's "Try it in your browser", or open `docs/studio/index.html` after building.
- **Command line (Node 20+):** `npm run run -- examples/hello.orange`
- **Orange+ on the command line (Node 20+ and Python 3):** `npm run run-plus -- my-program.orangeplus`
- **Tests:** `npm test`
- **Build everything (app page and website):** `npm run build`
- **Working with a friend?** Read `CONTRIBUTING.md`.

## The parts

| Folder | What it is |
| --- | --- |
| `src/` | The Orange language itself, the Orange+ translator, help, lessons and Ask Orange (details below). |
| `app/` | **Orange Studio**. `src/` has its layout (`app.html`), look (`app.css`) and logic (`app.js`); `python/` has the Python side of Orange+ (keywords, the pygame-style game layer, and the terminal runner). `node app/build.mjs` makes one page: `app/dist/index.html`. |
| `desktop/` | The desktop app: a window that shows Orange Studio, with Python included so it works offline (Electron). |
| `website/` | The download page. `node website/build.mjs` writes the website into `docs/`. |
| `docs/` | The published website (built, don't edit by hand). GitHub Pages serves it. |
| `.github/workflows/release.yml` | Builds the Mac, Windows and Linux apps and the language zips on GitHub, and publishes them as a release. |
| `playground/` | The original one-page Orange playground (its editor helpers are reused by the app). |
| `examples/`, `test/` | Example programs and the tests. |

## Making a new release (the downloads)

1. Change the version in `package.json` and `desktop/package.json` (for example `0.6.0`).
2. Run `npm test` and `npm run build`, then commit and push.
3. Push a tag: `git tag v0.6.0` then `git push origin v0.6.0`.
4. GitHub builds the apps (about 15 minutes; watch the **Actions** tab) and publishes them on the **Releases** page. The website's download buttons always point to the newest release.

## How a program runs

```
your code ──► lexer ──► parser ──► interpreter ──► output / screen / page
              words     a tree     does the work
```

| File | Its one job |
| --- | --- |
| `src/keywords.js` | **The list of every reserved word.** Rename a keyword here. |
| `src/lexer.js` | Cuts text into pieces (words, numbers, text, symbols). |
| `src/parser.js` | Checks the grammar and builds a tree. Syntax errors come from here. |
| `src/interpreter.js` | Walks the tree and runs it. Runtime errors come from here. Can pause for `Wait` / `forever`. |
| `src/natives.js` | Built-in tools: `math`, `Draw`, `key`, `sound`, `page`, `button` ... |
| `src/values.js` | How values are shown (`Write`) and compared. |
| `src/docs.js` | One plain-language line + example for every keyword. Drives help and autocomplete. |
| `src/help.js` | Turns an error into "what happened / how to fix it / an example". |
| `src/assistant.js` | The built-in "Ask Orange" helper. Plain rules, no outside AI: it reads the question and your code and answers from the docs, lessons and error explanations. |
| `src/colors.js` | The colour names Orange accepts. |
| `src/lessons.js` | The 10 Learn lessons (each is tested to really run). |
| `src/index.js` | Public API: `run`, `start`, `runAsync`. |
| `src/cli.js` | The command line runner. |
| `src/pyorange.js` | Orange+: turns Orange keywords into Python, keeping line numbers the same. |
| `src/cli-plus.js` | The Orange+ command line runner (uses `app/python/cli_runner.py`). |
| `examples/` | Example programs. A `.out` file next to one is the exact output it must print. |

The interpreter never touches the screen itself. It talks to a **host** (`opts.host`): the playground
provides one with a real canvas, keyboard, mouse, sound and page; tests provide a fake one.

## Add a new keyword (the usual recipe)

1. `src/keywords.js`: add `myword: 'MYWORD'`.
2. Statement (like `Wait`)? Add a case in `parser.js` and in `interpreter.js` `exec`.
   Tool you call (like `touching(a, b)`)? Add it in `natives.js` and put its token name in `SERVICE_TOKENS` in `parser.js`.
3. `src/docs.js`: add its summary, snippet and example. A test fails until you do, so nothing is forgotten.
4. Add tests in `test/`, run `node --test`, then `node playground/build.js`.

## Rules that are decided

- Tests must be real `true` / `false` (`claim x`, with a number, is an error). `=` makes a variable, `==` compares.
- Lists start at spot 0. `+` joins text with anything.
- `Wait` and `forever` work only in the main script (not in functions, `when` or `important;( )`).
- Page text is always plain text, links must be `http(s)` or `#`, styles are on a safe list.

## Ideas for later

Sprites and images, sounds from files, saving data, modules (`use "file"`), then 3D (see below).
