#!/usr/bin/env node
// The `orange` command: runs Orange (.orange) and Orange+ (.orangeplus) programs.
//   orange hello.orange         run a program (games and web pages open in a window)
//   orange game.orangeplus      Orange+ runs with Python 3 (or in a window if Python isn't installed)
//   orange new hello            make a starter file to edit in any text editor
//   orange studio               open Orange Studio in your web browser
import { Worker } from 'node:worker_threads';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, basename, resolve, extname } from 'node:path';
import { orangeToPython } from './pyorange.js';
import { assets } from './cli-assets.js';

const VERSION = assets.version;
const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const say = (msg) => console.error(msg);

const HELP = `Orange ${VERSION}

  orange <file>              run a program (.orange or .orangeplus)
  orange run <file>          the same
  orange new <name>          make a starter file, e.g. orange new hello  or  orange new game.orangeplus
  orange studio              open Orange Studio in your web browser
  orange tokens <file>       show how Orange reads a program (for the curious)
  orange version             show the version

  Options:  --window    always run in a window      --terminal   never open a window

Write programs in any text editor (Notepad, TextEdit, VS Code...) and save them as .orange
or .orangeplus. Games and web pages open in a window. Orange+ uses Python 3 when it's installed.`;

const STARTERS = {
  orange: `// My first Orange program. Run it with:  orange %NAME%
name = Orange
Write("Hello from " + name + "!")

repeat(3)
  Write("Orange is fun")
end
`,
  plus: `# My first Orange+ program. Run it with:  orange %NAME%
# Orange+ is Python with the Orange keywords added.
name = Orange
Write("Hello from " + name + "!")

for n in range(1, 4):
    print("Python counts", n)
`,
};

// `orangeplus` is the same command, but files made with `orangeplus new` are Orange+ files
const PLUS_FIRST = process.env.ORANGE_DEFAULT === 'plus' || /^orangeplus/i.test(basename(process.argv[1] || ''));
const langOf = (file) => (/\.orangeplus$/i.test(file) ? 'plus' : /\.orange$/i.test(file) ? 'orange' : null);

async function main(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')));
  const args = argv.filter((a) => !a.startsWith('--'));
  if (flags.has('--version') || args[0] === 'version') { console.log(`Orange ${VERSION}`); return 0; }
  if (flags.has('--help') || !args.length || args[0] === 'help') { console.log(HELP); return args.length || flags.has('--help') ? 0 : 64; }
  if (args[0] === 'new') return makeNew(args[1]);
  if (args[0] === 'studio') return openStudio();
  const tokens = args[0] === 'tokens';
  const file = ['run', 'tokens'].includes(args[0]) ? args[1] : args[0];
  if (!file) { say('Which file? For example:  orange hello.orange'); return 64; }
  const lang = langOf(file);
  if (!lang) { say(`Orange runs files that end in .orange or .orangeplus (got ${file}).`); return 64; }
  let src;
  try { src = readFileSync(file, 'utf8'); } catch (e) { say(`Can't read ${file}: ${e.code === 'ENOENT' ? 'there is no file with that name here' : e.message}`); return 66; }
  if (flags.has('--window')) return openWindow(file, lang);
  const result = lang === 'orange' ? await runOrange(src, file, tokens) : runPlus(src, file);
  if (result === 'window') {
    if (flags.has('--terminal')) { say(`${basename(file)} draws on a screen, so it needs a window (leave out --terminal).`); return 1; }
    return openWindow(file, lang);
  }
  return result;
}

// ---------------------------------------------------------------- Orange
function runOrange(src, file, tokens) {
  const workerData = { src, file, color, tokens };
  const opts = { workerData, resourceLimits: { stackSizeMb: 256 } };
  const w = assets.worker ? new Worker(assets.worker, { ...opts, eval: true }) : new Worker(new URL('./orange-worker.js', import.meta.url), opts);
  return new Promise((res) => {
    let result = 1;
    w.on('message', (m) => { result = m.result; });
    w.on('error', (e) => { say(String(e && e.stack || e)); result = 1; });
    w.on('exit', () => res(result));
  });
}

// ---------------------------------------------------------------- Orange+
function findPython() {
  const tries = process.platform === 'win32' ? [['py', '-3'], ['python'], ['python3']] : [['python3'], ['python']];
  for (const [cmd, ...pre] of tries) {
    const r = spawnSync(cmd, [...pre, '-c', 'import sys; print(sys.version_info >= (3, 8))'], { encoding: 'utf8', windowsHide: true });
    if (!r.error && r.status === 0 && r.stdout.trim() === 'True') return [cmd, pre];
  }
  return null;
}
function runPlus(src, file) {
  const t = orangeToPython(src);
  if (t.errors.length) {
    for (const e of t.errors) say(`${file}, line ${e.line}: ${e.msg.replace(/`/g, '')}`);
    return 2;
  }
  const python = findPython();
  if (!python) {
    say('Orange+ uses Python 3 to run in the terminal, and Python isn\'t installed (get it free from https://www.python.org).');
    say('Opening it in a window instead (that needs the internet the first time).');
    return 'window';
  }
  const work = mkdtempSync(join(tmpdir(), 'orangeplus-'));
  try {
    for (const [name, text] of Object.entries(assets.python)) writeFileSync(join(work, name), text);
    const dir = dirname(resolve(file));
    for (const name of readdirSync(dir)) {
      if (name.endsWith('.orangeplus') && name !== basename(file)) {
        try { writeFileSync(join(work, name.slice(0, -'.orangeplus'.length) + '.py'), orangeToPython(readFileSync(join(dir, name), 'utf8')).code); } catch (e) { /* skip unreadable files */ }
      }
    }
    const codeFile = join(work, '__main__.py');
    writeFileSync(codeFile, t.code);
    const [cmd, pre] = python;
    const r = spawnSync(cmd, [...pre, join(work, 'cli_runner.py'), file, codeFile], { stdio: 'inherit' });
    if (r.status === 75) return 'window'; // the program wants a game window
    return r.status ?? 1;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- windows (Orange Studio in the web browser)
const PICTURE = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
function studioPage(launch) {
  const html = assets.studio();
  if (!html) throw new Error('Orange Studio is missing here (run `npm run build` first).');
  if (!launch) return html;
  const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
  const data = JSON.stringify(launch).replace(/</g, '\\u003c').split(LS).join('\\u2028').split(PS).join('\\u2029');
  return html.replace('<script>', `<script>window.orangeLaunch = ${data};</script>\n<script>`);
}
function openInBrowser(page) {
  if (process.env.ORANGE_NO_BROWSER) { console.log(`window: ${page}`); return; }
  const [cmd, args] = process.platform === 'darwin' ? ['open', [page]] : process.platform === 'win32' ? ['explorer.exe', [page]] : ['xdg-open', [page]];
  try {
    const p = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
    p.on('error', () => say(`Open this file in your web browser:  ${page}`));
    p.unref();
  } catch (e) { say(`Open this file in your web browser:  ${page}`); }
}
function openWindow(file, lang) {
  const dir = dirname(resolve(file)), main = basename(file), ext = lang === 'plus' ? '.orangeplus' : '.orange';
  const files = [];
  let total = 0;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name), e = extname(name).toLowerCase();
    let st; try { st = statSync(full); } catch (err) { continue; }
    if (!st.isFile() || name.startsWith('.')) continue;
    if (name.endsWith(ext) && st.size < 1024 * 1024 && total + st.size < 8 * 1024 * 1024) { files.push({ name, content: readFileSync(full, 'utf8') }); total += st.size; }
    else if (lang === 'plus' && PICTURE[e] && st.size < 1.5 * 1024 * 1024 && total + st.size < 8 * 1024 * 1024) { files.push({ name, kind: 'image', data: `data:${PICTURE[e]};base64,${readFileSync(full).toString('base64')}` }); total += st.size; }
  }
  if (!files.some((f) => f.name === main)) files.unshift({ name: main, content: readFileSync(file, 'utf8') });
  const out = mkdtempSync(join(tmpdir(), 'orange-window-'));
  const page = join(out, main.replace(/[^\w.-]+/g, '-') + '.html');
  writeFileSync(page, studioPage({ main, folder: basename(dir), files }));
  say(`${main} opened in a window (your web browser). Close it there when you're done.`);
  openInBrowser(page);
  return 0;
}
function openStudio() {
  const dir = join(homedir(), '.orange');
  mkdirSync(dir, { recursive: true });
  const page = join(dir, 'Orange Studio.html');
  writeFileSync(page, studioPage(null));
  say('Opening Orange Studio in your web browser.');
  openInBrowser(page);
  return 0;
}

// ---------------------------------------------------------------- new files
function makeNew(name) {
  if (!name) { say('Give the new file a name, for example:  orange new hello'); return 64; }
  const file = /\.(orange|orangeplus)$/i.test(name) ? name : name + (PLUS_FIRST ? '.orangeplus' : '.orange');
  if (existsSync(file)) { say(`${file} already exists, so I left it alone.`); return 73; }
  writeFileSync(file, STARTERS[langOf(file)].replace('%NAME%', basename(file)));
  console.log(`Made ${file}. Open it in any text editor, then run:  orange ${file}`);
  return 0;
}

main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { say(e && e.message ? e.message : String(e)); process.exitCode = 1; });
