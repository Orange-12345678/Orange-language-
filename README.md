# Orange

**Try it online:** https://orange-12345678.github.io/Orange-language-/ (Orange Browser, with Orange Studio and the Orange Playground inside)


Orange is a small programming language made in JavaScript. It is meant to be simple to read:
`end` closes every block (except items, which stop by themselves), `claim` / `reason` is if / else, and `Write(...)` shows a message.

```orange
function double(n)
  return n * 2
end
Write(double(4))
```

## Try it

- **Playground:** open `playground/index.html` in a browser (left = code, right = output).
  It has Learn lessons, keyword suggestions, plain-English error help and an "Ask Orange" AI helper.
- **Command line (needs Node 20+):** `npm run run -- examples/hello.orange`
- **Tests:** `npm test`
- **Rebuild the playground after changing anything in `src/`:** `npm run build` (or `npm run dev` to rebuild on every save)
- **Orange Studio (Orange + Python in one page):** `npm run build`, then open `studio/Orange_Studio.html`.
- **Working with a friend?** Read `CONTRIBUTING.md`.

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
| `src/pyorange.js` | Orange Python: turns Orange keywords into Python for the studio's Python side, keeping line numbers the same. |
| `studio/` | Orange Studio. `studio-base.html` is the team's studio page; `build-studio.mjs` adds the latest playground, the translator (`src/pyorange.js`), the Python helpers (`studio/prelude.py`) and the layout, and writes `Orange_Studio.html`. |
| `browser/` | Orange Browser, the website: `index.html` (layout), `style.css` (design), `script.js` (tabs, search, navigation, bookmarks, history). `npm run build` puts it in `docs/` with the studio and playground. |
| `playground/` | The browser app. `build.js` bundles everything into one `index.html`. |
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
