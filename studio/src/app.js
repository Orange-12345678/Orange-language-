// Orange Studio: the projects screen, and inside a project the Script, Model and Animate sections,
// importing, saving, Team and Settings.
import { store, newProject, openProject, kindOf, isText, FOLDERS, cleanName } from './storage.js';
import { Editor, problemsOf } from './editor.js';
import { Engine, loadGLTF, loadOBJ, hitBox, hitPlaneY, colorHex, parseColor } from './engine3d.js';
import { Scene, SHAPE_TYPES } from './scene.js';
import { Runner } from './runner.js';
import { Team, colorOf, formatCode, cleanCode } from './team.js';
import { ICONS } from './icons.js';
import { TOOLBOX, SCRIPT_KINDS, starter } from './toolbox.js';
import { SETTINGS as OBJ_SETTINGS, defaultSettings } from './scene.js';
import { shapesToGLTF } from './modelsave.js';

const RAW_VERSION = '__VERSION__';
// 1.0.0-alpha is shown as v1.0 alpha
const VERSION = (() => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-([a-z]+)\.?(\d*))?/.exec(RAW_VERSION); if (!m) return RAW_VERSION; return `v${m[1]}.${m[2]}${m[3] !== '0' ? '.' + m[3] : ''}${m[4] ? ' ' + m[4] + (m[5] ? ' ' + m[5] : '') : ''}`; })();
const LEARN_URL = 'https://orange-12345678.github.io/Orange-language-/learn.html';
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const icon = (name) => { const i = el('i'); i.dataset.i = name; i.innerHTML = ICONS[name] || ''; return i; };
const fillIcons = (root = document) => { for (const i of root.querySelectorAll('i[data-i]')) if (!i.firstChild) i.innerHTML = ICONS[i.dataset.i] || ''; };
const langOf = (path) => (/\.orangeplus$/i.test(path) ? 'plus' : 'orange');
const base = (p) => p.split('/').pop();
const ago = (t) => { if (!t) return ''; const s = (Date.now() - t) / 1000; return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} hours ago` : `${Math.round(s / 86400)} days ago`; };
let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); }

// ------------------------------------------------------------------ settings and appearance
const ACCENTS = { orange: '#c84a05', blue: '#2563eb', green: '#15803d', purple: '#7c3aed', pink: '#be185d' };
let settings = { theme: 'dark', accent: 'orange', font: 14, zoom: 100, lines: true, grid: true, autosave: true, glass: true, shadows: true, updateMode: 'ask', skipVersion: '', name: '', firebase: '', parent: null, toolbox: [] };
async function loadSettings() { try { settings = { ...settings, ...(await store.getSettings()) }; } catch (e) { /* defaults */ } applySettings(); }
function saveSettings() { store.setSettings(settings).catch(() => {}); applySettings(); }
function applySettings() {
  const b = document.body;
  b.classList.toggle('light', settings.theme === 'light');
  for (const a of Object.keys(ACCENTS)) b.classList.toggle('acc-' + a, settings.accent === a && a !== 'orange');
  b.classList.toggle('nolines', !settings.lines);
  b.classList.toggle('glass', settings.glass !== false);
  document.documentElement.style.setProperty('--code-size', settings.font + 'px');
  document.documentElement.style.zoom = settings.zoom === 100 ? '' : settings.zoom + '%';
  if (engine) { engine.showGrid = settings.grid; engine.look = settings.theme === 'light' ? 'light' : 'dark'; engine.shadows = settings.shadows !== false; }
}
function openSettings() {
  const d = $('settingsDlg');
  const seg = $('setTheme');
  for (const b of seg.children) { b.setAttribute('aria-checked', String(b.dataset.v === settings.theme)); b.onclick = () => { settings.theme = b.dataset.v; saveSettings(); openSettings(); }; }
  const sw = $('setAccent'); sw.textContent = '';
  for (const [name, c] of Object.entries(ACCENTS)) {
    const b = el('button', 'swatch'); b.type = 'button'; b.style.background = c; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name); b.setAttribute('aria-checked', String(settings.accent === name));
    b.onclick = () => { settings.accent = name; saveSettings(); openSettings(); };
    sw.append(b);
  }
  $('setFont').value = settings.font; $('fontVal').textContent = settings.font;
  $('setZoom').value = settings.zoom; $('zoomVal').textContent = settings.zoom + '%';
  $('setLines').checked = settings.lines; $('setGrid').checked = settings.grid; $('setAutosave').checked = settings.autosave; $('setGlass').checked = settings.glass !== false; $('setShadows').checked = settings.shadows !== false; if ($('setUpdateMode')) $('setUpdateMode').value = updateMode();
  $('setName').value = settings.name; $('setFirebase').value = settings.firebase;
  $('aboutText').textContent = `Orange Studio ${VERSION} (${RAW_VERSION}). Projects are saved in ${store.where}. Orange and Orange+ are free for everyone.`;
  if (!d.open) d.showModal();
}
$('setFont').oninput = (e) => { settings.font = +e.target.value; $('fontVal').textContent = settings.font; saveSettings(); if (editor) editor.paint(); };
$('setZoom').onchange = (e) => { settings.zoom = +e.target.value; $('zoomVal').textContent = settings.zoom + '%'; saveSettings(); };
$('setZoom').oninput = (e) => { $('zoomVal').textContent = e.target.value + '%'; };
$('setLines').onchange = (e) => { settings.lines = e.target.checked; saveSettings(); };
$('setGlass').onchange = (e) => { settings.glass = e.target.checked; saveSettings(); };
$('setShadows').onchange = (e) => { settings.shadows = e.target.checked; saveSettings(); };
if ($('setUpdateMode')) $('setUpdateMode').onchange = (e) => { settings.updateMode = e.target.value; delete settings.updates; saveSettings(); };

// ---- updates (desktop app). Modes: 'ask' shows a banner, 'auto' downloads by itself and installs when you close, 'off' never checks
function updateMode() { return settings.updateMode || (settings.updates === false ? 'off' : 'ask'); }
const prettyV = (v) => v.replace(/^(\d+)\.(\d+)\.0(?=$|-)/, '$1.$2').replace(/-([a-z]+)\.?/, ' $1 ').trim();
let upd = null;
function updateBar() {
  let bar = $('updateBar');
  if (!bar) { bar = el('div', 'updatebar'); bar.id = 'updateBar'; bar.setAttribute('role', 'status'); document.body.append(bar); }
  bar.textContent = ''; return bar;
}
function btn(label, cls, fn) { const b = el('button', 'btn small ' + cls, label); b.type = 'button'; b.onclick = fn; return b; }
function showUpdate(u, state = 'new') {
  upd = u;
  const bar = updateBar();
  const t = el('span', 'grow col0');
  const later = el('button', 'x'); later.type = 'button'; later.setAttribute('aria-label', 'Later'); later.title = 'Later'; later.append(icon('x')); later.onclick = () => bar.remove();
  if (state === 'downloading') {
    t.append(el('b', '', `Getting Orange Studio v${prettyV(u.latest)}…`), el('small', '', ' You can keep working.'));
    const pr = el('div', 'uprog'); pr.append(el('i')); pr.id = 'updProg'; t.append(pr);
    bar.append(t);
  } else if (state === 'ready') {
    t.append(el('b', '', `v${prettyV(u.latest)} is ready.`), el('small', '', ' It installs when you close Orange Studio, or restart now.'));
    bar.append(t, btn('What\'s new', '', () => whatsNew(u)), btn('Restart now', 'accent', () => installNow()), later);
  } else {
    t.append(el('b', '', `Orange Studio v${prettyV(u.latest)} is out!`), el('small', '', u.canInstall ? ` You have v${prettyV(u.current)}. It takes one click, and your projects stay safe.` : ` You have v${prettyV(u.current)}. ${u.why || ''}`));
    bar.append(t, btn('What\'s new', '', () => whatsNew(u)));
    if (u.canInstall) bar.append(btn('Skip this version', '', () => { settings.skipVersion = u.latest; saveSettings(); bar.remove(); toast('Skipped. Check for Updates in the Help menu any time.'); }), btn(`Update${u.size ? ' (' + Math.max(1, Math.round(u.size / 1048576)) + ' MB)' : ''}`, 'accent', () => installNow()));
    else bar.append(btn('Download', 'accent', () => window.orangeFiles.openDownload()));
    bar.append(later);
  }
  fillIcons(bar);
}
function whatsNew(u) {
  const lines = String(u.notes || 'No notes for this version.').split(/\r?\n/).map((l) => esc(l.replace(/^#+\s*/, ''))).map((l) => (/^[-*]\s/.test(l) ? '• ' + l.slice(2) : l));
  info(`What's new in v${prettyV(u.latest)}`, `<p>${lines.join('<br>')}</p><p class="tiny">You have v${esc(prettyV(u.current))}. Updating keeps all your projects and settings.</p>`);
}
async function installNow() {
  if (!upd) return;
  if (P) await saveAll(true);
  showUpdate(upd, 'downloading');
  try { await window.orangeFiles.installUpdate('now'); updateBar().append(el('b', '', 'Restarting with the new version…')); }
  catch (err) { const bar = updateBar(); bar.append(el('span', 'grow', 'The update did not install: ' + (err.message || err).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')), btn('Download instead', 'accent', () => window.orangeFiles.openDownload())); }
}
if (window.orangeFiles && window.orangeFiles.onUpdateProgress) window.orangeFiles.onUpdateProgress((p) => { const b = document.querySelector('#updProg i'); if (b) b.style.width = p.pct + '%'; });
async function checkUpdates(byHand = false) {
  if (!window.orangeFiles || !window.orangeFiles.checkUpdate) { if (byHand) info('Updates', '<p>In your web browser you always get the newest Orange Studio. The app checks for updates by itself.</p>'); return; }
  try {
    const u = await window.orangeFiles.checkUpdate();
    if (!u.newer) { if (byHand) toast(`You have the newest Orange Studio (${VERSION})`); return; }
    if (!byHand && settings.skipVersion === u.latest) return;
    if (!byHand && updateMode() === 'auto' && u.canInstall) {
      showUpdate(u, 'downloading');
      try { await window.orangeFiles.installUpdate('quit'); showUpdate(u, 'ready'); } catch (err) { showUpdate(u); }
      return;
    }
    showUpdate(u);
  } catch (err) { if (byHand) toast('Could not check for updates. Are you online?'); }
}
$('setGrid').onchange = (e) => { settings.grid = e.target.checked; saveSettings(); };
$('setAutosave').onchange = (e) => { settings.autosave = e.target.checked; saveSettings(); };
$('setName').onchange = (e) => { settings.name = e.target.value.trim().slice(0, 24); saveSettings(); };
$('setFirebase').onchange = (e) => { settings.firebase = e.target.value.trim(); saveSettings(); };
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => b.closest('dialog').close());
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

// a small "type a name" window
function ask(title, label, value = '', note = '') {
  return new Promise((res) => {
    const d = $('askDlg');
    $('askTitle').textContent = title; $('askLabel').textContent = label; $('askInput').value = value; $('askNote').textContent = note;
    const done = (v) => { d.close(); $('askForm').onsubmit = null; $('askCancel').onclick = null; res(v); };
    $('askForm').onsubmit = (e) => { e.preventDefault(); done($('askInput').value.trim() || null); };
    $('askCancel').onclick = () => done(null);
    d.onclose = () => res(null);
    d.showModal(); $('askInput').select();
  });
}
function info(title, html) { $('infoTitle').textContent = title; $('infoBody').innerHTML = html; $('infoDlg').showModal(); }

// ------------------------------------------------------------------ the projects screen
let pickLang = 'orange';
function setPickLang(l) {
  pickLang = l;
  for (const b of document.querySelectorAll('.lang')) b.setAttribute('aria-checked', String(b.dataset.lang === l));
  $('createBtn').textContent = `Create ${l === 'plus' ? 'Orange+' : 'Orange'} project`;
}
for (const b of document.querySelectorAll('.lang')) b.addEventListener('click', () => setPickLang(b.dataset.lang));
async function showHome() {
  $('work').hidden = true; $('home').hidden = false;
  $('versionText').textContent = 'Orange Studio ' + VERSION;
  renderStarters(); heroLoop();
  $('whereText').textContent = store.kind === 'desktop' ? 'Your projects are folders on this computer.' : 'In a web browser, projects are saved in this browser. Get the app to save them as folders.';
  $('saveIn').textContent = settings.parent || (store.kind === 'desktop' ? store.where : 'This web browser');
  $('changeFolder').hidden = store.kind !== 'desktop';
  $('openFolder').hidden = store.kind !== 'desktop';
  let list = [];
  try { list = await store.listProjects(); } catch (e) { toast('Could not read your projects: ' + e.message); }
  const q = $('search').value.trim().toLowerCase();
  const grid = $('projectGrid'); grid.textContent = '';
  for (const p of list.filter((x) => !q || x.name.toLowerCase().includes(q))) {
    const b = el('button', 'pcard'); b.type = 'button';
    const th = el('span', 'pthumb' + (p.language === 'plus' ? ' plus' : '')); th.insertAdjacentHTML('beforeend', '<svg class="plogo" viewBox="0 0 32 32"><use href="#logo"/></svg>');
    const tag = el('span', 'tag' + (p.language === 'plus' ? ' plus' : ''), p.language === 'plus' ? 'Orange+' : 'Orange'); th.append(tag);
    const meta = el('span', 'pmeta'); meta.append(el('b', '', p.name), el('span', '', `Edited ${ago(p.modified)}`), el('span', 'mono', p.where || ''));
    b.append(th, meta);
    b.addEventListener('click', () => openWork(p.path));
    grid.append(b);
  }
  fillIcons(grid);
  $('noProjects').hidden = list.length > 0;
}
$('search').addEventListener('input', () => showHome());
// ---- Home: "Start here" projects (each one opens ready to Play)
const tb = (id) => (TOOLBOX.find((t) => t.id === id) || {}).code || '';
const ART = {
  hello: '<svg viewBox="0 0 250 118" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="ga" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd2a8"/><stop offset="1" stop-color="#ffb0c8"/></linearGradient></defs><rect width="250" height="118" fill="url(#ga)"/><rect x="30" y="26" width="190" height="66" rx="12" fill="#fff" opacity=".85"/><text x="46" y="54" font-family="ui-monospace,monospace" font-size="13" fill="#c2510f" font-weight="700">Write(</text><text x="98" y="54" font-family="ui-monospace,monospace" font-size="13" fill="#1c2333">"Hello!"</text><text x="160" y="54" font-family="ui-monospace,monospace" font-size="13" fill="#c2510f" font-weight="700">)</text><rect x="46" y="66" width="60" height="8" rx="4" fill="#f26a1b" opacity=".35"/><rect x="112" y="66" width="38" height="8" rx="4" fill="#2563eb" opacity=".25"/></svg>',
  ball: '<svg viewBox="0 0 250 118" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe6ff"/><stop offset="1" stop-color="#fff1e3"/></linearGradient></defs><rect width="250" height="118" fill="url(#gb)"/><path d="M40 90 Q90 10 140 50" stroke="#f26a1b" stroke-width="2" stroke-dasharray="3 5" fill="none" opacity=".6"/><circle cx="142" cy="50" r="13" fill="#f26a1b"/><circle cx="137" cy="45" r="4" fill="#fff" opacity=".6"/><rect x="100" y="96" width="70" height="9" rx="4.5" fill="#2563eb"/><text x="16" y="24" font-family="system-ui" font-size="12" font-weight="700" fill="#1c2333">Score: 7</text></svg>',
  page: '<svg viewBox="0 0 250 118" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gc" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d7f5e3"/><stop offset="1" stop-color="#cfe6ff"/></linearGradient></defs><rect width="250" height="118" fill="url(#gc)"/><rect x="40" y="18" width="170" height="84" rx="10" fill="#fff"/><rect x="40" y="18" width="170" height="16" rx="8" fill="#eef2f7"/><circle cx="52" cy="26" r="3" fill="#ff6b5e"/><circle cx="62" cy="26" r="3" fill="#fbbf24"/><circle cx="72" cy="26" r="3" fill="#22c55e"/><rect x="56" y="44" width="90" height="10" rx="5" fill="#1c2333" opacity=".8"/><rect x="56" y="66" width="64" height="22" rx="8" fill="#f26a1b"/><text x="133" y="82" font-family="system-ui" font-size="12" font-weight="700" fill="#16a34a">12 clicks</text></svg>',
  browser: '<svg viewBox="0 0 250 118" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc9a3"/><stop offset=".55" stop-color="#ffb8d6"/><stop offset="1" stop-color="#b9d8ff"/></linearGradient></defs><rect width="250" height="118" fill="url(#gd)"/><rect x="28" y="16" width="194" height="88" rx="14" fill="#fff" opacity=".55" stroke="#fff"/><rect x="40" y="27" width="128" height="18" rx="9" fill="#fff"/><circle cx="52" cy="36" r="4" fill="none" stroke="#98a2b3" stroke-width="2"/><rect x="62" y="33" width="60" height="6" rx="3" fill="#cbd2dc"/><rect x="174" y="27" width="36" height="18" rx="9" fill="#f26a1b"/><rect x="40" y="54" width="170" height="40" rx="8" fill="#fff" opacity=".9"/><rect x="50" y="62" width="80" height="7" rx="3.5" fill="#2563eb" opacity=".6"/><rect x="50" y="75" width="120" height="5" rx="2.5" fill="#cbd2dc"/><rect x="50" y="84" width="96" height="5" rx="2.5" fill="#cbd2dc"/></svg>',
};
const STARTERS = [
  { id: 'hello', name: 'Hello, Orange', note: 'Your first lines: Write, repeat and claim.', chip: 'Beginner', code: "// Your first Orange program. Press Play!\nname = \"Orange\"\nWrite(\"Hello, \" + name + \"!\")\nrepeat(3)\n  Write(\"Orange is fun\")\nend\nclaim name == \"Orange\"\n  Write(\"You are ready to make something.\")\nend\n" },
  { id: 'ball', name: 'Bounce game', note: 'Keep the ball up with the arrow keys. Change its speed and colours.', chip: 'Game', code: "// Bounce the ball with the paddle. Arrow keys move it.\ncanvas(480, 320)\nx = 240\ny = 60\ndx = 3\ndy = 3\npad = 200\nforever\n  claim key.down(\"left\")\n    pad = pad - 7\n  end\n  claim key.down(\"right\")\n    pad = pad + 7\n  end\n  x = x + dx\n  y = y + dy\n  claim x < 12 or x > 468\n    dx = 0 - dx\n  end\n  claim y < 12\n    dy = 0 - dy\n  end\n  claim y > 286 and x > pad and x < pad + 90\n    dy = 0 - dy\n    score.add(1)\n    sound.play(\"coin\")\n  end\n  claim y > 330\n    x = 240\n    y = 60\n    score.reset()\n  end\n  Draw.rect(0, 0, 480, 320, \"#fff4e6\")\n  Draw.circle(x, y, 12, \"#f26a1b\")\n  Draw.rect(pad, 296, 90, 12, \"#2563eb\")\n  Draw.text(\"Score: \" + score.value, 14, 26, \"#14202e\")\nend\n" },
  { id: 'page', name: 'Click counter page', note: 'A little web page with a button that counts.', chip: 'Web page', code: tb('page') },
  { id: 'browser', name: 'Mini browser', note: 'A search bar, your own search index and a web view.', chip: 'Browser Kit', code: tb('browser-start') },
];
function renderStarters() {
  const box = $('starters'); if (!box || box.childElementCount) return;
  for (const st of STARTERS) {
    const b = el('button', 'starter'); b.type = 'button'; b.dataset.starter = st.id;
    const art = el('span', 'art'); art.innerHTML = ART[st.id];
    const body = el('span', 'sbody'); body.append(el('b', '', st.name), el('span', '', st.note), el('em', 'chip', st.chip));
    b.append(art, body);
    b.addEventListener('click', async () => {
      try {
        const path = await newProject({ name: st.name, language: 'orange', parent: settings.parent });
        await store.write(path, 'scripts/main.orange', st.code);
        await openWork(path);
      } catch (err) { toast('Could not make the project: ' + err.message); }
    });
    box.append(b);
  }
}

// ---- Home: the hero preview, a pixel orange bouncing on a bright floor
let heroRaf = 0;
function heroLoop() {
  const cv = $('heroCanvas'); if (!cv) return;
  const g = cv.getContext('2d'), W = cv.width, H = cv.height;
  const src = document.querySelector('#logo image');
  const img = new Image(); if (src) img.src = src.getAttribute('href');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t0 = performance.now();
  const frame = (now) => {
    if ($('home').hidden) { heroRaf = 0; return; }
    const t = (now - t0) / 1000;
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#bfe0ff'); sky.addColorStop(.62, '#ffe9d6'); sky.addColorStop(1, '#ffd6bf');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const sun = g.createRadialGradient(W * .8, H * .22, 4, W * .8, H * .22, 120); sun.addColorStop(0, 'rgba(255,255,255,.95)'); sun.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) { const cx = ((t * (10 + i * 6) + i * 190) % (W + 160)) - 80, cy = 46 + i * 30; g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(cx, cy, 44, 13, 0, 0, Math.PI * 2); g.ellipse(cx + 22, cy - 8, 26, 12, 0, 0, Math.PI * 2); g.fill(); }
    const floor = H * .8;
    g.fillStyle = 'rgba(242,106,27,.14)'; g.fillRect(0, floor, W, H - floor);
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, floor); g.lineTo(W, floor); g.stroke();
    const ph = still ? .35 : (t * 1.15) % 1, hgt = 4 * ph * (1 - ph);
    const size = 92, squash = hgt < .08 ? 1 + (.08 - hgt) * 3 : 1;
    const x = W * .42, y = floor - size / 2 - hgt * 150;
    g.fillStyle = `rgba(120,60,20,${.18 - hgt * .1})`; g.beginPath(); g.ellipse(x, floor + 4, size * .42 * (1.1 - hgt * .4), 8, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(x, y + (squash - 1) * size * .3); g.scale(squash, 1 / squash); g.rotate(Math.sin(t * 2.3) * .08);
    g.imageSmoothingEnabled = false;
    if (img.complete && img.naturalWidth) g.drawImage(img, -size / 2, -size / 2, size, size);
    else { g.fillStyle = '#f26a1b'; g.beginPath(); g.arc(0, 0, size / 2.4, 0, Math.PI * 2); g.fill(); }
    g.restore();
    for (let i = 0; i < 6; i++) { const a = t * 1.6 + i; const sx = W * .42 + Math.cos(a) * 150, sy = H * .4 + Math.sin(a * 1.3) * 70; g.fillStyle = `rgba(255,255,255,${.5 + .4 * Math.sin(t * 3 + i)})`; g.beginPath(); g.arc(sx, sy, 2.5, 0, Math.PI * 2); g.fill(); }
    if (!still) heroRaf = requestAnimationFrame(frame);
  };
  cancelAnimationFrame(heroRaf); heroRaf = requestAnimationFrame(frame);
}
$('heroLearn').onclick = () => window.open(LEARN_URL, '_blank', 'noopener');
$('heroNew').onclick = (e) => { e.preventDefault(); $('newName').focus(); $('newTitle').scrollIntoView({ behavior: 'smooth', block: 'center' }); };

$('navLearn').onclick = () => window.open(LEARN_URL, '_blank', 'noopener');
$('navSettings').onclick = openSettings;
$('newForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = cleanName($('newName').value) || 'My project';
  try { const path = await newProject({ name, language: pickLang, parent: settings.parent }); $('newName').value = ''; await openWork(path); }
  catch (err) { toast('Could not make the project: ' + err.message); }
});
$('changeFolder').onclick = async () => { const f = await store.chooseFolder(); if (f) { settings.parent = f; saveSettings(); $('saveIn').textContent = f; } };
$('openFolder').onclick = async () => { const f = await store.chooseFolder(); if (f) openWork(f); };
$('joinCode').addEventListener('input', (e) => { const c = cleanCode(e.target.value); e.target.value = c.length > 4 ? c.slice(0, 4) + ' ' + c.slice(4) : c; });
$('joinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = cleanCode($('joinCode').value);
  if (code.length !== 8) { toast('A team code has 8 letters and numbers.'); return; }
  if (!settings.name) { const n = await ask('Your name', 'What should your friends see?', '', 'You can change it later in Settings.'); if (!n) return; settings.name = n.slice(0, 24); saveSettings(); }
  try {
    const meta = await team.peek(code);
    const path = await newProject({ name: meta.name || 'Team project', language: meta.language || 'orange', parent: settings.parent });
    await store.remove(path, meta.language === 'plus' ? 'scripts/main.orangeplus' : 'scripts/main.orange').catch(() => {});
    await openWork(path, { joinCode: code });
  } catch (err) { toast(err.message); }
});

// ------------------------------------------------------------------ inside a project
let P = null;          // { path, meta, files: [paths] }
const texts = new Map();   // path -> text of open/loaded text files
const dirty = new Set();   // paths changed since the last save
let tabs = [], active = null, section = 'script';
let scene = new Scene(), engine = null, editor = null, runner = null, selected = null, tool = 'move';
let playScene = null; // a copy of the scene while a program plays

async function readText(path) { if (texts.has(path)) return texts.get(path); const t = await store.readText(P.path, path); texts.set(path, t); return t; }
function markDirty(path) {
  dirty.add(path);
  $('saveState').className = 'mono tiny dirty'; $('saveState').textContent = '● Not saved yet';
  renderTabs();
  if (settings.autosave) { clearTimeout(markDirty.t); markDirty.t = setTimeout(() => saveAll(true), 1500); }
}
async function saveAll(quiet) {
  if (!P) return;
  try {
    for (const path of [...dirty]) {
      if (path === 'scene.json') await store.write(P.path, 'scene.json', scene.toJSON());
      else if (texts.has(path)) await store.write(P.path, path, texts.get(path));
      dirty.delete(path);
    }
    P.meta.modified = Date.now();
    await store.write(P.path, 'orange-project.json', JSON.stringify(P.meta, null, 2));
    $('saveState').className = 'mono tiny'; $('saveState').innerHTML = ''; $('saveState').append(icon('check'), document.createTextNode(store.kind === 'desktop' ? ' Saved to your computer' : ' Saved in this browser'));
    renderTabs();
    if (!quiet) toast('Saved');
  } catch (e) { toast('Could not save: ' + e.message); }
}
function sceneChanged() {
  markDirty('scene.json');
  if (team.on) team.publish('scene.json', scene.toJSON());
  renderTree(); renderInspector();
}

async function openWork(path, { joinCode } = {}) {
  try { P = await openProject(path); } catch (e) { toast('Could not open the project: ' + e.message); return; }
  texts.clear(); dirty.clear(); tabs = []; active = null; selected = null;
  scene = new Scene(); scene.load(P.scene || null);
  scene.models.clear();
  $('home').hidden = true; $('work').hidden = false;
  $('projName').textContent = P.meta.name; $('stProject').textContent = P.meta.name; $('stVersion').textContent = 'Orange Studio ' + VERSION;
  document.title = P.meta.name + ' · Orange Studio';
  setupEngine();
  await loadModels(); await loadOwnClips();
  renderFiles(); renderTree();
  const main = P.files.includes(P.meta.main) ? P.meta.main : P.files.find((f) => kindOf(f) === 'script');
  if (main) await openTab(main);
  else showActive();
  setSection('script');
  await saveAll(true);
  if (joinCode) joinTeam(joinCode);
}
function closeWork() {
  if (runner) runner.stop(true);
  if (team.on) team.leave();
  saveAll(true).then(() => { P = null; document.title = 'Orange Studio'; showHome(); });
}

// ---- kinds of scripts (Script, DataScript, ServiceScript, ObjectScript), kept in orange-project.json
function scriptInfo(path) { const x = (P && P.meta.scripts && P.meta.scripts[path]) || {}; return { type: x.type || 'script', object: x.object || '', enabled: x.enabled !== false }; }
function setScriptInfo(path, info) { P.meta.scripts ||= {}; P.meta.scripts[path] = { ...scriptInfo(path), ...info }; markDirty('orange-project.json'); renderFiles(); showPropBar(); }
function showPropBar() {
  const bar = $('propBar');
  if (!active || kindOf(active) !== 'script') { bar.hidden = true; return; }
  const info = scriptInfo(active);
  bar.hidden = false;
  $('pbKind').value = info.type;
  const sel = $('pbObj'); sel.textContent = '';
  for (const o of scene.objects()) { const op = el('option', '', o.name); op.value = o.name; sel.append(op); }
  if (info.object && !scene.byName(info.object)) { const op = el('option', '', info.object + ' (not in the scene)'); op.value = info.object; sel.append(op); }
  sel.value = info.object;
  $('pbObjBox').hidden = info.type !== 'object';
  $('pbOn').checked = info.enabled;
  $('pbOn').parentElement.hidden = info.type === 'script';
  $('pbNote').textContent = SCRIPT_KINDS[info.type].note;
}
$('pbKind').onchange = (e) => { const t = e.target.value; setScriptInfo(active, { type: t, object: t === 'object' ? (scriptInfo(active).object || (selected && selected.type !== 'camera' ? selected.name : (scene.objects()[1] || {}).name || '')) : '' }); };
$('pbObj').onchange = (e) => setScriptInfo(active, { object: e.target.value });
$('pbOn').onchange = (e) => setScriptInfo(active, { enabled: e.target.checked });

// ---- the project's files
const GROUPS = [['script', 'SCRIPTS', 'code'], ['model', 'MODELS', 'cube'], ['animation', 'ANIMATIONS', 'film'], ['image', '2D', 'image'], ['sound', 'SOUNDS', 'sound'], ['other', 'OTHER', 'folder']];
// folders in a project: each kind of file has its home folder (scripts/, models/...) and can have folders inside it
const homeOf = (kind) => FOLDERS[kind] || 'other';
const dirOf = (f) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '');
function foldersFor(kind) {
  const set = new Set([homeOf(kind)]);
  for (const f of P.files) if (kindOf(f) === kind && dirOf(f)) set.add(dirOf(f));
  for (const d of (P.meta.folders || [])) if (d === homeOf(kind) || d.startsWith(homeOf(kind) + '/')) set.add(d);
  return [...set].sort((a, b) => (a === homeOf(kind) ? -1 : b === homeOf(kind) ? 1 : a.localeCompare(b)));
}
let dragFile = null;
function dropTarget(node, folder, kind) {
  node.addEventListener('dragover', (e) => { if (dragFile && kindOf(dragFile) === kind && dirOf(dragFile) !== folder) { e.preventDefault(); node.classList.add('drop'); } });
  node.addEventListener('dragleave', () => node.classList.remove('drop'));
  node.addEventListener('drop', (e) => { e.preventDefault(); node.classList.remove('drop'); const f = dragFile; dragFile = null; if (f) moveFile(f, folder + '/' + base(f)); });
}
function fileRow(f, kind, ic, depth) {
  const row = el('div', 'frow2 k-' + (kind === 'script' && langOf(f) === 'plus' ? 'plus' : kind) + (f === active ? ' on' : ''));
  row.setAttribute('role', 'button'); row.tabIndex = 0; row.title = f; row.draggable = true;
  if (depth) row.style.paddingLeft = (8 + depth * 14) + 'px';
  const sinfo = kind === 'script' ? scriptInfo(f) : null;
  row.append(icon(sinfo ? SCRIPT_KINDS[sinfo.type].icon : ic), el('span', 'n', base(f)));
  if (sinfo && sinfo.type !== 'script') { const badge = el('span', 'badge b-' + sinfo.type, sinfo.type === 'object' ? sinfo.object || 'object' : SCRIPT_KINDS[sinfo.type].label.replace('Script', '')); badge.title = SCRIPT_KINDS[sinfo.type].label; row.append(badge); }
  if (sinfo && !sinfo.enabled && sinfo.type !== 'script') row.classList.add('off');
  for (const [uid, m] of Object.entries(team.members)) if (uid !== team.uid && m.cursor && m.cursor.path === f) { const w = el('span', 'who', (m.name || '?')[0].toUpperCase()); w.style.background = colorOf(uid); w.title = m.name + ' is here'; row.append(w); }
  const more = el('button', 'more'); more.type = 'button'; more.setAttribute('aria-label', 'More for ' + base(f)); more.setAttribute('aria-haspopup', 'menu'); more.textContent = '⋯';
  more.addEventListener('click', (e) => { e.stopPropagation(); fileMenu(f, more); });
  row.append(more);
  const open = () => openFile(f);
  row.addEventListener('click', open);
  row.addEventListener('contextmenu', (e) => { e.preventDefault(); fileMenu(f, row, e); });
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); else if (e.key === 'Delete' || (e.key === 'Backspace' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); deleteFile(f); } else if (e.key === 'F2') renameFile(f); });
  row.addEventListener('dragstart', (e) => { dragFile = f; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', f); row.classList.add('dragging'); });
  row.addEventListener('dragend', () => { row.classList.remove('dragging'); dragFile = null; });
  return row;
}
function renderFiles() {
  const box = $('fileGroups'); box.textContent = '';
  for (const [kind, title, ic] of GROUPS) {
    const files = P.files.filter((f) => kindOf(f) === kind);
    if (!files.length && kind === 'other') continue;
    const g = el('div', 'group');
    const h = el('div', 'ghead'); h.append(document.createTextNode(title), el('span', '', String(files.length)));
    if (kind !== 'other') {
      const nf = el('button', 'gadd'); nf.type = 'button'; nf.title = 'New folder in ' + homeOf(kind); nf.setAttribute('aria-label', 'New folder in ' + title.toLowerCase()); nf.append(icon('folder'));
      nf.onclick = (e) => { e.stopPropagation(); newFolder(kind); };
      h.append(nf);
      dropTarget(h, homeOf(kind), kind);
    }
    g.append(h);
    for (const folder of kind === 'other' ? [''] : foldersFor(kind)) {
      const inHere = files.filter((f) => (kind === 'other' ? true : dirOf(f) === folder));
      const depth = folder && folder !== homeOf(kind) ? folder.split('/').length - 1 : 0;
      if (depth) {
        const fh = el('div', 'frow2 folder'); fh.style.paddingLeft = (8 + (depth - 1) * 14) + 'px'; fh.title = folder;
        fh.append(icon('folder'), el('span', 'n', folder.split('/').pop()));
        const more = el('button', 'more'); more.type = 'button'; more.textContent = '⋯'; more.setAttribute('aria-label', 'More for folder ' + folder.split('/').pop());
        more.onclick = (e) => { e.stopPropagation(); folderMenu(folder, kind, more); };
        fh.append(more); dropTarget(fh, folder, kind);
        fh.addEventListener('contextmenu', (e) => { e.preventDefault(); folderMenu(folder, kind, fh, e); });
        g.append(fh);
        if (!inHere.length) { const em = el('div', 'tiny muted fempty', 'Empty: drag files here'); em.style.paddingLeft = (30 + (depth - 1) * 14) + 'px'; g.append(em); }
      }
      // files that sit outside the home folder (like a script at the top of the project) show at the top level
      for (const f of inHere) g.append(fileRow(f, kind, ic, depth));
      if (kind !== 'other' && folder === homeOf(kind)) for (const f of files.filter((x) => !foldersFor(kind).includes(dirOf(x)))) g.append(fileRow(f, kind, ic, 0));
    }
    if (!files.length) g.append(el('span', 'tiny muted', kind === 'script' ? '  No scripts yet' : kind === 'model' ? '  Import one, or save shapes as a model' : ''));
    box.append(g);
  }
  fillIcons(box);
  $('stCounts').textContent = `${P.files.filter((f) => kindOf(f) === 'script').length} scripts · ${P.files.filter((f) => kindOf(f) === 'model').length} models · ${scene.objects().length - 1} objects`;
}

// ---- the ⋯ menu on files and folders
function popMenu(anchor, items, ev) {
  closePop();
  const m = el('div', 'mpanel ctx'); m.id = 'ctxMenu'; m.setAttribute('role', 'menu');
  for (const it of items) {
    if (it === '-') { m.append(el('hr')); continue; }
    const b = el('button', it.danger ? 'danger' : ''); b.type = 'button'; b.setAttribute('role', 'menuitem');
    if (it.icon) b.append(icon(it.icon));
    b.append(document.createTextNode(it.label));
    if (it.hint) b.append(el('kbd', '', it.hint));
    if (it.sub) { b.classList.add('sub'); b.append(el('span', 'grow')); }
    b.onclick = (e) => { e.stopPropagation(); if (it.sub) { popMenu(b, it.sub); return; } closePop(); it.act(); };
    m.append(b);
  }
  document.body.append(m); fillIcons(m);
  const r = anchor.getBoundingClientRect();
  let x = ev ? ev.clientX : r.right + 4, y = ev ? ev.clientY : r.top;
  m.style.left = Math.min(x, innerWidth - m.offsetWidth - 8) + 'px';
  m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + 'px';
  const first = m.querySelector('button'); if (first) first.focus();
  m.addEventListener('keydown', (e) => {
    const bs = [...m.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') { closePop(); anchor.focus(); } else if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); } else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
  });
}
function closePop() { const m = $('ctxMenu'); if (m) m.remove(); }
document.addEventListener('click', (e) => { if (!e.target.closest || !e.target.closest('#ctxMenu')) closePop(); });
function fileMenu(f, anchor, ev) {
  const kind = kindOf(f);
  const moveTo = foldersFor(kind === 'other' ? 'other' : kind).filter((d) => d !== dirOf(f)).map((d) => ({ label: d, icon: 'folder', act: () => moveFile(f, d + '/' + base(f)) }));
  moveTo.push({ label: 'New folder…', icon: 'plus', act: async () => { const d = await newFolder(kind); if (d) moveFile(f, d + '/' + base(f)); } });
  popMenu(anchor, [
    { label: 'Open', icon: 'code', act: () => openFile(f) },
    { label: 'Rename…', icon: 'edit', hint: 'F2', act: () => renameFile(f) },
    { label: 'Duplicate', icon: 'copy', act: () => duplicateFile(f) },
    { label: 'Move to', icon: 'folder', sub: moveTo, act: () => {} },
    '-',
    { label: window.orangeFiles ? (window.orangeFiles.platform === 'darwin' ? 'Show in Finder' : 'Show in folder') : 'Where is it?', icon: 'search', act: () => showWhere(f) },
    { label: 'Copy location', icon: 'copy', act: () => copyWhere(f) },
    '-',
    { label: 'Delete…', icon: 'x', danger: true, hint: 'Del', act: () => deleteFile(f) },
  ], ev);
}
function folderMenu(folder, kind, anchor, ev) {
  popMenu(anchor, [
    { label: 'Rename folder…', icon: 'edit', act: () => renameFolder(folder) },
    { label: 'New folder inside…', icon: 'plus', act: () => newFolder(kind, folder) },
    { label: window.orangeFiles ? 'Show in ' + (window.orangeFiles.platform === 'darwin' ? 'Finder' : 'folder') : 'Where is it?', icon: 'search', act: () => showWhere(folder, true) },
    '-',
    { label: 'Delete folder…', icon: 'x', danger: true, act: () => deleteFolder(folder) },
  ], ev);
}
const fullPath = (f) => (window.orangeFiles ? P.path + (P.path.includes('\\') ? '\\' + f.replaceAll('/', '\\') : '/' + f) : f);
function showWhere(f, isFolder) {
  if (window.orangeFiles && window.orangeFiles.revealFile) { window.orangeFiles.revealFile(P.path, isFolder ? f : f).catch(() => toast('Could not open the folder')); return; }
  info('Where it is', `<p><b>${esc(base(f))}</b> is in the project <b>${esc(P.meta.name || P.path)}</b>, at:</p><pre>${esc(f)}</pre><p class="tiny">In the web browser, projects are saved inside the browser. Use File → Export as ZIP to get the files, or use the Orange Studio app to keep them in Documents/Orange Projects.</p>`);
}
function copyWhere(f) { const t = fullPath(f); navigator.clipboard.writeText(t).then(() => toast('Copied: ' + t), () => info('Location', `<pre>${esc(t)}</pre>`)); }
function esc(t) { return String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function sure(title, text, yes = 'Delete') {
  return new Promise((res) => {
    const d = $('sureDlg');
    $('sureTitle').textContent = title; $('sureText').textContent = text; $('sureYes').textContent = yes;
    const done = (v) => { d.close(); res(v); };
    $('sureYes').onclick = () => done(true); $('sureNo').onclick = () => done(false);
    d.oncancel = () => res(false);
    fillIcons(d); d.showModal(); $('sureNo').focus();
  });
}
async function deleteFile(f, quiet) {
  if (!quiet && !(await sure(`Delete ${base(f)}?`, window.orangeFiles ? 'It goes to the Trash (Recycle Bin), so you can still get it back from there.' : 'It will be deleted from this project. This can\'t be undone.'))) return false;
  await store.remove(P.path, f); P.files = P.files.filter((x) => x !== f); texts.delete(f); dirty.delete(f);
  if (P.meta.scripts && P.meta.scripts[f]) { delete P.meta.scripts[f]; markDirty('orange-project.json'); }
  if (team.on) team.removePath(f);
  tabs = tabs.filter((t) => t !== f); if (active === f) active = tabs[0] || null;
  if (kindOf(f) === 'model' && !P.files.some((x) => base(x) === base(f))) scene.models.delete(base(f));
  if (kindOf(f) === 'animation') await loadOwnClips();
  if (!quiet) { renderFiles(); showActive(); renderInspector(); toast(`Deleted ${base(f)}`); }
  return true;
}
// moves or renames a file, keeping everything that points at it working
async function moveFile(f, to, { quiet = false } = {}) {
  to = to.replace(/^\/+/, '');
  if (to === f) return false;
  if (P.files.includes(to)) { toast('There is already a file called ' + to); return false; }
  if (dirty.has(f)) await saveAll(true);
  await store.rename(P.path, f, to);
  P.files = P.files.map((x) => (x === f ? to : x)).sort();
  if (texts.has(f)) { texts.set(to, texts.get(f)); texts.delete(f); }
  tabs = tabs.map((t) => (t === f ? to : t)); if (active === f) active = to;
  if (P.meta.scripts && P.meta.scripts[f]) { P.meta.scripts[to] = P.meta.scripts[f]; delete P.meta.scripts[f]; markDirty('orange-project.json'); }
  if (kindOf(f) === 'model' && base(f) !== base(to)) {
    const m = scene.models.get(base(f)); if (m) { scene.models.set(base(to), m); scene.models.delete(base(f)); }
    for (const o of scene.objects()) if (o.type === 'model' && o.src === base(f)) o.src = base(to);
    sceneChanged();
  }
  if (kindOf(f) === 'animation') await loadOwnClips();
  if (team.on) { team.removePath(f); team.publish(to, texts.has(to) ? texts.get(to) : await store.readBinary(P.path, to)); }
  if (!quiet) { renderFiles(); renderTabs(); toast(dirOf(f) === dirOf(to) ? `Renamed to ${base(to)}` : `Moved ${base(to)} to ${dirOf(to) || 'the top'}`); }
  return true;
}
async function renameFile(f) {
  const what = await ask('Rename', 'New name', base(f));
  if (!what || what === base(f)) return;
  const name = cleanName(what), ext = (/\.[a-z0-9]+$/i.exec(f) || [''])[0];
  await moveFile(f, (dirOf(f) ? dirOf(f) + '/' : '') + (/\.[a-z0-9]+$/i.test(name) ? name : name + ext));
}
async function duplicateFile(f) {
  const ext = (/\.[a-z0-9]+$/i.exec(f) || [''])[0], stem = base(f).slice(0, base(f).length - ext.length);
  let to, n = 2; do to = (dirOf(f) ? dirOf(f) + '/' : '') + `${stem} copy${n > 2 ? ' ' + (n - 1) : ''}${ext}`, n++; while (P.files.includes(to));
  const data = texts.has(f) ? texts.get(f) : isText(f) ? await store.readText(P.path, f) : await store.readBinary(P.path, f);
  await store.write(P.path, to, data);
  if (typeof data === 'string') texts.set(to, data);
  P.files.push(to); P.files.sort();
  if (P.meta.scripts && P.meta.scripts[f]) { P.meta.scripts[to] = { ...P.meta.scripts[f] }; markDirty('orange-project.json'); }
  if (team.on) team.publish(to, data);
  if (kindOf(to) === 'model') await loadModel(to);
  if (kindOf(to) === 'animation') toast('Tip: rename the animation inside it in Animate');
  renderFiles(); toast(`Made ${base(to)}`);
}
async function newFolder(kind, inside) {
  const name = await ask('New folder', 'Folder name', '', `It goes inside ${inside || homeOf(kind)}/`);
  if (!name) return null;
  const d = (inside || homeOf(kind)) + '/' + cleanName(name).replace(/[\/.]/g, '');
  P.meta.folders = [...new Set([...(P.meta.folders || []), d])].sort(); markDirty('orange-project.json');
  renderFiles(); return d;
}
async function renameFolder(folder) {
  const name = await ask('Rename folder', 'New name', folder.split('/').pop());
  if (!name) return;
  const to = dirOf(folder) + '/' + cleanName(name).replace(/[\/.]/g, '');
  if (to === folder) return;
  for (const f of P.files.filter((x) => x === folder || x.startsWith(folder + '/'))) await moveFile(f, to + f.slice(folder.length), { quiet: true });
  P.meta.folders = (P.meta.folders || []).map((d) => (d === folder || d.startsWith(folder + '/') ? to + d.slice(folder.length) : d)); markDirty('orange-project.json');
  renderFiles(); renderTabs(); toast('Renamed the folder');
}
async function deleteFolder(folder) {
  const inside = P.files.filter((x) => x.startsWith(folder + '/'));
  if (inside.length && !(await sure(`Delete the folder ${folder.split('/').pop()}?`, `It has ${inside.length} file${inside.length === 1 ? '' : 's'} in it. They will be deleted too${window.orangeFiles ? ' (moved to the Trash)' : ''}.`))) return;
  for (const f of inside) await deleteFile(f, true);
  P.meta.folders = (P.meta.folders || []).filter((d) => d !== folder && !d.startsWith(folder + '/')); markDirty('orange-project.json');
  renderFiles(); showActive(); toast('Deleted the folder');
}
async function openFile(f) {
  const k = kindOf(f);
  if (k === 'script') { await openTab(f); setSection('script'); }
  else if (k === 'model') { setSection('model'); const o = scene.objects().find((x) => x.type === 'model' && x.src === base(f)); if (o) select(o); else toast(`Press "Add to scene" in the inspector, or double-click to add ${base(f)}`); renderInspector(base(f)); }
  else if (k === 'animation') { setSection('animate'); const c = scene.ownClips.find((x) => x.file === f); if (c) { const o = scene.byName(c.target); if (o) select(o); anim.clip = c.name; renderAnimate(); } }
  else if (k === 'sound') { const url = URL.createObjectURL(new Blob([await store.readBinary(P.path, f)])); new Audio(url).play().catch(() => toast('Could not play ' + base(f))); }
  else if (k === 'image') { const url = URL.createObjectURL(new Blob([await store.readBinary(P.path, f)], { type: /\.svg$/i.test(f) ? 'image/svg+xml' : 'image/' + f.split('.').pop() })); info(base(f), `<p>Use it in Orange+ with <code>pygame.image.load("${base(f)}")</code>.</p><img alt="${base(f)}" src="${url}" style="max-width:100%;border-radius:8px">`); }
  else toast(base(f));
}

// ---- tabs and the editor
async function openTab(f) {
  try { await readText(f); } catch (e) { toast('Could not open ' + base(f)); return; }
  if (!tabs.includes(f)) tabs.push(f);
  active = f; showActive();
}
function closeTab(f) { tabs = tabs.filter((t) => t !== f); if (active === f) active = tabs[tabs.length - 1] || null; showActive(); }
function renderTabs() {
  const box = $('tabs'); box.textContent = '';
  for (const t of tabs) {
    const d = el('div', 'tab' + (t === active ? ' on' : '') + (langOf(t) === 'plus' ? ' plus' : ''));
    const b = el('button', 'tname' + (dirty.has(t) ? ' dirty' : ''), base(t)); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(t === active));
    b.onclick = () => { active = t; showActive(); };
    const x = el('button', 'tx'); x.type = 'button'; x.setAttribute('aria-label', 'Close ' + base(t)); x.append(icon('x')); x.onclick = () => closeTab(t);
    d.append(b, x); box.append(d);
  }
}
function showActive() {
  renderTabs(); renderFiles(); showPropBar();
  const has = !!active;
  $('noScript').hidden = has; $('area').hidden = !has; $('gutter').hidden = !has;
  if (has) { editor.set(texts.get(active) ?? '', langOf(active)); checkProblems(); }
  $('stInfo').textContent = has ? (langOf(active) === 'plus' ? 'Orange+' : 'Orange') : '';
  drawCursors();
}
function checkProblems() {
  if (!active) return;
  const list = problemsOf(editor.value, langOf(active));
  const box = $('problems'); box.textContent = '';
  for (const p of list) { const b = el('button'); b.type = 'button'; b.innerHTML = `<b>Line ${p.line}</b> `; b.append(document.createTextNode(p.message)); b.onclick = () => editor.gotoLine(p.line); box.append(b); }
  if (!list.length) box.append(el('p', 'muted', 'No problems found.'));
  $('probCount').textContent = String(list.length); $('probCount').className = list.length ? 'badc' : 'okc';
  editor.showError(list.length ? list[0].line : 0);
}
let ns = { kind: 'script', lang: 'orange' };
function newScript(kind = 'script', lang) {
  if (!P) return;
  ns = { kind, lang: lang || (active ? langOf(active) : P.meta.language) || 'orange' };
  const box = $('nsKinds'); box.textContent = '';
  for (const [k, v] of Object.entries(SCRIPT_KINDS)) {
    const b = el('button', 'kind'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.k = k;
    b.append(icon(v.icon)); const t = el('span'); t.append(el('b', '', v.label), el('small', '', v.note)); b.append(t);
    b.onclick = () => { ns.kind = k; drawNew(); };
    box.append(b);
  }
  for (const b of $('nsLang').children) b.onclick = () => { ns.lang = b.dataset.v; drawNew(); };
  const sel = $('nsObj'); sel.textContent = '';
  for (const o of scene.objects()) { const op = el('option', '', o.name); op.value = o.name; sel.append(op); }
  if (selected) sel.value = selected.name; else if (scene.objects()[1]) sel.value = scene.objects()[1].name;
  $('nsName').value = '';
  drawNew(); fillIcons($('newDlg'));
  $('newDlg').showModal(); $('nsName').focus();
}
function drawNew() {
  for (const b of $('nsKinds').children) b.setAttribute('aria-checked', String(b.dataset.k === ns.kind));
  for (const b of $('nsLang').children) b.setAttribute('aria-checked', String(b.dataset.v === ns.lang));
  $('nsObjBox').hidden = ns.kind !== 'object';
  $('nsName').placeholder = { script: 'level1', data: 'settings', service: 'music', object: ($('nsObj').value || 'ship').toLowerCase() + '-mover' }[ns.kind];
  $('nsNote').textContent = `It will be saved as scripts/${$('nsName').value.trim() || $('nsName').placeholder}${ns.lang === 'plus' ? '.orangeplus' : '.orange'}`;
  $('nsGo').textContent = `Create ${SCRIPT_KINDS[ns.kind].label}`;
}
$('nsName').addEventListener('input', drawNew);
$('nsObj').addEventListener('change', drawNew);
$('newScriptForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = cleanName($('nsName').value.trim() || $('nsName').placeholder).replace(/\.(orange|orangeplus)$/i, '');
  if (ns.kind === 'object' && !$('nsObj').value) { toast('Add an object to the scene first'); return; }
  const ok = await createScript(name, ns.kind, ns.lang, ns.kind === 'object' ? $('nsObj').value : '', starter(ns.kind, ns.lang, $('nsObj').value));
  if (ok) $('newDlg').close();
});
async function createScript(name, kind, lang, object, code) {
  const ext = lang === 'plus' ? '.orangeplus' : '.orange';
  let file = 'scripts/' + name + ext, n = 2;
  while (P.files.includes(file)) file = `scripts/${name}-${n++}${ext}`;
  await store.write(P.path, file, code); texts.set(file, code);
  P.files.push(file); P.files.sort();
  if (kind !== 'script' || object) { P.meta.scripts ||= {}; P.meta.scripts[file] = { type: kind, object, enabled: true }; markDirty('orange-project.json'); }
  if (team.on) team.publish(file, code);
  await openTab(file); setSection('script'); editor.ta.focus();
  return true;
}

// ---- output and problems in the bottom panel
function print(text, cls) { const box = $('out'), d = el('div', cls || '', String(text)); box.append(d); while (box.childElementCount > 400) box.firstChild.remove(); box.scrollTop = box.scrollHeight; }
function showBtab(which) { for (const b of document.querySelectorAll('.btab')) { const on = b.dataset.btab === which; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); } $('out').hidden = which !== 'out'; $('problems').hidden = which !== 'problems'; }
for (const b of document.querySelectorAll('.btab')) b.onclick = () => showBtab(b.dataset.btab);

// ------------------------------------------------------------------ sections and the 3D view
function setSection(s) {
  if (s !== 'script' && playScene && runner) runner.stop(); // the game shows in Script
  section = s;
  for (const b of document.querySelectorAll('.secbtn')) { const on = b.dataset.sec === s; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
  $('secScript').hidden = s !== 'script'; $('secModel').hidden = s !== 'model'; $('secAnimate').hidden = s !== 'animate';
  $('sceneBox').hidden = s === 'script';
  placeCanvas();
  if (s === 'model') renderInspector();
  if (s === 'animate') renderAnimate();
  else { anim.playing = false; $('tPlay').querySelector('span').textContent = 'Play'; scene.preview = null; }
}
for (const b of document.querySelectorAll('.secbtn')) b.onclick = () => setSection(b.dataset.sec);
function placeCanvas() {
  const c = $('view3d');
  const slot = playScene ? $('gameSlot') : section === 'model' ? $('modelSlot') : section === 'animate' ? $('animSlot') : null;
  if (slot) { if (c.parentElement !== slot) slot.prepend(c); } else if (c.parentElement !== document.body) document.body.append(c);
}
function setupEngine() {
  if (engine) return;
  try { engine = new Engine($('view3d')); engine.showGrid = settings.grid; engine.look = settings.theme === 'light' ? 'light' : 'dark'; engine.shadows = settings.shadows !== false; }
  catch (e) { toast(e.message); return; }
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (P && engine) try {
      const c = $('view3d');
      if (c.parentElement !== document.body) {
        if (playScene) { playScene.update(dt, { physics: true }); engine.render(playScene.drawables({ forGame: true }), { camera: playScene.cameraView() }); }
        else {
          if (anim.playing) { anim.time += dt; const len = currentClip() ? currentClip().length : 2; if (anim.time > len) anim.time = currentClip() && currentClip().loop === false ? (anim.playing = false, len) : anim.time % len; updatePreview(); drawPlayhead(); }
          scene.update(dt);
          const d = scene.drawables();
          engine.render(d, { selected: d.find((x) => x.obj === selected) || null });
        }
      }
    } catch (e) { if (!loop.warned) { loop.warned = true; print('The 3D view had a problem: ' + e.message, 'warn'); } }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  viewportControls();
}
// load the project's model files into the scene
async function loadModels() {
  for (const f of P.files.filter((x) => kindOf(x) === 'model' && /\.(glb|gltf|obj)$/i.test(x))) await loadModel(f);
}
async function loadModel(f) {
  try {
    const bytes = await store.readBinary(P.path, f), dir = f.slice(0, f.length - base(f).length);
    const m = /\.obj$/i.test(f) ? loadOBJ(new TextDecoder().decode(bytes)) : await loadGLTF(bytes, (name) => store.readBinary(P.path, dir + name));
    scene.models.set(base(f), m);
    return m;
  } catch (e) { print(`Could not load ${base(f)}: ${e.message}`, 'warn'); return null; }
}
async function loadOwnClips() {
  scene.ownClips = [];
  for (const f of P.files.filter((x) => /\.anim$/i.test(x))) {
    try { const c = JSON.parse(await readText(f)); c.file = f; c.tracks ||= {}; scene.ownClips.push(c); } catch (e) { print('Could not read ' + base(f), 'warn'); }
  }
}

// ---- the scene list
function renderTree() {
  const box = $('sceneTree'); box.textContent = '';
  for (const o of scene.objects()) {
    const row = el('div', 'frow2' + (o === selected ? ' on' : '') + (o.type === 'model' ? ' k-model' : ''));
    row.setAttribute('role', 'button'); row.tabIndex = 0;
    row.append(icon(o.type === 'camera' ? 'camera' : 'cube'), el('span', 'n', o.name));
    if (o.visible === false) row.append(el('span', 'tiny muted', 'hidden'));
    row.onclick = () => select(o);
    row.onkeydown = (e) => { if (e.key === 'Enter') select(o); if ((e.key === 'Delete' || e.key === 'Backspace') && o.type !== 'camera') deleteSelected(); };
    box.append(row);
  }
  fillIcons(box);
  if (P) $('stCounts').textContent = `${P.files.filter((f) => kindOf(f) === 'script').length} scripts · ${P.files.filter((f) => kindOf(f) === 'model').length} models · ${scene.objects().length - 1} objects`;
}
function select(o) { selected = o; renderTree(); renderInspector(); if (section === 'animate') renderAnimate(); }
function duplicateSelected() {
  if (!selected || selected.type === 'camera') return;
  const copy = JSON.parse(JSON.stringify(selected)); delete copy.id; delete copy.name;
  const o = scene.add(selected.type, { ...copy, position: [selected.position[0] + 1.5, selected.position[1], selected.position[2]] });
  o.name = scene.uniqueName(selected.name.replace(/ \d+$/, '')); select(o); sceneChanged();
}
// ---- Save as model: shapes from the scene become one model file in models/
function saveAsModel() {
  const shapes = scene.objects().filter((o) => SHAPE_TYPES.includes(o.type));
  if (!shapes.length) { toast('Add some shapes first, then save them as a model'); return; }
  const list = $('smList'); list.textContent = '';
  for (const o of shapes) {
    const l = el('label', 'check'); const c = el('input'); c.type = 'checkbox'; c.value = o.id; c.checked = selected ? selected === o : true;
    const sw = el('span', 'swatch'); sw.style.background = colorHex(parseColor(o.color || '#f26a1b'));
    l.append(c, sw, document.createTextNode(`${o.name} `), el('small', 'muted', o.type)); list.append(l);
  }
  $('smName').value = selected && SHAPE_TYPES.includes(selected.type) ? selected.name.toLowerCase().replace(/\s+/g, '-') : (P.meta.name || 'model').toLowerCase().replace(/\s+/g, '-');
  $('smReplace').checked = false;
  $('saveModelDlg').showModal(); $('smName').focus();
}
$('smAll').onclick = () => { for (const c of $('smList').querySelectorAll('input')) c.checked = true; };
$('saveModelForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const ids = [...$('smList').querySelectorAll('input:checked')].map((c) => c.value);
  const picked = scene.objects().filter((o) => ids.includes(String(o.id)));
  if (!picked.length) { toast('Tick at least one shape'); return; }
  const name = cleanName($('smName').value.trim() || 'model').replace(/\.(gltf|glb)$/i, '');
  let file = `models/${name}.gltf`, n = 2;
  while (P.files.includes(file)) file = `models/${name}-${n++}.gltf`;
  const text = shapesToGLTF(picked, name);
  await store.write(P.path, file, text); texts.set(file, text);
  P.files.push(file); P.files.sort();
  if (team.on) team.publish(file, text);
  await loadModel(file);
  if ($('smReplace').checked) {
    const p = picked.map((o) => o.position);
    const at = [p.reduce((a, x) => a + x[0], 0) / p.length, 0, p.reduce((a, x) => a + x[2], 0) / p.length];
    for (const o of picked) scene.remove(o.id);
    const m = addModelObject(base(file)); if (m) { m.position = at; }
  }
  $('saveModelDlg').close(); renderFiles(); sceneChanged(); toast(`Saved ${base(file)} in models`);
});
function deleteSelected() { if (!selected || selected.type === 'camera') return; const n = selected.name; scene.remove(selected.id); selected = null; sceneChanged(); toast(`Removed ${n}`); }
// new things go to the first free spot near the middle: 0, 1.5, -1.5, 3, -3, ...
function freeX() { for (let i = 0; i < 20; i++) { const x = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.5; if (!scene.objects().some((o) => o.type !== 'camera' && Math.abs(o.position[0] - x) < 1 && Math.abs(o.position[2]) < 1)) return x; } return 0; }
function addShape(type) { const x = freeX(); const o = scene.add(type); o.position[0] = x; select(o); sceneChanged(); }
for (const b of document.querySelectorAll('[data-add]')) b.onclick = () => addShape(b.dataset.add);
function addModelObject(file) { const o = scene.add('model', { src: file, position: [freeX(), 0, 0] }); select(o); sceneChanged(); return o; }
for (const b of document.querySelectorAll('#toolSeg button')) b.onclick = () => setTool(b.dataset.tool);
function setTool(t) { tool = t; for (const b of document.querySelectorAll('#toolSeg button')) b.setAttribute('aria-pressed', String(b.dataset.tool === t)); }

// ---- the inspector
function numField(label, value, cls, onSet) {
  const l = el('label', 'num'); const b = el('b', cls, label); const i = el('input'); i.type = 'number'; i.step = '0.1'; i.value = String(Math.round(value * 1000) / 1000); i.setAttribute('aria-label', label);
  i.onchange = () => { const v = parseFloat(i.value); if (Number.isFinite(v)) onSet(v); };
  l.append(b, i); return l;
}
function vecRow(title, arr, step = 0.1) {
  const d = el('div', 'vec'); d.append(el('span', '', title));
  const r = el('div', 'xyz');
  ['X', 'Y', 'Z'].forEach((L, k) => { const f = numField(L, arr[k], L.toLowerCase(), (v) => { arr[k] = v; changedTransform(); }); f.querySelector('input').step = String(step); f.querySelector('input').setAttribute('aria-label', `${title} ${L}`); r.append(f); });
  d.append(r); return d;
}
function changedTransform() { if (anim.record && section === 'animate') addKeyframe(true); sceneChanged(); }
function isec(title, ...kids) { const s = el('section', 'isec'); s.append(el('h3', 'label', title), ...kids); return s; }
function kv(k, v) { const d = el('div', 'kv'); d.append(el('span', '', k), typeof v === 'string' ? el('span', 'chip', v) : v); return d; }
function renderInspector(modelFile) {
  const box = $('inspector'); box.textContent = '';
  if (modelFile && (!selected || selected.src !== modelFile)) {
    box.append(el('h3', '', modelFile));
    const m = scene.models.get(modelFile);
    box.append(el('p', 'tiny muted', m ? `A 3D model with ${m.clips.length} animation${m.clips.length === 1 ? '' : 's'}${m.clips.length ? ': ' + m.clips.map((c) => c.name).join(', ') : ''}.` : 'This model can\'t be shown yet. Orange Studio shows .glb, .gltf and .obj files (export .fbx files from Blender as .glb).'));
    if (m) { const b = el('button', 'btn accent', 'Add to scene'); b.type = 'button'; b.onclick = () => addModelObject(modelFile); box.append(b); }
    return;
  }
  if (!selected) { box.append(el('p', 'label', 'INSPECTOR'), el('p', 'tiny muted', 'Click an object in the 3D view or the scene list to change it. Add shapes with the buttons above, or import a model.')); return; }
  const o = selected;
  const head = el('div', 'ihead'); head.append(icon(o.type === 'camera' ? 'camera' : 'cube'));
  const nm = el('input'); nm.value = o.name; nm.setAttribute('aria-label', 'Name');
  nm.onchange = () => { const old = o.name, n = nm.value.trim().slice(0, 40); if (!n || (scene.byName(n) && scene.byName(n) !== o)) { nm.value = o.name; toast('Pick a name no other object has'); return; } o.name = n; for (const c of scene.ownClips) if (c.target === old) { c.target = n; saveClip(c); } sceneChanged(); };
  head.append(nm);
  const vis = el('button', 'btn icon small'); vis.type = 'button'; vis.setAttribute('aria-label', o.visible === false ? 'Show' : 'Hide'); vis.append(icon('eye')); vis.onclick = () => { o.visible = o.visible === false; sceneChanged(); };
  head.append(vis);
  box.append(head);
  box.append(isec('TRANSFORM', vecRow('Position', o.position), vecRow('Rotation (degrees)', o.rotation, 5), vecRow('Scale', o.scale)));
  if (o.type !== 'camera') {
    const c = el('input', 'colorin'); c.type = 'color'; c.value = o.color || (o.type === 'model' ? '#cccccc' : '#f26a1b'); c.setAttribute('aria-label', 'Colour');
    c.oninput = () => { o.color = c.value; sceneChanged(); };
    const clear = el('button', 'btn small', o.color ? 'Use original' : 'Original'); clear.type = 'button'; clear.disabled = !o.color; clear.onclick = () => { o.color = null; sceneChanged(); };
    const row = el('span', 'row'); row.append(c, clear);
    box.append(isec('LOOK', o.type === 'model' ? kv('Model', o.src) : kv('Shape', o.type), kv('Colour', row)));
    const clips = scene.clipsFor(o);
    const chips = el('div', 'chips');
    for (const cl of clips) { const b = el('button', 'chip' + (scene.playing.get(o.id)?.name === cl.name ? ' on' : ''), cl.name); b.type = 'button'; b.title = 'Play it here'; b.onclick = () => { if (scene.playing.get(o.id)?.name === cl.name) scene.stop(o); else scene.play(o, cl.name); renderInspector(); }; chips.append(b); }
    if (!clips.length) chips.append(el('span', 'tiny muted', 'None yet. Make one in Animate.'));
    box.append(isec('ANIMATIONS', chips));
  } else box.append(isec('CAMERA', el('p', 'tiny muted', 'When you press Play, the game is seen through this camera. Move and turn it to frame your scene.')));
  if (o.type !== 'camera') {
    // its own settings
    o.settings = { ...defaultSettings(), ...(o.settings || {}) };
    const sets = [];
    for (const [k, d] of Object.entries(OBJ_SETTINGS)) {
      const l = el('label', 'check'); const c = el('input'); c.type = 'checkbox'; c.checked = !!o.settings[k];
      c.onchange = () => { o.settings[k] = c.checked; if (k === 'gravity' && c.checked) o.settings.anchored = false; sceneChanged(); };
      const t = el('span'); t.append(el('b', '', d.label), el('small', 'muted', ' · ' + d.note)); l.append(c, t); sets.push(l);
    }
    box.append(isec('SETTINGS', ...sets));
    // its own properties: name = value (numbers, text, true/false), readable from code
    o.props ||= {};
    const rows = [];
    for (const [k, val] of Object.entries(o.props)) {
      const r = el('div', 'proprow');
      const name = el('code', '', k);
      const inp = el('input'); inp.value = String(val); inp.setAttribute('aria-label', 'Value of ' + k);
      inp.onchange = () => { const t = inp.value.trim(); o.props[k] = t === 'true' ? true : t === 'false' ? false : t !== '' && !Number.isNaN(Number(t)) ? Number(t) : t; sceneChanged(); };
      const del = el('button', 'x'); del.type = 'button'; del.setAttribute('aria-label', 'Remove ' + k); del.append(icon('x')); del.onclick = () => { delete o.props[k]; sceneChanged(); };
      r.append(name, inp, del); rows.push(r);
    }
    const add = el('button', 'btn small'); add.type = 'button'; add.append(icon('plus'), document.createTextNode('Add property'));
    add.onclick = async () => {
      const n = await ask('New property', 'Name (like speed, health or team)', '', 'Your scripts can read and change it, like ship.speed');
      if (!n) return;
      const key = n.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[0-9]/, '_$&');
      if (['x', 'y', 'z', 'turn', 'tilt', 'roll', 'size', 'color', 'visible', 'name', 'play', 'stop', 'distance', 'touching', 'remove', ...Object.keys(OBJ_SETTINGS)].includes(key)) { toast(`${key} is already a word objects use`); return; }
      o.props[key] = 0; sceneChanged();
    };
    box.append(isec('PROPERTIES', ...(rows.length ? rows : [el('p', 'tiny muted', 'Give it your own values, like speed = 5 or team = red.')]), add));
    // scripts that belong to it
    const mine = P.files.filter((f) => kindOf(f) === 'script' && scriptInfo(f).type === 'object' && scriptInfo(f).object === o.name);
    const list = mine.map((f) => { const b = el('button', 'chip'); b.type = 'button'; b.textContent = base(f); b.onclick = () => openFile(f); return b; });
    const addS = el('button', 'btn small'); addS.type = 'button'; addS.append(icon('plus'), document.createTextNode('Add ObjectScript'));
    addS.onclick = () => { newScript('object'); $('nsObj').value = o.name; drawNew(); };
    const chipsBox = el('div', 'chips'); chipsBox.append(...list);
    box.append(isec('SCRIPTS', ...(list.length ? [chipsBox] : [el('p', 'tiny muted', 'An ObjectScript makes this object do things. Inside it, me is this object.')]), addS));
  }
  if (SHAPE_TYPES.includes(o.type)) { const sm = el('button', 'btn small'); sm.type = 'button'; sm.append(icon('save'), document.createTextNode('Save as model…')); sm.onclick = saveAsModel; box.append(isec('MODEL FILE', el('p', 'tiny muted', 'Turn this shape (and others you pick) into a model file in your project, to reuse, move or share.'), sm)); }
  const v = o.name.replace(/[^A-Za-z0-9_]/g, '').replace(/^[0-9]+/, '').toLowerCase() || 'thing';
  box.append(isec('USE IT IN YOUR CODE', el('pre', 'snip', `${v} = find("${o.name}")\n${v}.x = ${v}.x + 1\n${v}.turn = ${v}.turn + 5${scene.clipsFor(o)[0] ? `\n${v}.play("${scene.clipsFor(o)[0].name}")` : ''}`)));
  if (o.type !== 'camera') { const del = el('button', 'btn danger small', 'Remove from scene'); del.type = 'button'; del.onclick = deleteSelected; box.append(del); }
  fillIcons(box);
}

// ---- moving things in the 3D view
function viewportControls() {
  const c = $('view3d');
  let drag = null;
  c.addEventListener('pointerdown', (e) => {
    if (playScene) return;
    c.setPointerCapture(e.pointerId);
    const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const ray = engine.ray(x, y);
    let hit = null, best = Infinity;
    if (e.button === 0 && !e.shiftKey) for (const d of scene.drawables()) { if (!d.box || d.visible === false) continue; const t = hitBox(ray, d.box); if (t !== null && t < best) { best = t; hit = d.obj; } }
    if (hit) {
      if (hit !== selected) select(hit);
      const plane = hitPlaneY(ray, hit.position[1]);
      drag = { kind: tool === 'select' ? 'none' : tool, x: e.clientX, y: e.clientY, start: hit.position.slice(), rot: hit.rotation.slice(), scale: hit.scale.slice(), plane, moved: false, vertical: e.shiftKey };
    } else {
      if (e.button === 0 && !e.shiftKey && selected && section === 'model') { selected = null; renderTree(); renderInspector(); }
      drag = { kind: e.shiftKey || e.button === 1 ? 'pan' : 'orbit', x: e.clientX, y: e.clientY, cam: { ...engine.cam, target: engine.cam.target.slice() } };
    }
  });
  c.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (drag.kind === 'orbit') { engine.cam.yaw = drag.cam.yaw - dx * 0.4; engine.cam.pitch = Math.max(-85, Math.min(85, drag.cam.pitch + dy * 0.4)); return; }
    if (drag.kind === 'pan') {
      const s = engine.cam.dist / 600, yaw = engine.cam.yaw * Math.PI / 180;
      engine.cam.target = [drag.cam.target[0] - (Math.cos(yaw) * dx) * s, drag.cam.target[1] + dy * s, drag.cam.target[2] + (Math.sin(yaw) * dx) * s];
      return;
    }
    if (!selected || drag.kind === 'none') return;
    drag.moved = true;
    const o = selected;
    if (drag.kind === 'move') {
      if (e.shiftKey || drag.vertical) { o.position[1] = Math.round((drag.start[1] - dy * engine.cam.dist / 500) * 100) / 100; }
      else {
        const r = c.getBoundingClientRect(), p = hitPlaneY(engine.ray(e.clientX - r.left, e.clientY - r.top), drag.start[1]);
        if (p && drag.plane) { o.position[0] = Math.round((drag.start[0] + p[0] - drag.plane[0]) * 100) / 100; o.position[2] = Math.round((drag.start[2] + p[2] - drag.plane[2]) * 100) / 100; }
      }
    } else if (drag.kind === 'rotate') o.rotation[1] = Math.round(drag.rot[1] + dx * 0.6);
    else if (drag.kind === 'scale') { const f = Math.max(0.05, 1 + (dx - dy) / 200); o.scale = drag.scale.map((v) => Math.round(v * f * 100) / 100); }
    renderInspectorSoon();
  });
  const end = () => { if (drag && drag.moved) changedTransform(); drag = null; };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  c.addEventListener('wheel', (e) => { if (playScene) return; e.preventDefault(); engine.cam.dist = Math.max(1.5, Math.min(120, engine.cam.dist * (1 + Math.sign(e.deltaY) * 0.1))); }, { passive: false });
  c.addEventListener('dblclick', () => { if (selected && !playScene) { engine.cam.target = selected.position.slice(); } });
}
let inspT = 0;
function renderInspectorSoon() { clearTimeout(inspT); inspT = setTimeout(() => { if (section === 'model') renderInspector(); }, 120); }

// ------------------------------------------------------------------ Animate
const FPS = 30;
const anim = { clip: null, time: 0, playing: false, record: false, key: null };
function currentClip() { if (!selected) return null; return scene.clipsFor(selected).find((c) => c.name === anim.clip) || null; }
function updatePreview() {
  const c = currentClip();
  scene.preview = c && selected && (anim.playing || c.kind === 'model') ? { id: selected.id, kind: c.kind, clip: c.clip, time: anim.time } : null;
}
// moving along the timeline puts the object in the pose of that moment, so what you change is what gets keyed
function applyPose() {
  const c = currentClip();
  updatePreview();
  if (!c || c.kind !== 'own' || !selected || anim.playing) return;
  const tr = c.clip.tracks;
  scene.preview = { id: selected.id, kind: 'own', clip: c.clip, time: anim.time };
  const q = scene.pose(selected);
  scene.preview = null;
  if (tr.position && tr.position.length) selected.position = q.position.slice();
  if (tr.rotation && tr.rotation.length) selected.rotation = q.rotation.slice();
  if (tr.scale && tr.scale.length) selected.scale = q.scale.slice();
  renderInspectorSoon();
}
async function saveClip(c) {
  const path = c.file || `animations/${cleanName(c.target)}-${cleanName(c.name)}.anim`;
  c.file = path;
  const { file, ...data } = c;
  const text = JSON.stringify(data, null, 1);
  texts.set(path, text);
  if (!P.files.includes(path)) { P.files.push(path); P.files.sort(); renderFiles(); }
  markDirty(path);
  if (team.on) team.publish(path, text);
}
async function newClip() {
  if (!selected || selected.type === 'camera') { toast('Pick an object first'); return; }
  const name = await ask('New animation', 'Name (like fly, jump or spin)', '');
  if (!name) return;
  if (scene.clipsFor(selected).some((c) => c.name.toLowerCase() === name.toLowerCase())) { toast(selected.name + ' already has an animation called ' + name); return; }
  const c = { target: selected.name, name: name.slice(0, 30), length: 2, loop: true, tracks: { position: [], rotation: [], scale: [] } };
  scene.ownClips.push(c); await saveClip(c);
  anim.clip = c.name; anim.time = 0; addKeyframe(true);
  renderAnimate();
}
function addKeyframe(quiet) {
  const c = currentClip();
  if (!c || c.kind !== 'own' || !selected) { if (!quiet) toast(c ? 'Animations inside a model file can\'t be changed. Make a new one with + New.' : 'Make an animation first with + New'); return; }
  const t = Math.round(anim.time * FPS) / FPS;
  for (const [track, arr] of [['position', selected.position], ['rotation', selected.rotation], ['scale', selected.scale]]) {
    const keys = (c.clip.tracks[track] ||= []);
    const at = keys.findIndex((k) => Math.abs(k.t - t) < 1 / (FPS * 2));
    const key = { t, v: arr.slice() };
    if (at >= 0) keys[at] = key; else { keys.push(key); keys.sort((a, b) => a.t - b.t); }
  }
  saveClip(c.clip); renderTimeline();
}
function renderAnimate() {
  const box = $('clipPanel'); box.textContent = '';
  $('alabel').textContent = selected ? `${selected.name}${anim.clip ? ' · ' + anim.clip : ''} · frame ${Math.round(anim.time * FPS)}` : 'Pick an object in the scene list';
  const head = el('div', 'prow'); head.append(el('p', 'label grow', selected ? `${selected.name.toUpperCase()}'S ANIMATIONS` : 'ANIMATIONS'));
  const nb = el('button', 'btn small'); nb.type = 'button'; nb.append(icon('plus'), document.createTextNode('New')); nb.onclick = newClip; nb.disabled = !selected || selected.type === 'camera';
  head.append(nb); box.append(head);
  const clips = selected ? scene.clipsFor(selected) : [];
  if (!selected) box.append(el('p', 'tiny muted', 'Click an object in the scene list on the left to see and make its animations.'));
  else if (!clips.length) box.append(el('p', 'tiny muted', 'No animations yet. Press New, move the object, and add keyframes along the timeline.'));
  if (clips.length && !clips.some((c) => c.name === anim.clip)) anim.clip = clips[0].name;
  for (const c of clips) {
    const b = el('button', 'clip' + (c.name === anim.clip ? ' on' : '')); b.type = 'button';
    const t = el('span', 'grow'); t.append(el('b', '', c.name), el('small', '', `${c.length.toFixed(1)} s${c.loop ? ' · loops' : ''}${c.kind === 'model' ? ' · from the model file' : ''}`));
    b.append(icon('film'), t);
    b.onclick = () => { anim.clip = c.name; anim.time = 0; applyPose(); renderAnimate(); };
    box.append(b);
  }
  const c = currentClip();
  if (c && c.kind === 'own') {
    const len = el('input'); len.type = 'number'; len.min = '0.2'; len.max = '60'; len.step = '0.1'; len.value = String(c.length); len.setAttribute('aria-label', 'Length in seconds'); len.style.width = '80px';
    len.onchange = () => { const v = Math.max(0.2, Math.min(60, parseFloat(len.value) || 2)); c.clip.length = v; saveClip(c.clip); renderAnimate(); };
    const loop = el('input'); loop.type = 'checkbox'; loop.checked = c.clip.loop !== false; loop.setAttribute('aria-label', 'Loops');
    loop.onchange = () => { c.clip.loop = loop.checked; saveClip(c.clip); renderAnimate(); };
    box.append(el('section', 'isec')); box.lastChild.append(el('h3', 'label', c.name.toUpperCase()), kv('Length (seconds)', len), kv('Loops', loop));
  }
  if (c) {
    const v = selected.name.replace(/[^A-Za-z0-9_]/g, '').toLowerCase() || 'thing';
    box.append(isec('PLAY IT FROM YOUR CODE', el('pre', 'snip', `${v} = find("${selected.name}")\n${v}.play("${c.name}")\n${v}.stop()`)));
  }
  box.append(el('p', 'tiny muted', 'Tip: turn on Record, then move, turn or resize the object at different frames. Each change adds a keyframe.'));
  fillIcons(box);
  updatePreview(); renderTimeline();
}
function renderTimeline() {
  const c = currentClip(), len = c ? c.length : 2, frames = Math.round(len * FPS);
  $('tFrame').textContent = `Frame ${Math.round(anim.time * FPS)} / ${frames}`;
  const ruler = $('ruler'); ruler.textContent = '';
  const stepF = frames > 120 ? 30 : frames > 60 ? 15 : 10;
  for (let f = 0; f <= frames; f += stepF) { const s = el('span', '', String(f)); s.style.left = (f / frames * 100) + '%'; ruler.append(s); }
  for (let f = 0; f <= frames; f += Math.max(1, stepF / 5)) { const i = el('i'); i.style.left = (f / frames * 100) + '%'; i.style.height = f % stepF ? '4px' : '8px'; ruler.append(i); }
  const names = $('tNames'), rows = $('tRows'); names.textContent = ''; rows.textContent = '';
  const tracks = c && c.kind === 'own' ? [['position', 'Position', ''], ['rotation', 'Rotation', 'r'], ['scale', 'Scale', 's']] : [];
  const top = el('div', 'trow'); top.append(icon('cube'), document.createTextNode(selected ? selected.name : 'No object')); names.append(top);
  const toprow = el('div', 'krow'); rows.append(toprow);
  if (c && c.kind === 'model') {
    const times = new Set(); for (const ch of c.clip.channels) for (const t of ch.times) times.add(Math.round(t * FPS) / FPS);
    for (const t of times) { const k = el('span', 'key'); k.style.left = (t / len * 100) + '%'; toprow.append(k); }
    const n = el('div', 'trow sub', `${c.clip.channels.length} moving parts (from the model file)`); names.append(n); rows.append(el('div', 'krow'));
  }
  for (const [track, label, cls] of tracks) {
    names.append(el('div', 'trow sub', label));
    const r = el('div', 'krow');
    for (const [i, k] of (c.clip.tracks[track] || []).entries()) {
      const b = el('button', 'key ' + cls + (anim.key && anim.key.track === track && anim.key.i === i ? ' on' : '')); b.type = 'button';
      b.style.left = (k.t / len * 100) + '%'; b.setAttribute('aria-label', `${label} keyframe at frame ${Math.round(k.t * FPS)}`);
      b.onclick = (e) => { e.stopPropagation(); anim.key = { track, i }; anim.time = k.t; applyPose(); $('tDelKey').disabled = false; renderTimeline(); };
      r.append(b);
      const tk = (c.clip.tracks.position || [])[0]; void tk;
      if (track === 'position') { const d = el('span', 'key'); d.style.left = (k.t / len * 100) + '%'; d.style.pointerEvents = 'none'; toprow.append(d); }
    }
    rows.append(r);
  }
  $('tDelKey').disabled = !anim.key;
  $('tKey').disabled = !(c && c.kind === 'own');
  drawPlayhead();
  fillIcons(names);
}
function drawPlayhead() { const c = currentClip(), len = c ? c.length : 2; $('playhead').style.left = (Math.min(1, anim.time / len) * 100) + '%'; $('tFrame').textContent = `Frame ${Math.round(anim.time * FPS)} / ${Math.round(len * FPS)}`; }
$('tTracks').addEventListener('pointerdown', (e) => {
  if (e.target.closest('.key')) return;
  const r = $('tTracks').getBoundingClientRect(), c = currentClip(), len = c ? c.length : 2;
  const set = (ev) => { anim.time = Math.round(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * len * FPS) / FPS; anim.key = null; applyPose(); drawPlayhead(); $('alabel').textContent = selected ? `${selected.name}${anim.clip ? ' · ' + anim.clip : ''} · frame ${Math.round(anim.time * FPS)}` : ''; };
  set(e);
  const move = (ev) => set(ev), up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
});
$('tPlay').onclick = () => { anim.playing = !anim.playing; $('tPlay').querySelector('span').textContent = anim.playing ? 'Pause' : 'Play'; if (anim.playing) updatePreview(); else applyPose(); };
$('tStart').onclick = () => { anim.time = 0; applyPose(); drawPlayhead(); };
$('tRecord').onclick = () => { anim.record = !anim.record; $('tRecord').setAttribute('aria-pressed', String(anim.record)); toast(anim.record ? 'Recording: moving the object adds keyframes' : 'Recording off'); };
$('tKey').onclick = () => { if (anim.playing) $('tPlay').click(); addKeyframe(); };
$('tDelKey').onclick = () => {
  const c = currentClip();
  if (!c || c.kind !== 'own' || !anim.key) return;
  c.clip.tracks[anim.key.track].splice(anim.key.i, 1); anim.key = null; saveClip(c.clip); renderTimeline();
};

// ------------------------------------------------------------------ Play and Stop
function setRunning(on) {
  $('playLabel').textContent = on ? 'Playing…' : 'Play';
  $('stop').disabled = !on;
  $('gameState').textContent = on ? 'playing' : 'not playing';
}
async function play() {
  if (!P) return;
  let f = active && kindOf(active) === 'script' ? active : P.meta.main;
  if (!P.files.includes(f)) f = P.files.find((x) => kindOf(x) === 'script');
  if (!f) { toast('Make a script first'); return; }
  if (dirty.size) await saveAll(true);
  setSection('script');
  $('out').textContent = ''; showBtab('out'); editor.showError(0);
  const scripts = [{ name: base(f), code: await readText(f), lang: langOf(f), kind: scriptInfo(f).type === 'script' ? 'script' : scriptInfo(f).type, object: scriptInfo(f).object }];
  // DataScripts, ServiceScripts and ObjectScripts run with it (unless turned off)
  for (const x of P.files) {
    if (x === f || kindOf(x) !== 'script') continue;
    const info = scriptInfo(x);
    if (info.type === 'script' || !info.enabled) continue;
    scripts.push({ name: base(x), code: await readText(x), lang: langOf(x), kind: info.type, object: info.object });
  }
  if (scripts[0].kind !== 'script' && scripts[0].kind !== 'object') scripts[0].kind = 'script';
  const files = [];
  if (langOf(f) === 'plus') for (const x of P.files) {
    if (kindOf(x) === 'script' && langOf(x) === 'plus') files.push({ path: x, text: await readText(x) });
    else if (['image', 'sound', 'other'].includes(kindOf(x))) { try { files.push({ path: x, bytes: await store.readBinary(P.path, x) }); } catch (e) { /* skip */ } }
  }
  runner.run({ scripts, files, scene: scene.objects().length > 1 ? scene.clone() : null });
}
$('play').onclick = play;
$('stop').onclick = () => runner.stop();
$('fullBtn').onclick = () => { const b = $('gameBox'); if (document.fullscreenElement) document.exitFullscreen(); else b.requestFullscreen().catch(() => {}); };

// ------------------------------------------------------------------ importing files
let toImport = [];
function openImport() { toImport = []; renderImport(); $('importDlg').showModal(); }
function renderImport() {
  const ul = $('impList'); ul.textContent = '';
  for (const f of toImport) {
    const li = el('li'); const ic = el('span', 'ic'); const k = kindOf(f.name);
    ic.append(icon({ script: 'code', model: 'cube', animation: 'film', image: 'image', sound: 'sound' }[k] || 'folder'));
    const t = el('span'); t.append(el('b', '', f.name), el('small', '', `${({ script: 'Script', model: '3D model', animation: 'Animation', image: '2D picture', sound: 'Sound', other: 'File' })[k]} · ${(f.size / 1024).toFixed(f.size > 102400 ? 0 : 1)} KB${k === 'model' && !/\.(glb|gltf|obj)$/i.test(f.name) ? ' · can\'t be shown yet (use .glb)' : ''}`));
    li.append(ic, t, el('span', 'chip', (FOLDERS[k] || 'other') + '/'));
    ul.append(li);
  }
  fillIcons(ul);
  $('impGo').disabled = !toImport.length;
  $('impGo').lastChild.textContent = toImport.length ? `Import ${toImport.length} file${toImport.length === 1 ? '' : 's'}` : 'Import';
}
function addImport(list) { for (const f of list) if (!toImport.some((x) => x.name === f.name) && f.size <= 100 * 1024 * 1024) toImport.push(f); renderImport(); }
$('chooseFiles').onclick = () => $('fileInput').click();
$('fileInput').onchange = (e) => { addImport([...e.target.files]); e.target.value = ''; };
const drop = $('drop');
drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
drop.addEventListener('dragleave', () => drop.classList.remove('over'));
drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addImport([...e.dataTransfer.files]); });
$('impGo').onclick = async () => {
  const added = [];
  for (const f of toImport) {
    const k = kindOf(f.name), folder = k === 'other' && /\.(bin|mtl|png|jpe?g)$/i.test(f.name) ? 'models' : (FOLDERS[k] || 'other');
    const path = `${folder}/${cleanName(f.name)}`;
    const bytes = new Uint8Array(await f.arrayBuffer());
    await store.write(P.path, path, isText(path) ? new TextDecoder().decode(bytes) : bytes);
    if (!P.files.includes(path)) P.files.push(path);
    texts.delete(path);
    if (team.on) team.publish(path, isText(path) ? new TextDecoder().decode(bytes) : bytes);
    added.push(path);
  }
  P.files.sort();
  for (const path of added.filter((p) => kindOf(p) === 'model' && /\.(glb|gltf|obj)$/i.test(p))) {
    const m = await loadModel(path);
    if (m && $('impAdd').checked) addModelObject(base(path));
  }
  if (added.some((p) => /\.anim$/.test(p))) await loadOwnClips();
  $('importDlg').close(); renderFiles(); renderTree();
  if (added.some((p) => kindOf(p) === 'model')) setSection('model');
  toast(`Imported ${added.length} file${added.length === 1 ? '' : 's'}`);
};
$('importBtn').onclick = openImport;
$('importModelBtn').onclick = openImport;
// files dropped anywhere on the project window
document.addEventListener('dragover', (e) => { if (P && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
document.addEventListener('drop', (e) => { if (!P || $('importDlg').open || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); openImport(); addImport([...e.dataTransfer.files]); });

// ------------------------------------------------------------------ export as ZIP (no internet needed)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function makeZip(entries) {
  const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
  for (const { name, bytes } of entries) {
    const n = enc.encode(name), crc = crc32(bytes), l = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
    l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint32(14, crc, true); l.setUint32(18, bytes.length, true); l.setUint32(22, bytes.length, true); l.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, bytes.length, true); c.setUint32(24, bytes.length, true); c.setUint16(28, n.length, true); c.setUint32(42, offset, true);
    parts.push(l, n, bytes); central.push(c, n); offset += 30 + n.length + bytes.length;
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true); e.setUint32(12, size, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, e], { type: 'application/zip' });
}
async function exportZip() {
  await saveAll(true);
  const entries = [];
  for (const f of ['orange-project.json', 'scene.json', ...P.files]) { try { entries.push({ name: `${P.meta.name}/${f}`, bytes: await store.readBinary(P.path, f) }); } catch (e) { /* skip */ } }
  const a = el('a'); a.href = URL.createObjectURL(makeZip(entries)); a.download = `${P.meta.name.replace(/[^\w.-]+/g, '-')}.zip`; document.body.append(a); a.click(); a.remove();
  toast('Exported ' + a.download);
}

// ------------------------------------------------------------------ Team
const team = new Team({
  settings: () => settings,
  onMembers: (m) => { renderMembers(m); renderFiles(); drawCursors(); },
  onChat: (m) => { const log = $('chatLog'); if (log.querySelector('.tiny.muted') && log.childElementCount === 1) log.textContent = ''; const p = el('p'); const av = el('span', 'av', (m.name || '?')[0].toUpperCase()); av.style.background = colorOf(m.uid); const t = el('span'); const b = el('b', '', m.mine ? 'You' : m.name); b.style.color = colorOf(m.uid); t.append(b, el('br'), document.createTextNode(m.text)); p.append(av, t); log.append(p); log.scrollTop = log.scrollHeight; if (!m.mine && !$('teamDlg').open) toast(`${m.name}: ${m.text}`); },
  onFile: async (path, data) => {
    if (!P) return;
    if (path === 'scene.json') { scene.load(data); if (selected) selected = scene.byId(selected.id); renderTree(); renderInspector(); return; }
    await store.write(P.path, path, data);
    if (!P.files.includes(path)) { P.files.push(path); P.files.sort(); }
    if (typeof data === 'string') {
      texts.set(path, data);
      if (path === active && editor.value !== data) { const s = editor.ta.selectionStart; editor.set(data, langOf(path)); editor.ta.setSelectionRange(Math.min(s, data.length), Math.min(s, data.length)); checkProblems(); }
      if (/\.anim$/.test(path)) await loadOwnClips();
    } else if (kindOf(path) === 'model') await loadModel(path);
    renderFiles();
  },
  onRemove: async (path) => { if (!P) return; await store.remove(P.path, path).catch(() => {}); P.files = P.files.filter((x) => x !== path); texts.delete(path); tabs = tabs.filter((t) => t !== path); if (active === path) active = tabs[0] || null; showActive(); },
  onState: (text, kind) => { const s = $('teamStatus'); s.textContent = text; s.className = 'tstatus ' + (kind || ''); if (kind === 'bad') toast(text); updateTeamUI(); },
});
function updateTeamUI() {
  $('teamDot').hidden = !team.on;
  $('teamStart').hidden = team.on; $('teamInvite').hidden = !team.on;
  $('teamCode').textContent = team.on ? formatCode(team.room) : '—';
  $('teamOn').textContent = team.on ? '● Team is on' : '';
  $('teamOn').style.color = 'var(--good)';
}
function renderMembers(m) {
  const ul = $('members'); ul.textContent = '';
  const av = $('avatars'); av.textContent = '';
  const list = Object.entries(m);
  if (!list.length) { ul.append(el('li', 'muted', 'Just you, until Team is on.')); return; }
  for (const [uid, x] of list) {
    const li = el('li'); const a = el('span', 'av', (x.name || '?')[0].toUpperCase()); a.style.background = colorOf(uid);
    const t = el('span', 'grow'); t.append(el('b', '', uid === team.uid ? 'You' : x.name || 'Coder'), el('small', '', '● online' + (x.cursor && x.cursor.path ? ' · editing ' + base(x.cursor.path) + (x.cursor.line ? ', line ' + x.cursor.line : '') : '')));
    li.append(a, t); ul.append(li);
    const b = a.cloneNode(true); b.title = uid === team.uid ? 'You' : x.name; av.append(b);
  }
}
async function teamFiles() {
  const out = [{ path: 'scene.json', data: scene.toJSON() }];
  for (const f of P.files) out.push({ path: f, data: isText(f) ? await readText(f) : await store.readBinary(P.path, f) });
  return out;
}
async function ensureName() {
  if (settings.name) return true;
  const n = await ask('Your name', 'What should your friends see?', '', 'You can change it later in Settings.');
  if (!n) return false;
  settings.name = n.slice(0, 24); saveSettings(); return true;
}
$('teamCreate').onclick = async () => {
  if (!(await ensureName())) return;
  try { await saveAll(true); $('teamStatus').textContent = 'Turning on Team…'; const code = await team.create({ name: P.meta.name, language: P.meta.language }, await teamFiles()); P.meta.team = code; await saveAll(true); updateTeamUI(); }
  catch (e) { $('teamStatus').textContent = e.message; $('teamStatus').className = 'tstatus bad'; }
};
async function joinTeam(code) {
  try { await team.attach(code); P.meta.team = code; await saveAll(true); updateTeamUI(); toast('You joined the team! Files are arriving…'); }
  catch (e) { toast(e.message); }
}
$('teamCopy').onclick = async () => { try { await navigator.clipboard.writeText(formatCode(team.room)); toast('Copied the team code'); } catch (e) { toast('The code is ' + formatCode(team.room)); } };
$('teamLeave').onclick = async () => { await team.leave(); if (P) { delete P.meta.team; await saveAll(true); } updateTeamUI(); };
$('teamBtn').onclick = async () => {
  updateTeamUI(); $('teamDlg').showModal();
  if (!team.on && P && P.meta.team && settings.firebase) { try { await team.connect(); await joinTeam(P.meta.team); } catch (e) { /* offline */ } }
};
$('chatForm').onsubmit = (e) => { e.preventDefault(); if (!team.on) { toast('Turn on Team first'); return; } team.say($('chatInput').value); $('chatInput').value = ''; };
function drawCursors() {
  const layer = $('cursors'); layer.textContent = '';
  if (!team.on || !active || !editor) return;
  const ta = editor.ta, cs = getComputedStyle(ta), lh = parseFloat(cs.lineHeight) || 24, lines = ta.value.split('\n');
  const ctx = (drawCursors.m ||= document.createElement('canvas').getContext('2d')); ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
  for (const [uid, m] of Object.entries(team.members)) {
    if (uid === team.uid || !m.cursor || m.cursor.path !== active) continue;
    const ln = Math.max(1, m.cursor.line) - 1, col = Math.max(1, m.cursor.column) - 1;
    const x = parseFloat(cs.paddingLeft) + ctx.measureText((lines[ln] || '').slice(0, col)).width - ta.scrollLeft, y = parseFloat(cs.paddingTop) + ln * lh - ta.scrollTop;
    const c = el('div', 'rcaret'); c.style.left = x + 'px'; c.style.top = y + 'px'; c.style.height = lh + 'px'; c.style.background = colorOf(uid);
    const tag = el('span', '', m.name || 'Coder'); tag.style.background = colorOf(uid); c.append(tag); layer.append(c);
  }
}

// ------------------------------------------------------------------ menus and keys
function closeMenus(except) { for (const p of document.querySelectorAll('.mpanel')) if (p !== except) { p.hidden = true; const b = p.previousElementSibling; if (b) b.setAttribute('aria-expanded', 'false'); } }
function toggleMenu(btn, panel) { const open = panel.hidden; closeMenus(panel); panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) { const f = panel.querySelector('button'); if (f) f.focus(); } }
for (const b of document.querySelectorAll('.mbtn')) b.addEventListener('click', (e) => { e.stopPropagation(); toggleMenu(b, document.querySelector(`[data-panel="${b.dataset.menu}"]`)); });
$('newFileBtn').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu($('newFileBtn'), $('newFileMenu')); });
$('newScriptBtn').addEventListener('click', (e) => { e.stopPropagation(); toggleMenu($('newScriptBtn'), $('newScriptMenu')); });
$('addBtn').addEventListener('click', (e) => {
  e.stopPropagation();
  // the project's models, ready to add
  const box = $('addModels'); box.textContent = '';
  for (const f of P.files.filter((x) => kindOf(x) === 'model' && scene.models.has(base(x)))) {
    const b = el('button'); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.append(icon('cube'), document.createTextNode(base(f)));
    b.onclick = () => { closeMenus(); setSection(section === 'script' ? 'model' : section); addModelObject(base(f)); };
    box.append(b);
  }
  toggleMenu($('addBtn'), $('addMenu'));
});

// ------------------------------------------------------------------ the Toolbox
let tbTab = 'team';
function openToolbox(on = $('toolbox').hidden) {
  $('toolbox').hidden = !on; $('toolboxBtn').setAttribute('aria-pressed', String(on));
  if (on) { renderToolbox(); $('tbSearch').focus(); }
}
function renderToolbox() {
  const q = $('tbSearch').value.trim().toLowerCase();
  const items = (tbTab === 'team' ? TOOLBOX : settings.toolbox || []).filter((x) => !q || (x.name + ' ' + x.note).toLowerCase().includes(q));
  const box = $('tbList'); box.textContent = '';
  for (const t of $('tbTabs').children) { const on = t.dataset.v === tbTab; t.setAttribute('aria-selected', String(on)); t.setAttribute('aria-pressed', String(on)); }
  for (const [title, kind] of [['BUILDS', 'build'], ['SCRIPTS', 'script']]) {
    const list = items.filter((x) => x.kind === kind);
    if (!list.length) continue;
    box.append(el('p', 'label', title));
    for (const it of list) {
      const row = el('div', 'tbitem');
      const ic = el('span', 'tbic'); ic.append(icon(kind === 'build' ? 'cube' : SCRIPT_KINDS[it.type || 'script'].icon));
      const t = el('span', 'grow'); t.append(el('b', '', it.name), el('small', '', it.note || ''), el('small', 'by', `by ${it.by || 'you'}${it.lang === 'plus' ? ' · Orange+' : ''}`));
      const add = el('button', 'btn small'); add.type = 'button'; add.textContent = 'Add'; add.setAttribute('aria-label', 'Add ' + it.name); add.onclick = () => useToolboxItem(it);
      row.append(ic, t, add);
      if (tbTab === 'mine') { const del = el('button', 'x'); del.type = 'button'; del.setAttribute('aria-label', 'Remove ' + it.name + ' from My items'); del.append(icon('x')); del.onclick = () => { settings.toolbox = settings.toolbox.filter((x) => x !== it); saveSettings(); renderToolbox(); }; row.append(del); }
      box.append(row);
    }
  }
  if (!box.childElementCount) box.append(el('p', 'tiny muted', tbTab === 'mine' ? 'Nothing here yet. Select an object or open a script, then use the buttons below to keep it for any project.' : 'Nothing matches that search.'));
  fillIcons(box);
  $('tbSave').hidden = tbTab !== 'mine';
  $('tbNote').textContent = tbTab === 'team' ? 'Made by the Orange team. Everything you add is yours to change.' : 'My items work in every project on this computer.';
}
for (const t of $('tbTabs').children) t.onclick = () => { tbTab = t.dataset.v; renderToolbox(); };
$('tbSearch').addEventListener('input', renderToolbox);
$('tbClose').onclick = () => openToolbox(false);
$('toolboxBtn').onclick = () => openToolbox();
async function useToolboxItem(it) {
  if (!P) return;
  if (it.kind === 'build') {
    if (section === 'script') setSection('model');
    // put it to the right of everything already there, with a gap
    let right = -Infinity;
    for (const o of scene.objects()) if (o.type !== 'camera' && o.type !== 'plane') right = Math.max(right, o.position[0] + Math.abs(o.scale[0]) / 2);
    const half = Math.max(...it.parts.map((x) => Math.abs(x.position[0]) + Math.abs(x.scale[0]) / 2));
    const x0 = Number.isFinite(right) ? Math.round((right + 1 + half) * 2) / 2 : 0; let last = null;
    for (const part of it.parts) { last = scene.add(part.type, { position: [part.position[0] + x0, part.position[1], part.position[2]], rotation: part.rotation.slice(), scale: part.scale.slice(), color: part.color }); last.name = scene.uniqueName(part.name); }
    select(last); sceneChanged(); toast(`Added ${it.name}`);
    return;
  }
  let object = '';
  if (it.type === 'object') {
    object = selected && selected.type !== 'camera' ? selected.name : '';
    if (!object) { toast('Select the object it should belong to first (in Model), then add it again.'); setSection('model'); return; }
  }
  await createScript(cleanName(it.name.toLowerCase().replace(/\s*\(orange\+\)/, '').replace(/[^a-z0-9]+/g, '-')).replace(/^-|-$/g, '') || 'script', it.type || 'script', it.lang || 'orange', object, it.code);
  toast(`Added ${it.name}${object ? ' to ' + object : ''}`);
}
$('tbSaveObj').onclick = () => {
  if (!selected || selected.type === 'camera' || selected.type === 'model') { toast(selected && selected.type === 'model' ? 'Models live in their project. Save shapes here.' : 'Select a shape in Model first'); return; }
  const o = selected;
  (settings.toolbox ||= []).push({ id: 'mine-' + Date.now(), kind: 'build', name: o.name, by: settings.name || 'you', note: `A ${o.type}`, parts: [{ type: o.type, name: o.name, position: [0, o.position[1], 0], rotation: o.rotation.slice(), scale: o.scale.slice(), color: o.color }] });
  saveSettings(); renderToolbox(); toast(`Saved ${o.name} to My items`);
};
$('tbSaveScript').onclick = () => {
  if (!active) { toast('Open a script first'); return; }
  const info = scriptInfo(active);
  (settings.toolbox ||= []).push({ id: 'mine-' + Date.now(), kind: 'script', type: info.type, lang: langOf(active), name: base(active).replace(/\.(orange|orangeplus)$/, ''), by: settings.name || 'you', note: SCRIPT_KINDS[info.type].label, code: texts.get(active) || '' });
  saveSettings(); renderToolbox(); toast(`Saved ${base(active)} to My items`);
};
document.addEventListener('click', (e) => { if (!e.target.closest('.menu')) closeMenus(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
function editCmd(cmd) {
  const t = document.activeElement && (document.activeElement.tagName === 'TEXTAREA' || document.activeElement.tagName === 'INPUT') ? document.activeElement : (section === 'script' && active ? editor.ta : null);
  if (!t) return;
  t.focus();
  if (cmd === 'paste') { navigator.clipboard.readText().then((x) => { if (t === editor.ta) editor.insert(x); else document.execCommand('insertText', false, x); }).catch(() => toast('Use Ctrl V (⌘ V) to paste')); return; }
  if (cmd === 'selectAll') { t.select(); return; }
  document.execCommand(cmd);
}
const ACTIONS = {
  newScript: () => newScript('script'), 'new:script': () => newScript('script'), 'new:data': () => newScript('data'), 'new:service': () => newScript('service'), 'new:object': () => newScript('object'),
  newOrange: () => newScript('script', 'orange'), newPlus: () => newScript('script', 'plus'),
  newProject: () => closeWork(), openFolder: () => { if (P) closeWork(); setTimeout(() => $('openFolder').click(), 300); },
  saveModel: saveAsModel,
  undo: () => editCmd('undo'), redo: () => editCmd('redo'), cut: () => editCmd('cut'), copy: () => editCmd('copy'), paste: () => editCmd('paste'), selectAll: () => editCmd('selectAll'),
  comment: () => { if (active) { editor.ta.focus(); editor.toggleComment(); } }, duplicate: duplicateSelected, deleteObj: deleteSelected,
  toolbox: () => openToolbox(true), theme: () => { settings.theme = settings.theme === 'light' ? 'dark' : 'light'; saveSettings(); }, themeDark: () => { settings.theme = 'dark'; saveSettings(); }, themeLight: () => { settings.theme = 'light'; saveSettings(); },
  updates: () => checkUpdates(true),
  glass: () => { settings.glass = settings.glass === false; saveSettings(); },
  play: () => play(), stop: () => runner.stop(), full: () => $('fullBtn').click(),
  newAnim: () => { setSection('animate'); newClip(); },
  'add:cube': () => { if (section === 'script') setSection('model'); addShape('cube'); }, 'add:sphere': () => { if (section === 'script') setSection('model'); addShape('sphere'); }, 'add:plane': () => { if (section === 'script') setSection('model'); addShape('plane'); },
  'add:cylinder': () => { if (section === 'script') setSection('model'); addShape('cylinder'); }, 'add:cone': () => { if (section === 'script') setSection('model'); addShape('cone'); },
  scriptTypes: () => info('Kinds of scripts', '<p>Every script has a kind. Choose it when you make the script, or change it in the bar above the code.</p><table><tr><td>Script</td><td>Runs when you press Play: the one you have open.</td></tr><tr><td>DataScript</td><td>Holds values (numbers, text, lists) that every other script can use. It runs first.</td></tr><tr><td>ServiceScript</td><td>Runs the whole time, alongside your other scripts: timers, music, cameras.</td></tr><tr><td>ObjectScript</td><td>Belongs to one object. Inside it, <code>me</code> is that object.</td></tr></table><pre>// DataScript\nlives = 3\n\n// ObjectScript for Ship\nforever\n  me.turn = me.turn + lives\nend</pre>'),
  about: () => info('About Orange Studio', `<p><b>Orange Studio ${VERSION}</b></p><p>The app for making creations with Orange and Orange+: scripts, 3D models, animations and web pages. This is an alpha: the first test version of 1.0, so some things may still change.</p><p class="tiny">${RAW_VERSION}</p>`),
  import: openImport, save: () => saveAll(), export: exportZip,
  reveal: () => (store.kind === 'desktop' ? store.reveal(P.path) : toast('In a web browser, projects are kept inside the browser. Use Export as ZIP to get the files.')),
  close: closeWork, script: () => setSection('script'), model: () => setSection('model'), animate: () => setSection('animate'),
  grid: () => { settings.grid = !settings.grid; saveSettings(); }, settings: openSettings,
  lessons: () => window.open(LEARN_URL, '_blank', 'noopener'),
  code3d: () => info('Using 3D from code', '<p>Every object in your scene can be moved by your scripts, in Orange and Orange+. Your creation is seen through the Camera object.</p><pre>ship = find("Ship")      // an object from the scene, by its name\nship.x = ship.x + 1      // x, y and z move it\nship.turn = 90           // turn, tilt and roll (degrees)\nship.size = 2            // how big\nship.color = "blue"\nship.gravity = true      // its settings\nship.speed = 5           // its own properties\nship.play("fly")         // an animation\nship.stop()\nrock = Model("rock.obj") // a new copy of a model file\nclaim ship.touching(rock)\n  Write("Crash!")\nend</pre><p>Your creation is seen through the <b>Camera</b> object. Move it in Model to frame your scene, or move it from code with <code>find("Camera")</code>.</p>'),
  keys: () => info('Keyboard shortcuts', '<table><tr><td>Ctrl/⌘ S</td><td>Save</td></tr><tr><td>Ctrl/⌘ Enter</td><td>Play</td></tr><tr><td>Esc</td><td>Stop the game</td></tr><tr><td>Ctrl/⌘ 1, 2, 3</td><td>Script, Model, Animate</td></tr><tr><td>Ctrl/⌘ /</td><td>Turn lines into comments</td></tr><tr><td>Tab, Shift Tab</td><td>Indent, unindent</td></tr><tr><td>Q W E R</td><td>Select, Move, Rotate, Scale (Model)</td></tr><tr><td>Delete</td><td>Remove the selected object</td></tr><tr><td>Double-click</td><td>Look at the selected object</td></tr></table>'),
};
for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('click', () => { closeMenus(); const f = ACTIONS[b.dataset.act]; if (f) f(); });
$('saveBtn').onclick = () => saveAll();
$('backHome').onclick = closeWork;
$('settingsBtn').onclick = openSettings;
document.addEventListener('keydown', (e) => {
  if ($('work').hidden) return;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveAll(); }
  else if (mod && e.key.toLowerCase() === 'n' && !e.shiftKey) { e.preventDefault(); newScript('script'); }
  else if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); openImport(); }
  else if (mod && e.key.toLowerCase() === 't') { e.preventDefault(); openToolbox(); }
  else if (mod && e.key === ',') { e.preventDefault(); openSettings(); }
  else if (mod && e.key.toLowerCase() === 'd' && section !== 'script') { e.preventDefault(); duplicateSelected(); }
  else if (mod && e.key === 'Enter') { e.preventDefault(); play(); }
  else if (mod && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); setSection(['script', 'model', 'animate'][+e.key - 1]); }
  else if (!mod && section === 'model' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) && !document.querySelector('dialog[open]')) {
    const t = { q: 'select', w: 'move', e: 'rotate', r: 'scale' }[e.key.toLowerCase()];
    if (t) setTool(t);
    if ((e.key === 'Delete' || e.key === 'Backspace') && selected) { e.preventDefault(); deleteSelected(); }
  }
});
window.addEventListener('beforeunload', () => { if (dirty.size) saveAll(true); });

// ------------------------------------------------------------------ start
editor = new Editor({
  textarea: $('code'), hl: $('hl'), gutter: $('gutter'), pop: $('pop'), area: $('area'),
  onChange: (v) => { if (!active) return; texts.set(active, v); markDirty(active); clearTimeout(editor.pt); editor.pt = setTimeout(checkProblems, 350); if (team.on) team.publish(active, v); },
  onCaret: (line, col) => { $('stInfo').textContent = `${langOf(active || '') === 'plus' ? 'Orange+' : 'Orange'} · Ln ${line}, Col ${col}`; if (team.on && active) team.cursor(active, line, col); },
  onRun: play,
});
editor.onScroll = drawCursors;
runner = new Runner({
  screen: $('screen2d'), pageBox: $('pageBox'), hint: $('gameHint'), gameBox: $('gameBox'),
  projectKey: () => (P && P.path) || 'project',
  print: (t, cls) => print(t, cls),
  problem: (x) => { print(`${x.title}${x.line ? ` (line ${x.line})` : ''}${x.message ? ': ' + x.message : ''}`, 'err'); if (x.tip) print('Tip: ' + x.tip, 'muted'); if (x.line) editor.showError(x.line); },
  ask: (q, waiters) => new Promise((resolve, reject) => {
    if (q) print(String(q));
    const form = $('inputForm'), box = $('inputBox'); form.hidden = false; box.value = ''; box.focus();
    const cancel = () => { form.hidden = true; form.onsubmit = null; reject(new Error('OrangeStopped')); };
    waiters.add(cancel);
    form.onsubmit = (e) => { e.preventDefault(); waiters.delete(cancel); form.hidden = true; form.onsubmit = null; print(box.value, 'muted'); resolve(box.value); };
  }),
  setRunning,
  soundFile: async (name) => { const f = P && P.files.find((x) => base(x) === name || x === name); if (!f) return null; return URL.createObjectURL(new Blob([await store.readBinary(P.path, f)])); },
  show3d: (s) => { playScene = s; placeCanvas(); $('gameHint').hidden = true; },
  stop3d: () => { if (playScene) { playScene = null; placeCanvas(); $('gameHint').hidden = !$('screen2d').hidden || !$('pageBox').hidden; } },
});
window.__studio = { renderInspector, renderAnimate, scene: () => scene, project: () => P, engine: () => engine, store, select, addShape, setSection, openWork, saveAll, anim, play, team, settings: () => settings, texts }; // for tests
fillIcons();
setPickLang('orange');
loadSettings().then(async () => {
  await showHome();
  // desktop app: a project folder or .orange file opened from the computer
  if (window.orangeFiles && window.orangeFiles.onMenu) window.orangeFiles.onMenu((act) => { const f = ACTIONS[act]; if (f && (P || ['settings', 'lessons', 'keys', 'about', 'openFolder', 'scriptTypes', 'code3d', 'themeDark', 'themeLight', 'glass', 'updates'].includes(act))) f(); });
  if (window.orangeFiles && window.orangeFiles.checkUpdate && updateMode() !== 'off') setTimeout(() => checkUpdates(false), 2500);
  if (window.orangeFiles && window.orangeFiles.platform === 'darwin') { $('pageMenus').hidden = true; document.body.classList.add('mac'); }
  if (window.orangeFiles && window.orangeFiles.onOpenProject) window.orangeFiles.onOpenProject((dir) => { if (P && P.path === dir) return; if (P) saveAll(true).then(() => openWork(dir)); else openWork(dir); });
});
