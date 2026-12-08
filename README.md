# Orange

**Website:** https://orange-12345678.github.io/Orange-language-/ (downloads and free lessons)

**Install** (puts the `orange` command on your computer; no Node.js needed):

- Mac and Linux: `curl -fsSL https://orange-12345678.github.io/Orange-language-/install.sh | sh`
- Windows (PowerShell): `irm https://orange-12345678.github.io/Orange-language-/install.ps1 | iex`

Then write a program in any text editor and run it: `orange new hello`, `orange hello.orange`. Games and web pages open in a window. Orange+ (`.orangeplus`) uses Python 3 when it's installed.

Two friendly programming languages and an app to write them in:

- **Orange**: the simple language. `end` closes every block (except items), `claim` / `reason` is if / else, and `Write(...)` shows a message. Files end in `.orange`.
- **Orange+**: every Orange keyword plus all of Python. Files end in `.orangeplus`.
- **Orange Studio**: the app for making games (Mac, Windows, Linux, and in a web browser). Projects are folders with scripts, 3D models, animations, pictures and sounds; there are Script, Model and Animate sections, importing, Team coding with a friend, and Settings for the look.

```orange
function double(n)
  return n * 2
end
Write(double(4))
```

## Try it

- **In the browser:** the website's "Try it in your browser", or open `docs/studio/index.html` after building.
- **The `orange` command from this folder (Node 20+):** `node src/orange-cli.js examples/hello.orange` (also `.orangeplus` files, with Python 3)
- **Build the standalone `orange` program's file:** `npm install --no-save esbuild` then `npm run build:cli` (GitHub's build turns it into programs for each computer)
- **Tests:** `npm test`
- **Build everything (app page and website):** `npm run build`
- **Working with a friend?** Read `CONTRIBUTING.md`.

## The parts

| Folder | What it is |
| --- | --- |
| `src/` | The Orange language itself, the Orange+ translator, help, lessons and Ask Orange (details below). `orange-cli.js` is the `orange` command. |
| `app/` | The first Orange Studio page; the `orange` command uses it to open game windows. `python/` has the Python side of Orange+ (keywords, the pygame-style game layer, the terminal runner), which Orange Studio uses too. |
| `desktop/` | The desktop app: a window that shows Orange Studio, with Python included so it works offline (Electron). |
| `vscode/` | The Orange extension for VS Code (colours, hover help, suggestions, Run button). `node scripts/build-vscode.mjs` makes `vscode-dist/orange.vsix`. |
| `studio/` | Orange Studio: `src/app.js` (screens), `editor.js`, `runner.js` (runs Orange/Orange+), `engine3d.js` (the 3D engine and model loaders), `scene.js` (objects, animations, `find("Ship")` for code), `storage.js` (project folders), `team.js`. `node studio/build.mjs` makes `studio/dist/index.html` (needs esbuild). |
| `website/` | The download page and the install scripts (`install.sh`, `install.ps1`). `node website/build.mjs` writes the website into `docs/`. |
| `docs/` | The published website (built, don't edit by hand). GitHub Pages serves it. |
| `.github/workflows/release.yml` | Builds the `orange` program and Orange Studio for Mac, Windows and Linux on GitHub, tests them, signs the Mac files, and publishes them as a release. |
| `playground/` | The original one-page Orange playground (its editor helpers are reused by the app). |
| `examples/`, `test/` | Example programs and the tests. |

## Making a new release (the downloads)

1. Change the version in `package.json` and `desktop/package.json` (for example `0.6.0`).
2. Run `npm test` and `npm run build`, then commit and push.
3. Push a tag: `git tag v0.6.0` then `git push origin v0.6.0`.
4. GitHub builds the apps (about 15 minutes; watch the **Actions** tab) and publishes them on the **Releases** page. The website's download buttons and the install scripts always use the newest release.

**Mac signing:** without an Apple Developer account the Mac files get an "ad-hoc" signature, so a Mac asks people to allow Orange Studio once (System Settings > Privacy & Security > Open Anyway); the install command avoids that. With a paid Apple Developer account, add the secrets listed at the top of `release.yml` and the next release is signed and notarized by Apple, so Macs open it with no warning.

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
