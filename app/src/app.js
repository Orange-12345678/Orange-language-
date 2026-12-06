// Orange Studio app. Runs Orange with the Orange engine, and Orange+ with Python (Pyodide).
// Built into one page by app/build.mjs; the desktop app (desktop/) shows that page in a window.
(() => {
'use strict';
const VERSION = '__VERSION__';
const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
const STORE = 'orange-studio-app-v1';
const $ = (id) => document.getElementById(id);
// tools (Team coding, Sprite editor ...) plug in here: see app/src/tools.js
const hooks = { edit: [], switch: [], runStart: [], runEnd: [], print: [], files: [] };
const emit = (name, ...args) => { for (const fn of hooks[name]) { try { fn(...args); } catch (e) { console.error(e); } } };
let beforeRun = null; // a tool can delay or block a run (Team coding: one runner at a time)
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// ---------------------------------------------------------------- languages
const LANGS = {
  orange: { name: 'Orange', ext: '.orange', project: 'my-first-game',
    starter: [{ name: 'game.orange', content: '// Catch the coin! Click the game, then use the arrow keys.\ncanvas(400, 240)\n\nitem Player\n  x: 40\n  y: 100\n  width: 30\n  height: 30\n  colors: "orange"\n\nitem Coin\n  x: 300\n  y: 110\n  width: 16\n  height: 16\n  colors: "gold"\n\nforever\n  claim key.down("left")\n    Player.x = Player.x - 4\n  end\n  claim key.down("right")\n    Player.x = Player.x + 4\n  end\n  claim key.down("up")\n    Player.y = Player.y - 4\n  end\n  claim key.down("down")\n    Player.y = Player.y + 4\n  end\n  claim touching(Player, Coin)\n    score.add(1)\n    sound.play("coin")\n    Coin.x = math.randomInt(20, 360)\n    Coin.y = math.randomInt(20, 200)\n  end\n  Draw.clear("midnightblue")\n  Draw.item(Coin, Coin.x, Coin.y, Coin.width, Coin.height)\n  Draw.item(Player, Player.x, Player.y, Player.width, Player.height)\n  Draw.text("Score: " + score.value, 10, 22, "white")\nend\n' },
      { name: 'hello.orange', content: 'Write("Hello, world!")\nname = Orange\nrepeat(3)\n  Write("I am learning " + name)\nend\n' }] },
  plus: { name: 'Orange+', ext: '.orangeplus', project: 'my-python-project',
    starter: [{ name: 'main.orangeplus', content: '# Orange keywords and Python together\nfrom player import Player\n\nteam = [Player("Ada"), Player("Sam")]\neach p in team\n    claim p.lives > 0\n        Write(f"{p.name} is ready with {p.lives} lives")\n    end\nend\n\nscores = {p.name: 0 for p in team}\nprint(scores)\n' },
      { name: 'player.orangeplus', content: 'class Player:\n    def __init__(self, name):\n        self.name = name\n        self.lives = 3\n' }] },
};
const PLUS_EXAMPLES = [
  { name: 'Guessing game', text: 'input() asks in the terminal under the output.', code: 'import random\nsecret = random.randint(1, 10)\nguess = int(input("Guess a number from 1 to 10: "))\nclaim guess == secret\n    Write("Correct!")\nreason else\n    Write("Nope, it was", secret)\nend\n' },
  { name: 'Dictionaries and loops', text: 'A dictionary stores pairs of names and values.', code: 'ages = {"Ada": 12, "Sam": 11, "Kai": 13}\nfor name, age in ages.items():\n    Write(name, "is", age)\noldest = max(ages, key=ages.get)\nWrite("Oldest:", oldest)\n' },
  { name: 'A pygame game', text: 'Full pygame-style games: click the game and use the arrow keys.', code: 'import pygame\npygame.init()\nscreen = pygame.display.set_mode((400, 240))\nclock = pygame.time.Clock()\nx = 180\nrunning = True\nwhile running:\n    for event in pygame.event.get():\n        if event.type == pygame.QUIT:\n            running = False\n    keys = pygame.key.get_pressed()\n    if keys[pygame.K_LEFT]: x -= 4\n    if keys[pygame.K_RIGHT]: x += 4\n    screen.fill("midnightblue")\n    pygame.draw.rect(screen, "orange", (x, 100, 40, 40))\n    pygame.display.flip()\n    clock.tick(60)\npygame.quit()\n' },
  { name: 'Orange keywords game', text: 'canvas, Draw, key and forever work in Orange+ too.', code: 'canvas(400, 240)\nx = 40\nforever\n    claim key.down("right")\n        x = x + 4\n    end\n    claim key.down("left")\n        x = x - 4\n    end\n    Draw.clear("black")\n    Draw.circle(x, 120, 20, "orange")\n    Draw.text("x = " + str(x), 10, 22, "white")\nend\n' },
];
const PY_WORDS = 'def class import from return if elif else for while try except finally with as lambda print input range len str int float list dict set tuple True False None pass break continue global nonlocal async await yield self pygame random enumerate zip sorted sum min max abs round open isinstance'.split(' ');

// ---------------------------------------------------------------- saved state
function freshProject(lang) {
  const L = LANGS[lang];
  return { name: L.project, files: L.starter.map((f) => ({ ...f })), open: [L.starter[0].name], active: L.starter[0].name };
}
// A program sent by the `orange` command ("orange game.orange" opens it here to show the game).
// It runs in its own project and nothing is saved, so it never mixes with your Studio projects.
const LAUNCH = (() => {
  const l = window.orangeLaunch;
  if (!l || !Array.isArray(l.files) || !l.files.some((f) => f && f.name === l.main)) return null;
  return { ...l, lang: /\.orangeplus$/i.test(l.main) ? 'plus' : 'orange' };
})();
function loadState() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(STORE)); } catch (e) { /* no storage */ }
  if (LAUNCH) {
    s = { lang: LAUNCH.lang, font: s && s.font, theme: s && s.theme, projects: {} };
    s.projects[LAUNCH.lang] = { name: LAUNCH.folder || 'my-program', files: LAUNCH.files.filter((f) => f && typeof f.name === 'string'), open: [LAUNCH.main], active: LAUNCH.main };
  }
  if (!s || typeof s !== 'object') s = {};
  s.lang = s.lang === 'plus' ? 'plus' : 'orange';
  s.font = Math.min(22, Math.max(12, Number(s.font) || 14));
  s.theme = ['auto', 'light', 'dark'].includes(s.theme) ? s.theme : 'auto';
  s.projects = s.projects || {};
  for (const lang of ['orange', 'plus']) {
    const p = s.projects[lang];
    if (!p || !Array.isArray(p.files)) s.projects[lang] = freshProject(lang);
    else {
      p.files = p.files.filter((f) => f && typeof f.name === 'string');
      p.open = (p.open || []).filter((n) => p.files.some((f) => f.name === n));
      if (!p.files.some((f) => f.name === p.active)) p.active = p.open[0] || (p.files[0] && p.files[0].name) || null;
    }
  }
  return s;
}
const state = loadState();
let saveTimer = 0;
function save(now) {
  if (LAUNCH) { $('stSaved').textContent = 'Opened by the orange command (not saved here)'; return; }
  $('stSaved').textContent = 'Saving…';
  clearTimeout(saveTimer);
  const doSave = () => {
    try { localStorage.setItem(STORE, JSON.stringify(state)); $('stSaved').textContent = 'Saved on this computer'; }
    catch (e) { $('stSaved').textContent = 'Not saved: storage is full (remove a big picture)'; }
  };
  if (now) doSave(); else saveTimer = setTimeout(doSave, 400);
}
const proj = () => state.projects[state.lang];
const fileByName = (name, p = proj()) => p.files.find((f) => f.name === name);
const activeFile = () => fileByName(proj().active);
const isImage = (f) => f && f.kind === 'image';

let toastTimer = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2200); }

// ---------------------------------------------------------------- highlighting
const ORANGE_WORDS = new Set(Object.keys(KEYWORD_DOCS));
const PLUS_KW = new Set([...ORANGE_WORDS, ...PY_WORDS.slice(0, 36)]);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function highlightCode(code, lang, errLine) {
  const words = lang === 'plus' ? PLUS_KW : ORANGE_WORDS;
  const rx = lang === 'plus'
    ? /(^[ \t]*\/\/.*$|#.*$)|([rbfu]{0,2}"(?:\\.|[^"\\])*"?|[rbfu]{0,2}'(?:\\.|[^'\\])*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g
    : /(\/\/.*$)|("(?:\\.|[^"\\])*"?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_]\w*)/g;
  return code.split('\n').map((line, i) => {
    let out = '', last = 0, m;
    rx.lastIndex = 0;
    while ((m = rx.exec(line))) {
      out += esc(line.slice(last, m.index));
      const t = esc(m[0]);
      if (m[1]) out += `<span class="cmt">${t}</span>`;
      else if (m[2]) out += `<span class="str">${t}</span>`;
      else if (m[3]) out += `<span class="num">${t}</span>`;
      else out += words.has(m[0]) ? `<span class="kw">${t}</span>` : t;
      last = m.index + m[0].length;
    }
    out += esc(line.slice(last));
    return `<span class="l${i + 1 === errLine ? ' err' : ''}">${out || '&#8203;'}</span>`;
  }).join('');
}

// ---------------------------------------------------------------- editor
const ta = $('src'), hl = $('hl'), gutter = $('gutter'), pop = $('pop');
let errLine = 0;
const lineH = () => state.font * 1.75;
function paint() {
  const f = activeFile();
  const textFile = f && !isImage(f);
  $('emptyEditor').hidden = !!textFile;
  ta.hidden = hl.hidden = !textFile;
  if (f && isImage(f)) { $('emptyEditor').hidden = false; $('emptyEditor').firstChild.textContent = `${f.name} is a picture. Use it in Orange+ with pygame.image.load("${f.name}").`; }
  else $('emptyEditor').firstChild.innerHTML = 'No file open.<br>Pick one on the left, or make a <b>New file</b>.';
  hl.innerHTML = textFile ? highlightCode(ta.value, state.lang, errLine) : '';
  const n = textFile ? ta.value.split('\n').length : 0;
  gutter.innerHTML = Array.from({ length: n }, (_, i) => `<div class="${i + 1 === errLine ? 'err' : ''}">${i + 1}</div>`).join('');
  sync();
}
function sync() { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; gutter.scrollTop = ta.scrollTop; }
function caretPos() {
  const before = ta.value.slice(0, ta.selectionStart).split('\n');
  $('stPos').textContent = `Ln ${before.length}, Col ${before[before.length - 1].length + 1}`;
}
function insert(text) {
  ta.focus();
  if (!document.execCommand('insertText', false, text)) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
}
function replaceAll(text) {
  ta.focus(); ta.select();
  if (text === '') { if (!document.execCommand('delete')) { ta.value = ''; ta.dispatchEvent(new Event('input')); } } else insert(text);
}
const INDENT = () => (state.lang === 'plus' ? '    ' : '  ');
function nextIndentFor(lineBefore) {
  const indent = /^[ \t]*/.exec(lineBefore)[0];
  const t = lineBefore.trim();
  if (/:\s*(#.*)?$/.test(t) && state.lang === 'plus') return indent + '    ';
  if (/^(function\b|repeat\s*\(|each\b|claim\b|reason\b|forever$|when\b|item\s|important\s*;\s*\()/.test(t)) return indent + INDENT();
  return indent;
}

// suggestions
let sugg = null, pick = 0;
function closePop() { sugg = null; pop.hidden = true; ta.removeAttribute('aria-activedescendant'); }
function plusCompletions(code, caret) {
  const lineStart = code.lastIndexOf('\n', caret - 1) + 1;
  const before = code.slice(lineStart, caret);
  if (/#/.test(before) || (before.split('"').length % 2 === 0)) return null;
  const r = completions(code, caret);
  const w = /[A-Za-z_]\w*$/.exec(before);
  if (!w || /\.\w*$/.test(before)) return r;
  const extra = PY_WORDS.filter((x) => x.toLowerCase().startsWith(w[0].toLowerCase()) && x !== w[0])
    .map((x) => ({ label: x, detail: 'Python', info: 'A Python word.', insert: x, kind: 'name' }));
  const items = [...(r ? r.items : []), ...extra].filter((it, i, a) => a.findIndex((b) => b.label === it.label) === i).slice(0, 8);
  return items.length ? { from: caret - w[0].length, items } : null;
}
function showPop() {
  const caret = ta.selectionStart;
  if (ta.selectionStart !== ta.selectionEnd) { closePop(); return; }
  let r = state.lang === 'plus' ? plusCompletions(ta.value, caret) : completions(ta.value, caret);
  if (r && state.lang === 'plus') r = { ...r, items: r.items.map((it) => ({ ...it, insert: it.insert.replace(/\n {2}/g, '\n    ') })) };
  if (!r) { closePop(); return; }
  sugg = r; pick = 0;
  pop.textContent = '';
  r.items.forEach((it, i) => {
    const li = el('li'); li.id = 'opt' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', String(i === 0));
    li.append(el('span', 'w', it.label), el('span', 'd', it.detail), el('span', 'in', it.info));
    li.addEventListener('mousedown', (e) => { e.preventDefault(); pick = i; accept(); });
    pop.append(li);
  });
  ta.setAttribute('aria-activedescendant', 'opt0');
  const before = ta.value.slice(0, r.from);
  const line = before.split('\n').length - 1, col = r.from - (before.lastIndexOf('\n') + 1);
  const cw = $('measure').getBoundingClientRect().width / 10 || 8.4;
  const box = $('area');
  pop.hidden = false;
  let left = 18 + col * cw - ta.scrollLeft, top = 16 + (line + 1) * lineH() - ta.scrollTop + 2;
  if (left + pop.offsetWidth > box.clientWidth - 6) left = Math.max(6, box.clientWidth - pop.offsetWidth - 6);
  if (top + pop.offsetHeight > box.clientHeight - 6) top = Math.max(6, top - lineH() - pop.offsetHeight - 4);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
}
function movePick(d) {
  pick = (pick + d + sugg.items.length) % sugg.items.length;
  [...pop.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === pick)));
  ta.setAttribute('aria-activedescendant', 'opt' + pick);
}
function accept() {
  const it = sugg.items[pick], from = sugg.from, caret = ta.selectionStart;
  const lineStart = ta.value.lastIndexOf('\n', from - 1) + 1;
  const indent = /^[ \t]*/.exec(ta.value.slice(lineStart))[0];
  const { text, cursor } = expandSnippet(it.insert, indent);
  closePop();
  ta.focus(); ta.setSelectionRange(from, caret); insert(text); ta.setSelectionRange(from + cursor, from + cursor);
  setTimeout(showPop, 0);
}

ta.addEventListener('input', (e) => {
  const f = activeFile();
  if (f && !isImage(f)) { f.content = ta.value; save(); emit('edit', state.lang, f); }
  errLine = 0; paint(); caretPos(); checkSoon();
  if (e.inputType && e.inputType.startsWith('delete')) closePop(); else showPop();
});
ta.addEventListener('scroll', () => { sync(); closePop(); });
ta.addEventListener('click', () => { closePop(); caretPos(); });
ta.addEventListener('keyup', caretPos);
ta.addEventListener('blur', () => setTimeout(closePop, 120));
ta.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); closePop(); runProgram(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === ' ') { e.preventDefault(); showPop(); return; }
  if (sugg) {
    if (e.key === 'ArrowDown') { e.preventDefault(); movePick(1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); movePick(-1); return; }
    if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); accept(); return; }
    if (e.key === 'Escape') { e.preventDefault(); closePop(); return; }
  }
  if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); insert(INDENT()); return; }
  if (e.key === 'Enter' && !e.shiftKey && ta.selectionStart === ta.selectionEnd) {
    const pos = ta.selectionStart, start = ta.value.lastIndexOf('\n', pos - 1) + 1;
    e.preventDefault(); insert('\n' + nextIndentFor(ta.value.slice(start, pos)));
  }
});

// ---------------------------------------------------------------- live problems
let checkTimer = 0;
function checkSoon() { clearTimeout(checkTimer); checkTimer = setTimeout(checkProblems, 350); }
function checkProblems() {
  const box = $('problems');
  const f = activeFile();
  box.textContent = '';
  if (!f || isImage(f)) { box.className = 'problems ok'; return; }
  let problem = null;
  if (state.lang === 'orange') {
    try { parse(f.content); } catch (e) {
      if (e instanceof OrangeSyntaxError) { const x = explain(e, f.content); problem = { line: x.line, text: x.title.replace(/`/g, '') }; }
    }
  } else {
    const errs = orangeToPython(f.content).errors;
    if (errs.length) problem = { line: errs[0].line, text: errs[0].msg.replace(/`/g, '') };
  }
  if (!problem) {
    box.className = 'problems ok';
    box.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
    box.append('No problems found');
    return;
  }
  box.className = 'problems bad';
  box.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>';
  const b = el('button', '', `Line ${problem.line}: ${problem.text}`);
  b.type = 'button';
  b.addEventListener('click', () => gotoLine(problem.line));
  box.append(b);
}
function gotoLine(n) {
  const lines = ta.value.split('\n');
  let start = 0;
  for (let i = 0; i < n - 1 && i < lines.length; i++) start += lines[i].length + 1;
  ta.focus(); ta.setSelectionRange(start, start + (lines[n - 1] || '').length);
  ta.scrollTop = Math.max(0, (n - 4) * lineH()); sync(); caretPos();
}

// ---------------------------------------------------------------- files and tabs
function validName(name) {
  name = String(name || '').trim();
  if (!name || name.length > 60 || /[\\/:*?"<>|]/.test(name) || name.startsWith('.')) return null;
  return name;
}
function withExt(name) { const ext = LANGS[state.lang].ext; return /\.[a-z0-9]+$/i.test(name) ? name : name + ext; }
function openFile(name) {
  const p = proj();
  if (!fileByName(name)) return;
  if (!p.open.includes(name)) p.open.push(name);
  if (p.active === name) { renderTabs(); return; }
  p.active = name;
  showActive({ rebuild: false }); save();
}
function closeTab(name) {
  const p = proj();
  const i = p.open.indexOf(name);
  if (i < 0) return;
  p.open.splice(i, 1);
  if (p.active === name) p.active = p.open[Math.min(i, p.open.length - 1)] || null;
  showActive(); save();
}
function showActive({ rebuild = true } = {}) {
  const f = activeFile();
  closePop(); errLine = 0;
  ta.value = f && !isImage(f) ? f.content : '';
  ta.setSelectionRange(0, 0); ta.scrollTop = 0; ta.scrollLeft = 0;
  // redrawing the list on every click would swallow a double-click (rename), so just move the highlight
  if (rebuild || !document.querySelector('#fileList .file')) renderFiles();
  else document.querySelectorAll('#fileList .file').forEach((row) => row.classList.toggle('active', row.dataset.name === proj().active));
  renderTabs(); paint(); caretPos(); checkProblems();
  emit('switch', state.lang, f);
}
function renderTabs() {
  const box = $('tabs'), p = proj();
  box.textContent = '';
  for (const name of p.open) {
    const t = el('div', 'tab' + (name === p.active ? ' active' : ''));
    const b = el('button', 't', name); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(name === p.active));
    b.addEventListener('click', () => openFile(name));
    b.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(name); });
    const x = el('button', 'x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close ' + name); x.title = 'Close';
    x.addEventListener('click', () => closeTab(name));
    t.append(b, x); box.append(t);
  }
}
function renderFiles() {
  const box = $('fileList'), p = proj();
  box.textContent = '';
  for (const f of [...p.files].sort((a, b) => a.name.localeCompare(b.name))) {
    const row = el('div', 'file' + (f.name === p.active ? ' active' : ''));
    row.dataset.name = f.name;
    const b = el('button', 'name', f.name); b.type = 'button'; b.title = 'Open (double-click to rename)';
    b.addEventListener('click', () => openFile(f.name));
    b.addEventListener('dblclick', () => startRename(row, f));
    const d = el('button', 'del', '×'); d.type = 'button'; d.setAttribute('aria-label', 'Delete ' + f.name); d.title = 'Delete';
    d.addEventListener('click', () => {
      if (!confirm(`Delete ${f.name}? This can't be undone.`)) return;
      p.files = p.files.filter((x) => x !== f); p.open = p.open.filter((n) => n !== f.name);
      if (p.active === f.name) p.active = p.open[0] || null;
      showActive(); save(); emit('files', state.lang, { removed: [f.name] });
    });
    row.append(b, d); box.append(row);
  }
  $('projectName').value = p.name;
}
function startRename(row, f) {
  const input = el('input'); input.value = f.name; input.setAttribute('aria-label', 'New name for ' + f.name);
  row.replaceChildren(input); input.focus(); input.select();
  let done = false;
  const finish = (ok) => {
    if (done) return; done = true;
    const name = ok ? validName(input.value) : null;
    if (ok && !name) toast('That name is not allowed');
    else if (name && name !== f.name) {
      if (fileByName(name)) toast('A file with that name already exists');
      else { const p = proj(); const old = f.name; p.open = p.open.map((n) => (n === f.name ? name : n)); if (p.active === f.name) p.active = name; f.name = name; save(); emit('files', state.lang, { removed: [old], changed: [f] }); }
    }
    showActive();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
  input.addEventListener('blur', () => finish(true));
}
function newFile(name, content = '') {
  const p = proj();
  let n = validName(withExt(name)) || ('untitled' + LANGS[state.lang].ext);
  const stem = n.replace(/(\.[a-z0-9]+)$/i, ''), ext = n.slice(stem.length);
  for (let i = 2; fileByName(n); i++) n = `${stem}-${i}${ext}`;
  p.files.push({ name: n, content });
  if (!p.open.includes(n)) p.open.push(n);
  p.active = n;
  showActive(); save(); emit('files', state.lang, { changed: [fileByName(n)] });
  return n;
}
$('newFile').addEventListener('click', () => {
  const name = prompt('Name for the new file:', 'untitled');
  if (name === null) return;
  if (!validName(name)) { toast('That name is not allowed'); return; }
  newFile(name); ta.focus();
});
$('projectName').addEventListener('change', (e) => { proj().name = e.target.value.trim().slice(0, 40) || LANGS[state.lang].project; e.target.value = proj().name; save(); });
$('importBtn').addEventListener('click', () => $('importInput').click());
$('importInput').addEventListener('change', async (e) => {
  for (const file of e.target.files) {
    const name = validName(file.name);
    if (!name) continue;
    if (/^image\//.test(file.type)) {
      if (file.size > 1500000) { toast(`${file.name} is too big (pictures up to 1.5 MB)`); continue; }
      const data = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(file); });
      const p = proj();
      p.files = p.files.filter((f) => f.name !== name);
      p.files.push({ name, kind: 'image', data });
      toast(`Added picture ${name}`);
      renderFiles(); save(); emit('files', state.lang, { changed: [fileByName(name)] });
    } else {
      const text = await file.text();
      const existing = fileByName(name);
      if (existing) { existing.content = text; openFile(name); showActive(); emit('files', state.lang, { changed: [existing] }); } else newFile(name, text);
    }
  }
  e.target.value = '';
});
$('exportBtn').addEventListener('click', () => {
  const f = activeFile();
  if (!f) { toast('Open a file first'); return; }
  const a = el('a');
  a.href = isImage(f) ? f.data : URL.createObjectURL(new Blob([f.content], { type: 'text/plain' }));
  a.download = f.name; document.body.append(a); a.click(); a.remove();
  if (!isImage(f)) setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// ---------------------------------------------------------------- language, theme, settings
function applyLook() {
  document.body.classList.toggle('plus', state.lang === 'plus');
  const dark = state.theme === 'dark' || (state.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.body.classList.toggle('dark', dark);
  document.documentElement.style.setProperty('--font', state.font + 'px');
  $('langOrange').setAttribute('aria-pressed', String(state.lang === 'orange'));
  $('langPlus').setAttribute('aria-pressed', String(state.lang === 'plus'));
  $('stLang').textContent = `${LANGS[state.lang].name} ${VERSION}`;
  $('explorerLabel').firstChild.textContent = state.lang === 'plus' ? 'EXPLORER · ORANGE+' : 'EXPLORER · ORANGE';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook);
function setLang(lang) {
  if (state.lang === lang) return;
  stopProgram(true);
  state.lang = lang;
  applyLook(); showActive(); resetGame(); renderChips(); save();
  term(`Switched to ${LANGS[lang].name}.`, 'muted');
  if (learnOpen) showLearn(learnOpen);
}
$('langOrange').addEventListener('click', () => setLang('orange'));
$('langPlus').addEventListener('click', () => setLang('plus'));
$('settingsBtn').addEventListener('click', () => {
  $('setTheme').value = state.theme; $('setFont').value = state.font;
  $('about').textContent = `Orange Studio ${VERSION}. Orange runs on its own; Orange+ uses Python (Pyodide)${window.orangeDesktop ? ', included in this app' : ', downloaded the first time you run it'}. Your files are saved on this computer.`;
  $('settings').showModal();
});
$('setTheme').addEventListener('change', (e) => { state.theme = e.target.value; applyLook(); save(); });
$('setFont').addEventListener('input', (e) => { state.font = Number(e.target.value); applyLook(); paint(); save(); });
$('resetProject').addEventListener('click', () => {
  if (!confirm(`Start your ${LANGS[state.lang].name} project over? All its files will be replaced with the starter files.`)) return;
  state.projects[state.lang] = freshProject(state.lang);
  showActive(); save(true); $('settings').close(); toast('Project started over');
});

// ---------------------------------------------------------------- right panel views
let learnOpen = null;
function showView(which) {
  for (const [id, view] of [['tabGame', 'viewGame'], ['tabOutput', 'viewOutput'], ['tabAsk', 'viewAsk']]) {
    const on = view === 'view' + which;
    $(id).setAttribute('aria-selected', String(on && !learnOpen));
    $(view).hidden = !on || !!learnOpen;
  }
  $('viewLearn').hidden = !learnOpen;
  $('askBottom').hidden = which !== 'Ask' || !!learnOpen;
  document.querySelectorAll('[data-learn]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.learn === learnOpen)));
  if (which === 'Output') $('outDot').hidden = true;
  currentView = which;
}
let currentView = 'Game';
$('tabGame').addEventListener('click', () => { learnOpen = null; showView('Game'); });
$('tabOutput').addEventListener('click', () => { learnOpen = null; showView('Output'); });
$('tabAsk').addEventListener('click', () => { learnOpen = null; showView('Ask'); $('askInput').focus(); });
document.querySelectorAll('[data-learn]').forEach((b) => b.addEventListener('click', () => {
  if (learnOpen === b.dataset.learn) { learnOpen = null; showView(currentView); } else showLearn(b.dataset.learn);
}));

// ---------------------------------------------------------------- terminal and output
const outEl = $('out'), termEl = $('term');
let outLines = 0;
const MAX_LINES = 2000;
function term(text, cls) { const d = el('div', cls || '', text); termEl.append(d); while (termEl.childElementCount > 200) termEl.firstChild.remove(); termEl.scrollTop = termEl.scrollHeight; }
function print(text, level) {
  if (outLines >= MAX_LINES) { if (outLines++ === MAX_LINES) outEl.append(el('div', 'line muted', `Output stopped after ${MAX_LINES} lines.`)); return; }
  outLines++;
  emit('print', text, level);
  outEl.append(el('div', 'line' + (level === 'warn' ? ' warn' : level === 'error' ? ' err' : level === 'muted' ? ' muted' : ''), text === '' ? '\u00a0' : text));
  const v = $('viewOutput');
  if (v.scrollHeight - v.scrollTop - v.clientHeight < 80) v.scrollTop = v.scrollHeight;
  if (currentView !== 'Output' || learnOpen) $('outDot').hidden = false;
}
function richText(parent, str) {
  String(str).split(/(`[^`]+`)/).forEach((p) => parent.append(p.length > 2 && p.startsWith('`') && p.endsWith('`') ? el('code', '', p.slice(1, -1)) : document.createTextNode(p)));
}
let lastProblem = null;
function showCard(x) {
  lastProblem = x;
  emit('print', `Problem${x.line ? ' on line ' + x.line : ''}: ${String(x.title).replace(/`/g, '')}: ${x.message}`, 'error');
  const card = el('div', 'card');
  card.append(el('div', 'k', (x.kind === 'syntax' ? 'Syntax error' : 'Problem') + (x.line ? ' · line ' + x.line : '')));
  const h = el('h3'); richText(h, x.title); card.append(h);
  const m = el('p'); m.append('Says: '); m.append(el('code', '', x.message)); card.append(m);
  if (x.lineText) { const c = el('pre', '', x.lineText); card.append(c); }
  if (x.fixes && x.fixes.length) { const ul = el('ul'); for (const f of x.fixes) { const li = el('li'); richText(li, f); ul.append(li); } card.append(ul); }
  if (x.example) { card.append(el('p', '', 'An example that works:')); card.append(el('pre', '', x.example)); }
  if (x.tip) { const t = el('p', 'tip'); richText(t, 'Tip: ' + x.tip); card.append(t); }
  if (x.line) { const go = el('button', 'go', 'Go to line ' + x.line); go.type = 'button'; go.addEventListener('click', () => gotoLine(x.line)); card.append(go); }
  outEl.append(card);
  errLine = x.line || 0; paint();
  learnOpen = null; showView('Output');
  $('viewOutput').scrollTop = $('viewOutput').scrollHeight;
  term(`Problem${x.line ? ' on line ' + x.line : ''}: ${x.title.replace(/`/g, '')}`, 'bad');
}

// ---------------------------------------------------------------- game screen (shared by Orange and Orange+)
const screen = $('screen'), g = screen.getContext('2d');
const keysDown = new Set(), keysPressed = new Set(), rawKeys = {};
let pyEvents = [];
const mouse = { x: 0, y: 0, down: false, clicked: false, buttons: {} };
let clickPending = false;
const KEY_NAMES = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', ' ': 'space', enter: 'enter', escape: 'escape', shift: 'shift', tab: 'tab', backspace: 'backspace' };
const typing = (t) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t && t.isContentEditable);
window.addEventListener('keydown', (e) => {
  if (!running || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && !sugg) { e.preventDefault(); stopProgram(); return; }
  const raw = e.key.toLowerCase(), k = KEY_NAMES[raw] || raw;
  if (['left', 'right', 'up', 'down', 'space'].includes(k)) e.preventDefault();
  if (!keysDown.has(k)) { keysPressed.add(k); orangePressedPy.add(k); }
  keysDown.add(k); rawKeys[raw] = true; pyEvents.push(['keydown', raw, null, null]);
});
window.addEventListener('keyup', (e) => { const raw = e.key.toLowerCase(); keysDown.delete(KEY_NAMES[raw] || raw); rawKeys[raw] = false; if (running) pyEvents.push(['keyup', raw, null, null]); });
window.addEventListener('blur', () => { keysDown.clear(); for (const k in rawKeys) rawKeys[k] = false; });
function point(e) { const r = screen.getBoundingClientRect(); mouse.x = Math.round((e.clientX - r.left) * screen.width / r.width); mouse.y = Math.round((e.clientY - r.top) * screen.height / r.height); }
screen.addEventListener('pointermove', (e) => { point(e); if (running) pyEvents.push(['mousemove', null, [mouse.x, mouse.y], 0]); });
screen.addEventListener('pointerdown', (e) => { point(e); screen.focus(); mouse.down = true; mouse.buttons[e.button + 1] = true; clickPending = true; orangeClickPendingPy = true; if (running) pyEvents.push(['mousedown', null, [mouse.x, mouse.y], e.button + 1]); });
window.addEventListener('pointerup', (e) => { mouse.down = false; mouse.buttons[e.button + 1] = false; if (running) pyEvents.push(['mouseup', null, [mouse.x, mouse.y], e.button + 1]); });

function setCanvas(w, h) { screen.width = w; screen.height = h; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); screen.hidden = false; $('gameHint').textContent = 'Click the game, then use the keyboard. Esc or Stop ends it.'; if (!learnOpen) showView('Game'); }
function resetGame() {
  screen.hidden = true; g.clearRect(0, 0, screen.width, screen.height);
  $('preview').hidden = true; $('pagebox').textContent = ''; $('pageTitle').textContent = ''; $('preview').removeAttribute('style'); nodes.clear();
  $('gameHint').textContent = 'Games and web pages show up here when you press Run.';
  keysDown.clear(); keysPressed.clear(); pyEvents = []; mouse.down = false; clickPending = false;
}
let audio = null;
function tone(freq, at, dur, type = 'square', endFreq = freq, vol = 0.07) {
  const o = audio.createOscillator(), gn = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, audio.currentTime + at);
  if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(endFreq, audio.currentTime + at + dur);
  gn.gain.setValueAtTime(vol, audio.currentTime + at); gn.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + at + dur);
  o.connect(gn).connect(audio.destination); o.start(audio.currentTime + at); o.stop(audio.currentTime + at + dur + 0.02);
}
function playSound(name, a, b) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    if (name === 'beep') { tone(Math.min(20000, Math.max(20, Number(a) || 440)), 0, Math.min(5, Math.max(0.02, Number(b) || 0.2))); return; }
    if (name === 'coin') { tone(988, 0, 0.08); tone(1319, 0.08, 0.22); }
    else if (name === 'jump') tone(300, 0, 0.18, 'square', 700);
    else if (name === 'hit') tone(220, 0, 0.18, 'sawtooth', 70, 0.1);
    else if (name === 'win') [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.18));
    else if (name === 'lose') [440, 370, 311, 262].forEach((f, i) => tone(f, i * 0.16, 0.22, 'triangle', f, 0.1));
  } catch (e) { /* sound is optional */ }
}
function stopSound() { if (audio) { try { audio.close(); } catch (e) { /* ignore */ } audio = null; } }
function drawCmd(c) {
  switch (c.op) {
    case 'clear': g.fillStyle = c.color; g.fillRect(0, 0, screen.width, screen.height); break;
    case 'rect': g.fillStyle = c.color; g.fillRect(c.x, c.y, c.w, c.h); break;
    case 'circle': g.fillStyle = c.color; g.beginPath(); g.arc(c.x, c.y, c.r, 0, Math.PI * 2); g.fill(); break;
    case 'line': g.strokeStyle = c.color; g.lineWidth = 2; g.beginPath(); g.moveTo(c.x1, c.y1); g.lineTo(c.x2, c.y2); g.stroke(); break;
    case 'text': g.fillStyle = c.color; g.font = '16px "DM Mono", ui-monospace, monospace'; g.textBaseline = 'alphabetic'; g.fillText(c.text, c.x, c.y); break;
    case 'item': {
      const cols = c.colors.length ? c.colors : ['gray'], band = c.h / cols.length;
      cols.forEach((col, i) => { g.fillStyle = col; g.fillRect(c.x, c.y + i * band, c.w, Math.ceil(band)); });
      g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1; g.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
      break;
    }
  }
}
// web pages made with Orange (page, heading, button ... when)
const nodes = new Map();
function buildNode(e) {
  let n;
  if (e.tag === 'heading') n = el('h' + Math.min(3, Math.max(1, e.level || 1)));
  else if (e.tag === 'text') n = el('p');
  else if (e.tag === 'button') { n = el('button'); n.type = 'button'; }
  else if (e.tag === 'link') { n = el('a'); n.rel = 'noopener noreferrer'; n.target = '_blank'; n.href = e.href; }
  else if (e.tag === 'image') { n = el('img'); n.src = e.src; n.alt = e.alt || ''; }
  else n = el('div');
  if (e.tag !== 'image') n.textContent = e.text ?? '';
  n.dataset.oid = e.id;
  return n;
}
$('pagebox').addEventListener('click', (ev) => {
  const n = ev.target.closest('[data-oid]');
  if (!n) return;
  if (n.tagName === 'A' && n.getAttribute('href') === '#') ev.preventDefault();
  if (orangeRunner && orangeRunner.hasHandlers()) { try { orangeRunner.fire(Number(n.dataset.oid)); } catch (err) { showOrangeError(err); } }
});
const orangeHost = {
  canvas: setCanvas,
  draw: drawCmd,
  keys: { down: (k) => keysDown.has(k), pressed: (k) => keysPressed.has(k) },
  mouse: () => ({ x: mouse.x, y: mouse.y, down: mouse.down, clicked: mouse.clicked }),
  sound: (c) => (c.op === 'beep' ? playSound('beep', c.freq, c.seconds) : playSound(c.name)),
  page: {
    title(t) { $('preview').hidden = false; $('pageTitle').textContent = t; if (!learnOpen) showView('Game'); },
    add(e) { $('preview').hidden = false; const n = buildNode(e); nodes.set(e.id, n); $('pagebox').append(n); if (!learnOpen) showView('Game'); },
    update(id, prop, value) { const n = nodes.get(id); if (!n) return; if (prop === 'text') n.textContent = value; else if (prop === 'href') n.href = value; else if (prop === 'src') n.src = value; else if (prop === 'alt') n.alt = value; },
    style(id, prop, value) { const n = id === 'page' ? $('preview') : nodes.get(id); if (n) n.style.setProperty(prop, value); },
  },
};

// ---------------------------------------------------------------- running
let running = false, token = 0, timer = 0, raf = 0, orangeRunner = null, startedAt = 0;
function setRunning(on) {
  const was = running;
  running = on;
  if (was && !on) emit('runEnd');
  $('runLabel').textContent = on ? 'Running…' : 'Run';
  $('stop').disabled = !on;
}
async function runProgram() {
  const f = activeFile();
  if (!f || isImage(f)) { toast('Open a code file to run it'); return; }
  stopProgram(true);
  if (beforeRun && !(await beforeRun())) return;
  outEl.textContent = ''; outLines = 0; lastProblem = null; errLine = 0; paint();
  resetGame(); stopSound();
  term(`> Running ${f.name}…`, 'muted');
  startedAt = performance.now();
  emit('runStart', state.lang, f);
  if (state.lang === 'orange') runOrange(f); else runPlus(f);
}
function finished(msg) {
  setRunning(false);
  const ms = Math.max(1, Math.round(performance.now() - startedAt));
  term(msg || `Finished in ${ms} ms.`, msg ? 'muted' : 'ok');
  if (!outLines && screen.hidden && $('preview').hidden && !lastProblem) print('Your program ran but showed nothing. Use Write("...") to show something.', 'muted');
}
function stopProgram(quiet) {
  const was = running;
  token++; clearTimeout(timer); cancelAnimationFrame(raf);
  orangeRunner = null;
  if (pyRunning) { window.__orangeStop = true; for (const c of [...stopWaiters]) { stopWaiters.delete(c); c(); } pyEvents.push(['quit', null, null, null]); }
  stopSound();
  if (!pyRunning) setRunning(false);
  if (was && !quiet && !pyRunning) term('Stopped.', 'muted');
}
$('run').addEventListener('click', () => runProgram());
$('stop').addEventListener('click', () => stopProgram());
document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && e.target !== ta) { e.preventDefault(); runProgram(); } });

// ----- Orange
function showOrangeError(err) {
  if (!(err instanceof OrangeSyntaxError || err instanceof OrangeRuntimeError)) { showCard({ kind: 'runtime', title: 'Something went wrong inside Orange', message: String(err && err.message || err), fixes: [] }); return; }
  const f = activeFile();
  const x = explain(err, f ? f.content : '');
  showCard({ ...x, lineText: x.line ? (ta.value.split('\n')[x.line - 1] || '').trim() : '' });
}
function runOrange(f) {
  const my = ++token;
  try { orangeRunner = start(f.content, { out: print, host: orangeHost, maxDepth: 400, maxSteps: 2000000, random: Math.random }); }
  catch (e) { orangeRunner = null; showOrangeError(e); finished('Stopped because of a problem.'); return; }
  setRunning(true);
  const step = () => {
    if (my !== token) return;
    let r;
    try { mouse.clicked = clickPending; clickPending = false; r = orangeRunner.next(); }
    catch (e) { orangeRunner = null; setRunning(false); showOrangeError(e); term('Stopped because of a problem.', 'bad'); return; }
    finally { keysPressed.clear(); mouse.clicked = false; }
    if (r.done) {
      if (orangeRunner && orangeRunner.hasHandlers()) { term('Waiting for clicks on your page. Press Stop to end.', 'muted'); return; }
      orangeRunner = null; finished(); return;
    }
    if (r.value.type === 'wait') timer = setTimeout(step, r.value.seconds * 1000);
    else raf = requestAnimationFrame(step);
  };
  step();
}

// ----- Orange+ (Python)
let py = null, pyLoading = null, pyRunning = false;
const stopWaiters = new Set();
const orangePressedPy = new Set();
let orangeClickPendingPy = false, orangeClickedNowPy = false;
const imageCache = new Map(), textCache = new Map();
function findAsset(path) {
  const key = String(path).replace(/\\/g, '/').replace(/^\.\//, '');
  return imageCache.get(key) || textCache.get(path) || imageCache.get(key.split('/').pop()) || null;
}
// the functions the Python side calls (see pygame_shim.py and orange_prelude.py)
Object.assign(window, {
  orangeDraw(op, x, y, w, h, color, width = 0, extra = '') {
    if (screen.hidden) throw new Error('Make the game screen first with canvas(width, height) or pygame.display.set_mode((width, height)).');
    g.lineWidth = width || 1;
    if (op === 'clear') { g.fillStyle = color; g.fillRect(0, 0, screen.width, screen.height); }
    else if (op === 'rect') { g.fillStyle = g.strokeStyle = color; if (width) g.strokeRect(x, y, w, h); else g.fillRect(x, y, w, h); }
    else if (op === 'circle') { g.beginPath(); g.arc(x, y, w, 0, Math.PI * 2); g.fillStyle = g.strokeStyle = color; if (width) g.stroke(); else g.fill(); }
    else if (op === 'line') { g.beginPath(); g.moveTo(x, y); g.lineTo(w, h); g.strokeStyle = color; g.lineWidth = width || 1; g.stroke(); }
    else if (op === 'text') { g.fillStyle = color; g.font = '16px "DM Mono", ui-monospace, monospace'; g.textBaseline = 'alphabetic'; g.fillText(String(extra), x, y); }
    else if (op === 'polygon') { try { const pts = JSON.parse(extra); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = g.strokeStyle = color; if (width) g.stroke(); else g.fill(); } catch (e) { /* bad points */ } }
  },
  orangeImageInfo(path) { const it = findAsset(path); if (!it) throw new Error('Picture not found: ' + path + '. Add it with Open… in the file list.'); return [it.width, it.height]; },
  orangeBlit(path, x, y, w, h) { const it = findAsset(path); if (!it) throw new Error('Picture not found: ' + path); g.drawImage(it.image, x, y, w, h); },
  orangeMakeText(text, size, color) {
    const c = document.createElement('canvas'), cg = c.getContext('2d'); cg.font = `${size}px Arial`;
    const width = Math.ceil(cg.measureText(text).width) + 2, height = Math.ceil(size * 1.35);
    c.width = width; c.height = height; cg.font = `${size}px Arial`; cg.fillStyle = color; cg.textBaseline = 'top'; cg.fillText(text, 0, 0);
    const id = '__orange_text_' + Math.random().toString(36).slice(2); textCache.set(id, { image: c, width, height });
    if (textCache.size > 500) textCache.delete(textCache.keys().next().value);
    return [id, width, height];
  },
  orangeEvents(a) {
    if (a) {
      if (a === 'mouse_pos') return [mouse.x, mouse.y];
      if (a.startsWith('mouse_')) return !!mouse.buttons[Number(a.slice(6))];
      const k = a.slice(4), map = { left: 'arrowleft', right: 'arrowright', up: 'arrowup', down: 'arrowdown', space: ' ', enter: 'enter', escape: 'escape' };
      return !!rawKeys[map[k] || k];
    }
    const q = pyEvents; pyEvents = [];
    return q.map(([t, k, p, b]) => [t === 'quit' ? 256 : t === 'keydown' ? 768 : t === 'keyup' ? 769 : t === 'mousedown' ? 1025 : t === 'mouseup' ? 1026 : 1024, k, p, b]);
  },
  orangeSetCanvas(w, h) { setCanvas(Math.round(w), Math.round(h)); try { screen.focus({ preventScroll: true }); } catch (e) { /* ignore */ } },
  orangeStopFlag: () => !!window.__orangeStop,
  orangeKeyPressed: (name) => orangePressedPy.has(String(name)),
  orangeClicked: () => orangeClickedNowPy,
  orangeEndFrame() { orangePressedPy.clear(); orangeClickedNowPy = orangeClickPendingPy; orangeClickPendingPy = false; },
  orangeSound: playSound,
  orangeWarn: (t) => print(t, 'warn'),
});
function loadScript(src) {
  return new Promise((res, rej) => { const s = el('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('could not load ' + src)); }; document.head.append(s); });
}
async function ensurePython() {
  if (py) return py;
  if (pyLoading) return pyLoading;
  pyLoading = (async () => {
    term('Loading Python for Orange+ (only the first time)…', 'muted');
    let indexURL = './pyodide/';
    try { await loadScript(indexURL + 'pyodide.js'); }               // included with the desktop app
    catch (e) { indexURL = PYODIDE_CDN; await loadScript(indexURL + 'pyodide.js'); } // the website: from the internet
    const p = await loadPyodide({ indexURL, stdout: (t) => print(t), stderr: (t) => print(t, 'error') });
    p.globals.set('orangeInput', askInput);
    p.globals.set('orangeWait', (seconds) => new Promise((resolve, reject) => {
      const cancel = () => { clearTimeout(t); reject(new Error('OrangeStopped')); };
      const t = setTimeout(() => { stopWaiters.delete(cancel); resolve(); }, Math.max(0, Number(seconds) || 0) * 1000);
      stopWaiters.add(cancel);
    }));
    await p.runPythonAsync(PYGAME_SHIM);
    await p.runPythonAsync(ORANGE_PRELUDE);
    term('Python is ready.', 'ok');
    py = p;
    return p;
  })();
  try { return await pyLoading; } catch (e) { pyLoading = null; throw e; }
}
function askInput(promptText = '') {
  return new Promise((resolve, reject) => {
    if (promptText) print(String(promptText));
    const form = $('inputForm'), box = $('inputBox');
    form.hidden = false; box.value = ''; box.focus();
    term(String(promptText || 'Your program is asking for an answer:'), 'echo');
    const cancel = () => { form.hidden = true; form.onsubmit = null; reject(new Error('OrangeStopped')); };
    stopWaiters.add(cancel);
    form.onsubmit = (e) => { e.preventDefault(); const v = box.value; stopWaiters.delete(cancel); form.hidden = true; form.onsubmit = null; print(v, 'muted'); resolve(v); };
  });
}
function pyTip(kind, msg, lineText) {
  let m;
  if (kind === 'NameError' && (m = /name '(\w+)' is not defined/.exec(msg))) return '`' + m[1] + '` has not been made yet. Create it above this line, check spelling and capital letters, or put quotes around it if it is text.';
  if (kind === 'TypeError' && /can only concatenate str|unsupported operand type\(s\) for \+/.test(msg)) return 'In Orange+, + cannot join text and a number. Use str(): "Score: " + str(score), or commas: Write("Score:", score).';
  if (kind === 'IndentationError' || kind === 'TabError') return 'Check the spaces at the start of this line. Lines inside a block need to line up.';
  if (/'await' outside|outside async function/.test(msg)) return 'Wait, forever, input() and clock.tick only work in the main script, not inside a function.';
  if (kind === 'SyntaxError' && /expected ':'/.test(msg)) return 'Python-style blocks end with a colon. Or write it Orange-style without the colon and close it with end.';
  if (kind === 'ModuleNotFoundError') return 'To use another file, make it in the file list (like player.orangeplus) and write: from player import Player.';
  if (kind === 'ZeroDivisionError') return 'Check the number you divide by is not 0 first.';
  if (kind === 'IndexError') return 'That list spot does not exist. Spots start at 0.';
  if (kind === 'OrangeTooLong') return "Loops inside a function can't be stopped with Stop. Give the loop an end, or move it into the main script.";
  if (kind === 'NotImplementedError') return 'Web pages are made in Orange. Switch to Orange at the top.';
  if (/\s\/\/\s/.test(lineText || '')) return 'In the middle of a line, // means whole-number division. Use # for a comment there.';
  return '';
}
function showPyError(e, fileName) {
  const raw = String(e && e.message || e);
  const lines = raw.trim().split('\n');
  const frames = [...raw.matchAll(/File "([^"]+)", line (\d+)/g)].filter((x) => x[1] === '<exec>' || x[1].startsWith('/home/pyodide/project/'));
  const lastFrame = frames[frames.length - 1];
  const where = lastFrame ? (lastFrame[1] === '<exec>' ? fileName : lastFrame[1].split('/').pop().replace(/\.py$/, LANGS.plus.ext)) : fileName;
  const lineNo = lastFrame ? Number(lastFrame[2]) : 0;
  const last = lines[lines.length - 1] || raw;
  const km = /^(\w+(?:Error|Exception|Exit|Interrupt|TooLong)?):\s*([\s\S]*)$/.exec(last);
  const kind = km ? km[1] : 'Error', msg = km ? km[2] : last;
  const file = fileByName(where, state.projects.plus);
  const lineText = lineNo && file ? (file.content.split('\n')[lineNo - 1] || '').trim() : '';
  const sameFile = where === fileName;
  showCard({ kind: 'runtime', title: kind + (sameFile || !lineNo ? '' : ` in ${where}`), message: msg, line: sameFile ? lineNo : 0, lineText, tip: pyTip(kind, msg, lineText), fixes: [] });
}
async function runPlus(f) {
  const translated = orangeToPython(f.content);
  if (translated.errors.length) {
    const x = translated.errors[0];
    showCard({ kind: 'syntax', title: x.msg, message: x.msg.replace(/`/g, ''), line: x.line, lineText: (f.content.split('\n')[x.line - 1] || '').trim(), fixes: [] });
    finished('Stopped because of a problem.');
    return;
  }
  setRunning(true); pyRunning = true;
  window.__orangeStop = false; stopWaiters.clear(); orangePressedPy.clear(); orangeClickPendingPy = false; pyEvents = [];
  try {
    const p = await ensurePython();
    if (window.__orangeStop) throw new Error('OrangeStopped');
    // the other files of the project, so `from player import Player` works
    const dir = '/home/pyodide/project';
    try { p.FS.mkdirTree(dir); } catch (e) { /* exists */ }
    for (const name of p.FS.readdir(dir)) { if (name !== '.' && name !== '..') { try { p.FS.unlink(dir + '/' + name); } catch (e) { /* folder */ } } }
    imageCache.clear();
    for (const file of state.projects.plus.files) {
      if (isImage(file)) {
        const img = new Image(); img.src = file.data;
        try { await img.decode(); } catch (e) { continue; }
        imageCache.set(file.name, { image: img, width: img.naturalWidth, height: img.naturalHeight });
        const bytes = Uint8Array.from(atob(file.data.split(',')[1] || ''), (c) => c.charCodeAt(0));
        p.FS.writeFile(dir + '/' + file.name, bytes);
      } else if (file.name.endsWith(LANGS.plus.ext) && file !== f) {
        const t = orangeToPython(file.content);
        p.FS.writeFile(dir + '/' + file.name.slice(0, -LANGS.plus.ext.length) + '.py', t.code);
      } else if (file !== f) p.FS.writeFile(dir + '/' + file.name, file.content);
    }
    await p.runPythonAsync(`import os, sys\nif ${JSON.stringify(dir)} not in sys.path: sys.path.insert(0, ${JSON.stringify(dir)})\nos.chdir(${JSON.stringify(dir)})\nfor _m in [k for k, v in list(sys.modules.items()) if getattr(v, '__file__', '') and str(v.__file__).startswith(${JSON.stringify(dir)})]:\n    del sys.modules[_m]\n_orange_begin()`);
    await p.runPythonAsync(translated.code);
    pyRunning = false; finished();
  } catch (e) {
    pyRunning = false;
    if (/OrangeStopped/.test(String(e && e.message || e))) { setRunning(false); term('Stopped.', 'muted'); }
    else if (!py) { setRunning(false); showCard({ kind: 'runtime', title: 'Python could not load', message: String(e && e.message || e), fixes: ['Orange+ needs Python. On the website it downloads the first time, so check your internet connection and try again.', 'The desktop app includes Python, so it works offline.'] }); term('Python could not load.', 'bad'); }
    else { setRunning(false); showPyError(e, f.name); term('Stopped because of a problem.', 'bad'); }
  } finally {
    $('inputForm').hidden = true;
  }
}

// ---------------------------------------------------------------- Ask Orange
const chat = [];
let ideasAsked = 0;
function renderChips() {
  const box = $('chips'); box.textContent = '';
  const list = state.lang === 'orange'
    ? ['Explain my code', 'Why is it not working?', 'Give me an idea', 'How do colors work?']
    : ['Explain my code', 'Why is it not working?', 'What is Orange+?', 'How do lists work?'];
  for (const q of list) { const b = el('button', '', q); b.type = 'button'; b.addEventListener('click', () => ask(q)); box.append(b); }
}
function plusAnswer(q) {
  const low = q.toLowerCase(), f = activeFile(), code = f && !isImage(f) ? f.content : '';
  if (/what is orange\+|orange plus|python/.test(low)) return { text: 'Orange+ is Orange with the power of Python. Every Orange keyword works (Write, claim, repeat, each, function, List;, item, Draw...), and so does all of Python: classes, dictionaries, f-strings, imports and pygame.\n\nBlocks without a colon are Orange-style and close with end. Blocks with a colon are Python-style and close by indenting back. You can mix them.\n\n```orange\nnames = ["Ada", "Sam"]\neach n in names\n    Write(f"Hi {n}")\nend\nfor n in names:\n    print(n.upper())\n```', intent: 'about' };
  if (/(explain|line by line|what does (my|this))/.test(low)) {
    if (!code.trim()) return { text: 'The file is empty, so there is nothing to explain yet.', intent: 'explain' };
    return { text: 'Here is what your code does, line by line (Orange keywords in detail; Python lines in short):\n\n' + explainCode(code).replace(/ - I am not sure what this line does\./g, ' - a Python line.'), intent: 'explain' };
  }
  if (/(error|wrong|broken|bug|not working|doesn'?t work|fix|problem)/.test(low)) {
    const errs = orangeToPython(code).errors;
    if (errs.length) return { text: `I found a problem on line ${errs[0].line}: ${errs[0].msg}`, intent: 'fix' };
    if (lastProblem) return { text: `The last run stopped with: ${lastProblem.title}: ${lastProblem.message}${lastProblem.line ? ' (line ' + lastProblem.line + ')' : ''}.\n\n${lastProblem.tip ? 'Tip: ' + lastProblem.tip : 'Check that line, and use Write() to see what your values really are.'}`, intent: 'fix' };
    return { text: 'I checked the Orange keywords and found no problems. Press Run: if Python finds a mistake, it shows a card in Output with the line and a tip, and I can explain it.', intent: 'fix' };
  }
  return null;
}
function ask(q) {
  q = q.trim(); if (!q) return;
  chat.push({ me: true, text: q });
  let r = state.lang === 'plus' ? plusAnswer(q) : null;
  if (!r) {
    const f = activeFile();
    r = answer(q, { code: state.lang === 'orange' && f && !isImage(f) ? f.content : '', problem: state.lang === 'orange' ? lastProblem : null, ideas: ideasAsked });
    if (r.intent === 'idea') ideasAsked++;
  }
  chat.push({ me: false, text: r.text });
  renderChat();
}
function renderChat() {
  const box = $('chat'); box.textContent = '';
  const hi = el('div', 'bot'); hi.append(el('div', 'who', 'Orange'), el('p', '', "Hi! I'm Orange, built into this app. I can explain your code, find what's wrong, explain any keyword, and give you ideas. I follow Orange's own rules and don't use the internet."));
  box.append(hi);
  for (const m of chat) {
    if (m.me) { box.append(el('div', 'me', m.text)); continue; }
    const b = el('div', 'bot'); b.append(el('div', 'who', 'Orange'));
    m.text.split('```').forEach((part, i) => {
      if (i % 2 === 0) { for (const para of part.split(/\n{2,}/)) if (para.trim()) { const p = el('p'); richText(p, para.trim()); b.append(p); } return; }
      const code = part.replace(/^[A-Za-z]*\n/, '').replace(/\n$/, '');
      b.append(el('pre', '', code));
      const acts = el('div', 'acts');
      const isOrangeCode = state.lang === 'orange';
      for (const [label, fn] of [
        ['Put in a new file', () => { if (!isOrangeCode && /(^|\n)\s*(page|heading|button|when)\b/.test(code)) setLang('orange'); newFile('idea', code); }],
        ['Run it', () => { newFile('idea', code); runProgram(); }],
      ]) { const btn = el('button', '', label); btn.type = 'button'; btn.addEventListener('click', fn); acts.append(btn); }
      b.append(acts);
    });
    box.append(b);
  }
  $('viewAsk').scrollTop = $('viewAsk').scrollHeight;
}
$('askForm').addEventListener('submit', (e) => { e.preventDefault(); const v = $('askInput').value; $('askInput').value = ''; ask(v); });

// ---------------------------------------------------------------- Learn: lessons, examples, keywords
function showLearn(which) {
  learnOpen = which;
  const box = $('learn'); box.textContent = '';
  const head = el('div', 'learnhead');
  head.append(el('h2', '', { lessons: 'Lessons', examples: 'Examples', keywords: 'Keywords' }[which]));
  const close = el('button', '', 'Close'); close.type = 'button'; close.addEventListener('click', () => { learnOpen = null; showView(currentView); });
  head.append(close); box.append(head);
  const item = (title, text, code, acts) => {
    const d = el('div', 'item'); d.append(el('b', '', title)); if (text) d.append(el('p', '', text)); if (code) d.append(el('pre', '', code));
    const a = el('div', 'acts');
    for (const [label, fn, primary] of acts) { const btn = el('button', primary ? 'primary' : '', label); btn.type = 'button'; btn.addEventListener('click', fn); a.append(btn); }
    d.append(a); box.append(d);
  };
  const tryIn = (lang, name, code) => () => { if (state.lang !== lang) setLang(lang); newFile(name, code); learnOpen = null; runProgram(); };
  if (which === 'lessons') {
    box.append(el('p', 'hint', 'Short lessons in Orange. Try it opens the lesson as a new file and runs it. Then change it and run it again!'));
    LESSONS.forEach((l, i) => item(l.title, l.text, l.code, [['Try it', tryIn('orange', 'lesson-' + (i + 1), l.code), true]]));
  } else if (which === 'examples') {
    box.append(el('h3', '', 'Orange'));
    IDEAS.forEach((it) => item(it.name, it.tip, null, [['Open and run', tryIn('orange', it.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), it.code), true]]));
    box.append(el('h3', '', 'Orange+'));
    PLUS_EXAMPLES.forEach((it) => item(it.name, it.text, null, [['Open and run', tryIn('plus', it.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), it.code), true]]));
  } else {
    const search = el('input'); search.type = 'search'; search.placeholder = 'Search keywords'; search.setAttribute('aria-label', 'Search keywords');
    box.append(search);
    const list = el('div'); box.append(list);
    const draw = () => {
      list.textContent = '';
      const q = search.value.trim().toLowerCase();
      for (const [w, d] of Object.entries(KEYWORD_DOCS)) {
        if (q && !w.toLowerCase().includes(q) && !d.summary.toLowerCase().includes(q)) continue;
        const it = el('div', 'item'); const c = el('code', '', w); it.append(c, el('p', '', d.summary), el('pre', '', d.example));
        const a = el('div', 'acts'); const add = el('button', '', 'Add to my code'); add.type = 'button';
        add.addEventListener('click', () => { const f = activeFile(); if (!f || isImage(f)) { toast('Open a code file first'); return; } const lineStart = ta.value.lastIndexOf('\n', ta.selectionStart - 1) + 1; const indent = /^[ \t]*/.exec(ta.value.slice(lineStart))[0]; const { text, cursor } = expandSnippet(state.lang === 'plus' ? d.snippet.replace(/\n {2}/g, '\n    ') : d.snippet, indent); const at = ta.selectionStart; insert(text); ta.setSelectionRange(at + cursor, at + cursor); });
        a.append(add); it.append(a); list.append(it);
      }
      if (!list.childElementCount) list.append(el('p', 'hint', 'No keyword matches that.'));
    };
    search.addEventListener('input', draw); draw();
  }
  showView(currentView);
  $('viewLearn').scrollTop = 0;
}

// ---------------------------------------------------------------- start
$('runKey').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ Enter' : 'Ctrl+Enter';
applyLook(); showActive(); resetGame(); renderChips(); renderChat(); showView('Game');
term(`Orange Studio ${VERSION}. Press Run (${$('runKey').textContent}) to start.`, 'muted');
// ---------------------------------------------------------------- the API the tools use
function filesOf(lang) { return state.projects[lang].files; }
// put a file's content in (from a teammate, the version history, an import ...); no 'edit' echo
function setFile(lang, name, fields) {
  const p = state.projects[lang];
  let f = p.files.find((x) => x.name === name);
  if (!f) { f = { name }; p.files.push(f); }
  delete f.kind; delete f.data; delete f.content;
  Object.assign(f, fields);
  if (lang === state.lang && p.active === name && !isImage(f) && ta.value !== f.content) {
    const a = ta.selectionStart, b = ta.selectionEnd;
    ta.value = f.content;
    ta.setSelectionRange(Math.min(a, ta.value.length), Math.min(b, ta.value.length));
    paint(); checkSoon();
  }
  if (lang === state.lang) { renderFiles(); renderTabs(); if (p.active === name && isImage(f)) paint(); }
  save();
  return f;
}
function removeFile(lang, name) {
  const p = state.projects[lang];
  if (!p.files.some((x) => x.name === name)) return;
  p.files = p.files.filter((x) => x.name !== name);
  p.open = p.open.filter((n) => n !== name);
  if (p.active === name) p.active = p.open[0] || null;
  if (lang === state.lang) showActive();
  save();
}
window.orangeStudioApi = {
  hooks, state, LANGS, $, el, toast, term, print, save,
  setBeforeRun: (fn) => { beforeRun = fn; },
  isRunning: () => running,
  lang: () => state.lang, setLang, proj, activeFile, filesOf, setFile, removeFile, isImage,
  newFile: (name, content, lang) => { if (lang && lang !== state.lang) setLang(lang); return newFile(name, content); },
  openFile, insert, replaceAll, editor: ta, area: $('area'), gotoLine, lineH, showView: (v) => { learnOpen = null; showView(v); },
  screen, runProgram, stopProgram, refresh: () => showActive(),
};
// ---- programs from the computer
// Desktop app: double-clicking a .orange or .orangeplus file (or "Open with Orange Studio") opens it here.
function openFromComputer(prog) {
  if (!prog || typeof prog.content !== 'string' || !/\.(orange|orangeplus)$/i.test(prog.name || '')) return;
  const lang = /\.orangeplus$/i.test(prog.name) ? 'plus' : 'orange';
  if (state.lang !== lang) setLang(lang);
  const same = fileByName(prog.name);
  let name = prog.name;
  if (!same) { setFile(lang, name, { content: prog.content }); emit('files', lang, { changed: [fileByName(name)] }); }
  else if (same.content !== prog.content) name = newFile(prog.name.replace(/\.[a-z]+$/i, ''), prog.content); // keep your Studio copy too
  openFile(name); showActive();
  term(`Opened ${prog.name} from your computer${name !== prog.name ? ` as ${name} (you already had a different ${prog.name} here)` : ''}. Use Save as… to save your changes back to a file.`, 'muted');
}
if (window.orangeDesktop && typeof window.orangeDesktop.onOpenFile === 'function') window.orangeDesktop.onOpenFile(openFromComputer);
// Installed web app: .orange and .orangeplus files opened with Orange Studio (double-click, "Open with")
if ('launchQueue' in window && window.launchQueue && typeof window.launchQueue.setConsumer === 'function') {
  window.launchQueue.setConsumer(async (params) => {
    for (const handle of (params && params.files) || []) {
      try {
        const file = await handle.getFile();
        if (file.size <= 2 * 1024 * 1024) openFromComputer({ name: file.name, content: await file.text() });
      } catch (e) { /* a file we can't read is skipped */ }
    }
  });
}
if (LAUNCH) {
  $('stSaved').textContent = 'Not saved here: edit the file in your editor';
  term(`Running ${LAUNCH.main} for the orange command. Edit the file in your own editor and run it again, or change it here to try things out.`, 'muted');
  setTimeout(() => runProgram(), 50);
}
window.orangeStudio = { version: VERSION, state, runProgram, stopProgram, setLang, ask }; // handy for testing
})();
