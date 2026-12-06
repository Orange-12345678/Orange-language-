// Makes docs/: the Orange Browser website (GitHub Pages publishes this folder), ready for GitHub Pages (or any static web host).
//   index.html  the browser layout      style.css  colors and design
//   script.js   tabs, search, navigation, bookmarks, history
//   studio.html Orange Studio           playground.html  the Orange language on its own
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { KEYWORD_DOCS } from '../src/docs.js';
import { LESSONS } from '../src/lessons.js';

const root = new URL('../', import.meta.url);
const site = new URL('docs/', root);
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });

copyFileSync(new URL('browser/index.html', root), new URL('index.html', site));
copyFileSync(new URL('browser/style.css', root), new URL('style.css', site));

// script.js gets the Orange keywords and lessons so the browser's search can find them
const docs = Object.entries(KEYWORD_DOCS).map(([word, d]) => ({ word, summary: d.summary, example: d.example }));
const lessons = LESSONS.map((l) => ({ title: l.title, text: l.text, code: l.code }));
let script = readFileSync(new URL('browser/script.js', root), 'utf8');
const a = script.indexOf('// <orange-docs>'), b = script.indexOf('// </orange-docs>');
if (a < 0 || b < 0) throw new Error('orange-docs markers missing in browser/script.js');
script = script.slice(0, a) + '// <orange-docs>  (made by `npm run build` from src/docs.js and src/lessons.js)\n'
  + 'const ORANGE_DOCS = ' + JSON.stringify(docs, null, 1) + ';\n'
  + 'const ORANGE_LESSONS = ' + JSON.stringify(lessons, null, 1) + ';\n' + script.slice(b);
writeFileSync(new URL('script.js', site), script);

copyFileSync(new URL('studio/Orange_Studio.html', root), new URL('studio.html', site));
copyFileSync(new URL('playground/index.html', root), new URL('playground.html', site));
writeFileSync(new URL('.nojekyll', site), ''); // GitHub Pages: serve the files exactly as they are

writeFileSync(new URL('README.md', site), `# Orange Browser

A web browser in a web page, made with the Orange project: tabs, search, back and forward,
bookmarks and history, with **Orange Studio** (code in Orange and Python) built in.

| File | What it is |
| --- | --- |
| \`index.html\` | The browser layout: tabs, address bar, bookmarks bar |
| \`style.css\` | Orange's colors and design (light and dark) |
| \`script.js\` | Tabs, searching, navigation, bookmarks and history |
| \`studio.html\` | Orange Studio (open it in the browser as \`orange://studio\`) |
| \`playground.html\` | The Orange language on its own (\`orange://playground\`) |

## How it is published

GitHub Pages publishes this \`docs/\` folder (Settings > Pages > Deploy from a branch > \`main\` / \`/docs\`).
Don't edit these files by hand: change the source (\`browser/\`, \`src/\`, \`studio/\`, \`playground/\`),
run \`npm run build\`, and commit the new \`docs/\`.

## Good to know

- Everything runs in the visitor's browser. Bookmarks, history and open tabs are saved on their device.
- Many big websites (Google, YouTube, banks) refuse to be shown inside another page, so they stay
  blank inside Orange Browser; each page has an "open it in a new browser tab" link. Web searches
  open in a new tab for the same reason. Search inside Orange finds Orange keywords, lessons,
  bookmarks and history.
- Python in Orange Studio downloads from the Pyodide website the first time someone presses Run.
- Never put a private API key into these files: they are public.
`);
console.log('wrote docs/ (index.html, style.css, script.js, studio.html, playground.html, README.md)');
