// Orange Studio tools: Team coding, Sprite editor, Visual game builder, Version history,
// and project import/export (folders and ZIP files). They plug into the app through
// window.orangeStudioApi (see the end of app.js).
(() => {
'use strict';
const S = window.orangeStudioApi;
const { $, el, toast, term, hooks } = S;
const FIREBASE = 'https://www.gstatic.com/firebasejs/10.14.1/';

// ------------------------------------------------------------------ small helpers
function dialog(id, title, wide) {
  let d = $(id);
  if (!d) {
    d = el('dialog', 'tool' + (wide ? ' wide' : ''));
    d.id = id;
    d.setAttribute('aria-labelledby', id + 'Title');
    const head = el('div', 'toolhead');
    const h = el('h2', '', title); h.id = id + 'Title';
    const close = el('button', 'btn2', 'Close'); close.type = 'button';
    close.addEventListener('click', () => d.close());
    head.append(h, close);
    const body = el('div', 'toolbody'); body.id = id + 'Body';
    d.append(head, body);
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
  }
  return d;
}
function button(text, cls, onClick) { const b = el('button', cls || 'btn2', text); b.type = 'button'; if (onClick) b.addEventListener('click', onClick); return b; }
function field(labelText, input) { const l = el('label', 'field'); l.append(el('span', '', labelText), input); return l; }
function input(type, value, attrs = {}) { const i = el('input'); i.type = type; if (value !== undefined) i.value = value; for (const [k, v] of Object.entries(attrs)) i.setAttribute(k, v); return i; }
function download(name, blob) {
  const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = el('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('could not load ' + src)); document.head.append(s); });
}
const dataUrlToBytes = (url) => Uint8Array.from(atob(String(url).split(',')[1] || ''), (c) => c.charCodeAt(0));
function bytesToB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); }
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const extOf = (name) => (/\.([a-z0-9]+)$/i.exec(name) || [, ''])[1].toLowerCase();
const isImageName = (name) => Object.hasOwn(MIME, extOf(name));
const langOfName = (name) => (name.endsWith('.orangeplus') || name.endsWith('.py') ? 'plus' : name.endsWith('.orange') ? 'orange' : null);

// ------------------------------------------------------------------ ZIP files (no internet needed)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
// entries: [{ name, bytes }] -> Blob (stored, not compressed: simple and fast)
function makeZip(entries) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  for (const { name, bytes } of entries) {
    const n = enc.encode(name), crc = crc32(bytes);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint32(14, crc, true); local.setUint32(18, bytes.length, true); local.setUint32(22, bytes.length, true); local.setUint16(26, n.length, true);
    parts.push(local, n, bytes);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, bytes.length, true); c.setUint32(24, bytes.length, true); c.setUint16(28, n.length, true); c.setUint32(42, offset, true);
    central.push(c, n);
    offset += 30 + n.length + bytes.length;
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
// Blob -> [{ name, bytes }] (stored or deflated entries, the usual kinds)
async function readZip(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer()), dv = new DataView(buf.buffer);
  let e = buf.length - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('This is not a ZIP file.');
  const count = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const dec = new TextDecoder(), out = [];
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('This ZIP file looks damaged.');
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true);
    const xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    const start = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    const data = buf.subarray(start, start + csize);
    let bytes;
    if (method === 0) bytes = data.slice();
    else if (method === 8) bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else continue;
    out.push({ name, bytes });
  }
  return out;
}

// ------------------------------------------------------------------ import / export a project
const MAX_FILE = 1500000;
// adds files [{ name (may include folders), bytes }] to the right language project
function addFiles(list) {
  let added = 0, skipped = 0;
  const lang0 = S.lang();
  for (const { name: path, bytes } of list) {
    const name = path.split('/').pop();
    if (!name || name.startsWith('.') || /(^|\/)(node_modules|__pycache__|\.git)\//.test(path) || bytes.length > MAX_FILE) { skipped++; continue; }
    const lang = langOfName(name) || (isImageName(name) ? 'plus' : lang0); // pictures are used by Orange+ (pygame)
    if (isImageName(name)) S.setFile(lang, name, { kind: 'image', data: `data:${MIME[extOf(name)]};base64,${bytesToB64(bytes)}` });
    else if (langOfName(name) || /\.(txt|md|json|csv)$/i.test(name)) S.setFile(lang, name, { content: new TextDecoder().decode(bytes) });
    else { skipped++; continue; }
    added++;
    for (const fn of hooks.files) fn(lang, { changed: [S.filesOf(lang).find((f) => f.name === name)] });
  }
  S.refresh();
  toast(`Added ${added} file${added === 1 ? '' : 's'}${skipped ? `, skipped ${skipped}` : ''}`);
  term(`Imported ${added} file(s)${skipped ? ` (skipped ${skipped} that Orange can't use or that are too big)` : ''}.`, 'ok');
}
const folderInput = input('file', undefined, { webkitdirectory: '', multiple: '', hidden: '' });
const zipInput = input('file', undefined, { accept: '.zip,application/zip', hidden: '' });
document.body.append(folderInput, zipInput);
folderInput.addEventListener('change', async () => {
  const list = [];
  for (const f of folderInput.files) list.push({ name: f.webkitRelativePath || f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
  folderInput.value = '';
  addFiles(list);
});
zipInput.addEventListener('change', async () => {
  const f = zipInput.files[0]; zipInput.value = '';
  if (!f) return;
  try { addFiles(await readZip(f)); } catch (e) { toast('Could not open that ZIP: ' + e.message); }
});
function exportProject() {
  const lang = S.lang(), p = S.proj(), enc = new TextEncoder();
  const entries = p.files.map((f) => ({ name: f.name, bytes: S.isImage(f) ? dataUrlToBytes(f.data) : enc.encode(f.content || '') }));
  download(`${(p.name || 'orange-project').replace(/[^\w.-]+/g, '-')}.zip`, makeZip(entries));
  term(`Exported ${entries.length} file(s) of your ${S.LANGS[lang].name} project.`, 'ok');
}

// ------------------------------------------------------------------ Version history
const HIST = 'orange-studio-history-v1';
let history = [];
try { history = JSON.parse(localStorage.getItem(HIST)) || []; } catch (e) { history = []; }
const lastSnap = new Map();
let histTimer = 0;
function snapshot(lang, f) {
  if (!f || S.isImage(f)) return;
  const key = lang + '/' + f.name;
  if (lastSnap.get(key) === f.content) return;
  lastSnap.set(key, f.content);
  history.unshift({ time: Date.now(), lang, file: f.name, code: f.content });
  history = history.slice(0, 80);
  try { localStorage.setItem(HIST, JSON.stringify(history)); } catch (e) { history = history.slice(0, 20); }
}
hooks.edit.push((lang, f) => { clearTimeout(histTimer); histTimer = setTimeout(() => snapshot(lang, f), 1500); });
hooks.switch.push((lang, f) => { if (f && !S.isImage(f) && !lastSnap.has(lang + '/' + f.name)) lastSnap.set(lang + '/' + f.name, f.content); });
function openHistory() {
  const d = dialog('historyDlg', 'Version history');
  const body = $('historyDlgBody'); body.textContent = '';
  body.append(el('p', 'hint2', 'Orange saves copies of your files on this computer as you work (the newest 80). Restore puts an old copy back; your current code is saved here first.'));
  const list = el('div', 'histlist');
  if (!history.length) list.append(el('p', 'hint2', 'No saved versions yet. Edit a file and wait a moment.'));
  for (const item of history) {
    const row = el('div', 'histrow');
    const info = el('div');
    info.append(el('b', '', item.file), el('small', '', ` · ${S.LANGS[item.lang]?.name || ''} · ${new Date(item.time).toLocaleString()} · ${item.code.split('\n').length} lines`));
    const pre = el('pre', '', item.code.split('\n').slice(0, 6).join('\n') + (item.code.split('\n').length > 6 ? '\n…' : ''));
    info.append(pre);
    row.append(info, button('Restore', 'btn2', () => {
      if (!confirm(`Put this version of ${item.file} back?`)) return;
      const cur = S.filesOf(item.lang).find((f) => f.name === item.file);
      if (cur && !S.isImage(cur)) snapshot(item.lang, cur);
      if (S.lang() !== item.lang) S.setLang(item.lang);
      const f = S.setFile(item.lang, item.file, { content: item.code });
      S.openFile(item.file); S.refresh();
      for (const fn of hooks.files) fn(item.lang, { changed: [f] });
      d.close(); toast(`Restored ${item.file}`);
    }));
    list.append(row);
  }
  body.append(list);
  if (history.length) body.append(button('Clear history', 'btn2 danger', () => { if (!confirm('Delete all saved versions?')) return; history = []; localStorage.removeItem(HIST); openHistory(); }));
  if (!d.open) d.showModal();
}

// ------------------------------------------------------------------ Visual game builder
function openBuilder() {
  const d = dialog('builderDlg', 'Visual game builder', true);
  const body = $('builderDlgBody'); body.textContent = '';
  const lang = S.lang();
  body.append(el('p', 'hint2', `Pick the settings for a simple game where a player moves with the arrow keys. Create game makes a new ${S.LANGS[lang].name} file with the code.`));
  const w = input('number', 640, { min: 160, max: 1200 }), h = input('number', 400, { min: 120, max: 900 });
  const bg = input('color', '#1b2a44'), pc = input('color', '#f26a1b'), size = input('number', 36, { min: 8, max: 120 }), speed = input('number', 5, { min: 1, max: 20 });
  const coin = input('checkbox'); coin.checked = true;
  const grid = el('div', 'buildgrid');
  const form = el('div', 'buildform');
  form.append(field('Width', w), field('Height', h), field('Background', bg), field('Player colour', pc), field('Player size', size), field('Speed', speed), field('Add a coin to collect', coin));
  const prev = el('canvas'); prev.width = 480; prev.height = 320; prev.className = 'buildprev';
  grid.append(form, prev);
  body.append(grid);
  const vals = () => ({ W: Math.max(160, Math.min(1200, +w.value || 640)), H: Math.max(120, Math.min(900, +h.value || 400)), B: bg.value, P: pc.value, Z: Math.max(8, Math.min(120, +size.value || 36)), V: Math.max(1, Math.min(20, +speed.value || 5)), C: coin.checked });
  const draw = () => {
    const v = vals(), g = prev.getContext('2d'), k = Math.min(prev.width / v.W, prev.height / v.H);
    g.fillStyle = '#0b121a'; g.fillRect(0, 0, prev.width, prev.height);
    g.fillStyle = v.B; g.fillRect(0, 0, v.W * k, v.H * k);
    g.fillStyle = v.P; g.fillRect(100 * k, 100 * k, v.Z * k, v.Z * k);
    if (v.C) { g.fillStyle = 'gold'; g.beginPath(); g.arc((v.W - 120) * k, (v.H / 2) * k, 10 * k, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(`${v.W} × ${v.H}`, 8, 16);
  };
  for (const i of [w, h, bg, pc, size, speed, coin]) i.addEventListener('input', draw);
  draw();
  body.append(el('div', 'row2'));
  body.lastChild.append(button('Create game', 'run', () => {
    const v = vals();
    const code = lang === 'orange' ? `// Made with the Visual game builder. Click the game, then use the arrow keys.
canvas(${v.W}, ${v.H})
x = 100
y = 100
${v.C ? `coinX = ${v.W - 120}\ncoinY = ${Math.round(v.H / 2)}\n` : ''}forever
  claim key.down("left")
    x = x - ${v.V}
  end
  claim key.down("right")
    x = x + ${v.V}
  end
  claim key.down("up")
    y = y - ${v.V}
  end
  claim key.down("down")
    y = y + ${v.V}
  end
  x = math.max(0, math.min(${v.W - v.Z}, x))
  y = math.max(0, math.min(${v.H - v.Z}, y))
${v.C ? `  claim x < coinX + 10 and coinX - 10 < x + ${v.Z} and y < coinY + 10 and coinY - 10 < y + ${v.Z}
    score.add(1)
    sound.play("coin")
    coinX = math.randomInt(20, ${v.W - 20})
    coinY = math.randomInt(20, ${v.H - 20})
  end
` : ''}  Draw.clear("${v.B}")
${v.C ? '  Draw.circle(coinX, coinY, 10, "gold")\n' : ''}  Draw.rect(x, y, ${v.Z}, ${v.Z}, "${v.P}")
${v.C ? '  Draw.text("Score: " + score.value, 10, 22, "white")\n' : ''}end
` : `# Made with the Visual game builder. Click the game, then use the arrow keys.
import pygame
import random

pygame.init()
WIDTH, HEIGHT = ${v.W}, ${v.H}
screen = pygame.display.set_mode((WIDTH, HEIGHT))
clock = pygame.time.Clock()
player = pygame.Rect(100, 100, ${v.Z}, ${v.Z})
speed = ${v.V}
${v.C ? 'coin = pygame.Rect(WIDTH - 130, HEIGHT // 2 - 10, 20, 20)\npoints = 0\nfont = pygame.font.Font(None, 28)\n' : ''}running = True

while running:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False
    keys = pygame.key.get_pressed()
    if keys[pygame.K_LEFT]: player.x -= speed
    if keys[pygame.K_RIGHT]: player.x += speed
    if keys[pygame.K_UP]: player.y -= speed
    if keys[pygame.K_DOWN]: player.y += speed
    player.x = max(0, min(WIDTH - player.width, player.x))
    player.y = max(0, min(HEIGHT - player.height, player.y))
${v.C ? `    if player.colliderect(coin):
        points += 1
        sound.play("coin")
        coin.x = random.randint(0, WIDTH - 20)
        coin.y = random.randint(0, HEIGHT - 20)
` : ''}    screen.fill("${v.B}")
${v.C ? '    pygame.draw.circle(screen, "gold", coin.center, 10)\n' : ''}    pygame.draw.rect(screen, "${v.P}", player)
${v.C ? '    screen.blit(font.render("Score: " + str(points), True, "white"), (10, 10))\n' : ''}    pygame.display.flip()
    clock.tick(60)

pygame.quit()
`;
    S.newFile('my-game', code);
    d.close(); toast('Made my-game. Press Run!');
  }));
  if (!d.open) d.showModal();
}

// ------------------------------------------------------------------ Sprite editor
const SP = { W: 128, H: 128, frames: [], cur: 0, tool: 'brush', drawing: false, start: null, end: null, last: null, before: null, timer: 0 };
const sp = (id) => $('sp_' + id);
function spSave() { const c = sp('canvas'); if (c && SP.frames[SP.cur]) SP.frames[SP.cur] = c.getContext('2d').getImageData(0, 0, SP.W, SP.H); }
function spRender() {
  const c = sp('canvas'), o = sp('overlay'), on = sp('onion');
  if (!c) return;
  const g = c.getContext('2d'), og = o.getContext('2d'), ong = on.getContext('2d');
  g.clearRect(0, 0, SP.W, SP.H); if (SP.frames[SP.cur]) g.putImageData(SP.frames[SP.cur], 0, 0);
  ong.clearRect(0, 0, SP.W, SP.H);
  if (sp('onionOn').checked && SP.frames.length > 1) {
    const ghost = document.createElement('canvas'); ghost.width = SP.W; ghost.height = SP.H;
    ghost.getContext('2d').putImageData(SP.frames[(SP.cur - 1 + SP.frames.length) % SP.frames.length], 0, 0);
    ong.save(); ong.globalAlpha = 0.25; ong.drawImage(ghost, 0, 0); ong.restore();
  }
  og.clearRect(0, 0, SP.W, SP.H);
  if (sp('gridOn').checked) {
    og.strokeStyle = 'rgba(130,150,170,.3)'; og.lineWidth = 0.5;
    for (let n = 0; n <= Math.max(SP.W, SP.H); n += 8) { og.beginPath(); og.moveTo(n + 0.5, 0); og.lineTo(n + 0.5, SP.H); og.stroke(); og.beginPath(); og.moveTo(0, n + 0.5); og.lineTo(SP.W, n + 0.5); og.stroke(); }
  }
  sp('count').textContent = `Frame ${SP.cur + 1} of ${SP.frames.length} · ${SP.W} × ${SP.H} px`;
}
function spTimeline() {
  const strip = sp('frames'); strip.textContent = '';
  SP.frames.forEach((f, i) => {
    const b = el('button', 'spframe' + (i === SP.cur ? ' active' : '')); b.type = 'button'; b.title = 'Frame ' + (i + 1); b.setAttribute('aria-label', 'Frame ' + (i + 1));
    const t = el('canvas'); t.width = SP.W; t.height = SP.H; t.getContext('2d').putImageData(f, 0, 0);
    b.append(t, el('span', '', String(i + 1)));
    b.addEventListener('click', () => { spSave(); SP.cur = i; spRefresh(); });
    strip.append(b);
  });
}
function spRefresh() { spRender(); spTimeline(); }
function spSize(w, h) {
  SP.W = w; SP.H = h;
  for (const id of ['canvas', 'overlay', 'onion']) { sp(id).width = w; sp(id).height = h; }
  spZoom();
}
function spZoom() { const z = +sp('zoom').value || 3; const st = sp('stack'); st.style.width = SP.W * z + 'px'; st.style.height = SP.H * z + 'px'; }
const spBlank = (f) => !f || f.data.every((v, i) => (i % 4 === 3 ? v === 0 : true));
function spPoint(e) { const r = sp('canvas').getBoundingClientRect(); return [Math.max(0, Math.min(SP.W - 1, Math.floor((e.clientX - r.left) * SP.W / r.width))), Math.max(0, Math.min(SP.H - 1, Math.floor((e.clientY - r.top) * SP.H / r.height)))]; }
function spFill(x, y, hex) {
  const g = sp('canvas').getContext('2d'), img = g.getImageData(0, 0, SP.W, SP.H), d = img.data;
  const t = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16), 255];
  const i0 = (y * SP.W + x) * 4, s0 = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
  if (s0.every((v, i) => v === t[i])) return;
  const seen = new Uint8Array(SP.W * SP.H), stack = [[x, y]];
  while (stack.length) {
    const [px, py] = stack.pop();
    if (px < 0 || py < 0 || px >= SP.W || py >= SP.H) continue;
    const pi = py * SP.W + px; if (seen[pi]) continue;
    const ii = pi * 4; if (d[ii] !== s0[0] || d[ii + 1] !== s0[1] || d[ii + 2] !== s0[2] || d[ii + 3] !== s0[3]) continue;
    seen[pi] = 1; d[ii] = t[0]; d[ii + 1] = t[1]; d[ii + 2] = t[2]; d[ii + 3] = t[3];
    stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  g.putImageData(img, 0, 0);
}
function spShape(g, tool, x1, y1, x2, y2, size, color) {
  g.strokeStyle = g.fillStyle = color; g.lineWidth = size; g.lineCap = g.lineJoin = 'round';
  const l = Math.min(x1, x2), t = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
  if (tool === 'line') { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
  else if (tool === 'rect') g.strokeRect(l, t, w, h);
  else if (tool === 'fillrect') g.fillRect(l, t, w || 1, h || 1);
  else if (tool === 'ellipse' || tool === 'fillellipse') { g.beginPath(); g.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2); if (tool === 'fillellipse') g.fill(); else g.stroke(); }
}
const FREEHAND = ['brush', 'pencil', 'eraser'];
function spPaint(e) {
  const g = sp('canvas').getContext('2d'), [x, y] = spPoint(e), size = Math.max(1, +sp('size').value || 4), color = sp('color').value;
  if (SP.tool === 'fill') { spFill(x, y, color); return; }
  if (SP.tool === 'eyedropper') { const p = g.getImageData(x, y, 1, 1).data; sp('color').value = '#' + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); return; }
  if (FREEHAND.includes(SP.tool)) {
    g.globalCompositeOperation = SP.tool === 'eraser' ? 'destination-out' : 'source-over';
    g.fillStyle = g.strokeStyle = color; g.lineWidth = SP.tool === 'pencil' ? 1 : size; g.lineCap = 'round';
    if (SP.last) { g.beginPath(); g.moveTo(SP.last[0], SP.last[1]); g.lineTo(x, y); g.stroke(); }
    else { g.beginPath(); g.arc(x, y, SP.tool === 'pencil' ? 0.5 : size / 2, 0, Math.PI * 2); g.fill(); }
    g.globalCompositeOperation = 'source-over'; SP.last = [x, y];
    return;
  }
  if (SP.start) { const og = sp('overlay').getContext('2d'); og.clearRect(0, 0, SP.W, SP.H); spShape(og, SP.tool, SP.start[0], SP.start[1], x, y, size, color); }
}
function spStop() { clearInterval(SP.timer); SP.timer = 0; if (sp('play')) sp('play').textContent = 'Play'; }
function spPlay() {
  spSave(); spStop();
  const fps = Math.max(1, Math.min(30, +sp('fps').value || 8)); let i = 0;
  sp('play').textContent = 'Playing…';
  SP.timer = setInterval(() => { SP.cur = i++ % SP.frames.length; spRender(); spTimeline(); }, 1000 / fps);
}
async function fileToImage(file) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file);
  const url = URL.createObjectURL(file);
  try { return await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('could not open the picture')); im.src = url; }); } finally { URL.revokeObjectURL(url); }
}
async function spImportPngs(files) {
  spStop(); spSave();
  const got = [];
  for (const file of files) {
    try {
      const bm = await fileToImage(file);
      const c = document.createElement('canvas'); c.width = SP.W; c.height = SP.H;
      const g = c.getContext('2d', { willReadFrequently: true }), k = Math.min(1, SP.W / bm.width, SP.H / bm.height);
      const w = Math.max(1, Math.round(bm.width * k)), h = Math.max(1, Math.round(bm.height * k));
      g.drawImage(bm, Math.floor((SP.W - w) / 2), Math.floor((SP.H - h) / 2), w, h);
      got.push(g.getImageData(0, 0, SP.W, SP.H));
    } catch (e) { toast(`Could not open ${file.name}`); }
  }
  if (!got.length) return;
  if (SP.frames.length === 1 && spBlank(SP.frames[0])) { SP.frames = got; SP.cur = 0; } else { SP.frames.splice(SP.cur + 1, 0, ...got); SP.cur++; }
  spRefresh(); toast(`Added ${got.length} frame(s)`);
}
function spFindParts(img) {
  const { width, height, data } = img, total = width * height, seen = new Uint8Array(total), q = new Int32Array(total), parts = [];
  for (let s = 0; s < total; s++) {
    if (seen[s] || data[s * 4 + 3] === 0) continue;
    let head = 0, tail = 0, x0 = width, y0 = height, x1 = -1, y1 = -1, n = 0;
    q[tail++] = s; seen[s] = 1;
    while (head < tail) {
      const i = q[head++], x = i % width, y = (i / width) | 0; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy; if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx; if (!seen[j] && data[j * 4 + 3] !== 0) { seen[j] = 1; q[tail++] = j; }
      }
    }
    if (n >= 4) parts.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  return parts.sort((a, b) => a.y - b.y || a.x - b.x);
}
async function spImportSheet(file) {
  spStop(); spSave();
  try {
    const bm = await fileToImage(file);
    const src = document.createElement('canvas'); src.width = bm.width; src.height = bm.height;
    const g = src.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0);
    let crops = spFindParts(g.getImageData(0, 0, bm.width, bm.height));
    if (crops.length < 2) {
      const fw = +sp('sheetW').value, fh = +sp('sheetH').value;
      if (!(fw > 0 && fh > 0) || bm.width % fw || bm.height % fh) throw new Error(`Orange could not find separate sprites. Enter the size of one frame so the ${bm.width} × ${bm.height} sheet can be cut into a grid.`);
      crops = [];
      for (let y = 0; y < bm.height / fh; y++) for (let x = 0; x < bm.width / fw; x++) crops.push({ x: x * fw, y: y * fh, w: fw, h: fh });
    }
    if (crops.length > 200) throw new Error('That sheet has too many pieces (more than 200).');
    const W = Math.max(...crops.map((c) => c.w)), H = Math.max(...crops.map((c) => c.h));
    if (W > 512 || H > 512) throw new Error('Frames can be up to 512 × 512 pixels.');
    const frames = crops.map((c) => { const fc = document.createElement('canvas'); fc.width = W; fc.height = H; const fg = fc.getContext('2d'); fg.putImageData(g.getImageData(c.x, c.y, c.w, c.h), Math.floor((W - c.w) / 2), Math.floor((H - c.h) / 2)); return fg.getImageData(0, 0, W, H); });
    if (SP.frames.some((f) => !spBlank(f)) && !confirm('Importing this sprite sheet replaces your current frames. Continue?')) return;
    spSize(W, H); SP.frames = frames; SP.cur = 0; spRefresh();
    toast(`Imported ${frames.length} frames`);
  } catch (e) { alert('Sprite sheet: ' + e.message); }
}
async function frameBlobs() {
  spSave();
  const out = [];
  for (const f of SP.frames) { const c = document.createElement('canvas'); c.width = SP.W; c.height = SP.H; c.getContext('2d').putImageData(f, 0, 0); out.push(await new Promise((r) => c.toBlob(r, 'image/png'))); }
  return out;
}
function openSprites() {
  const d = dialog('spriteDlg', 'Sprite editor', true);
  const body = $('spriteDlgBody');
  if (!sp('canvas')) {
    body.innerHTML = `
<div class="sptools">
  <label class="field"><span>Tool</span><select id="sp_tool"><option value="brush">Brush</option><option value="pencil">Pencil</option><option value="eraser">Eraser</option><option value="fill">Fill bucket</option><option value="eyedropper">Colour picker</option><option value="line">Line</option><option value="rect">Rectangle</option><option value="fillrect">Filled rectangle</option><option value="ellipse">Oval</option><option value="fillellipse">Filled oval</option></select></label>
  <label class="field"><span>Colour</span><input id="sp_color" type="color" value="#f26a1b"></label>
  <label class="field"><span>Size</span><input id="sp_size" type="range" min="1" max="24" value="5"></label>
  <label class="field"><span>Zoom</span><select id="sp_zoom"><option value="2">200%</option><option value="3" selected>300%</option><option value="4">400%</option><option value="5">500%</option></select></label>
  <label class="check"><input id="sp_gridOn" type="checkbox" checked> Grid</label>
  <label class="check"><input id="sp_onionOn" type="checkbox"> Onion skin</label>
  <span class="spcount" id="sp_count"></span>
</div>
<div class="spwork">
  <div class="spstage"><div class="spstack" id="sp_stack"><canvas id="sp_onion" width="128" height="128"></canvas><canvas id="sp_canvas" width="128" height="128" aria-label="Drawing canvas"></canvas><canvas id="sp_overlay" width="128" height="128" aria-hidden="true"></canvas></div></div>
  <aside class="spside">
    <h3>Frames</h3>
    <div class="spframes" id="sp_frames"></div>
    <div class="spbtns"><button type="button" class="btn2" id="sp_add">+ Add</button><button type="button" class="btn2" id="sp_dup">Duplicate</button><button type="button" class="btn2" id="sp_del">Delete</button><button type="button" class="btn2" id="sp_left" aria-label="Move frame left">←</button><button type="button" class="btn2" id="sp_right" aria-label="Move frame right">→</button></div>
    <h3>Import</h3>
    <div class="spbtns"><button type="button" class="btn2" id="sp_png">PNG pictures…</button><button type="button" class="btn2" id="sp_sheet">Sprite sheet…</button></div>
    <div class="spbtns"><label class="field small"><span>Frame W</span><input id="sp_sheetW" type="number" min="1" value="32"></label><label class="field small"><span>Frame H</span><input id="sp_sheetH" type="number" min="1" value="32"></label></div>
    <p class="hint2">A sprite sheet is cut where there are clear gaps between pictures. If there are none, enter one frame's size.</p>
    <h3>Play</h3>
    <div class="spbtns"><button type="button" class="btn2" id="sp_play">Play</button><button type="button" class="btn2" id="sp_stop">Stop</button><label class="field small"><span>FPS</span><input id="sp_fps" type="number" min="1" max="30" value="8"></label></div>
    <h3>Save</h3>
    <div class="spbtns"><button type="button" class="btn2" id="sp_exportSheet">Sprite sheet PNG</button><button type="button" class="btn2" id="sp_exportZip">Frames as ZIP</button></div>
    <button type="button" class="run" id="sp_insert">Use in my game</button>
    <p class="hint2" id="sp_insertHint"></p>
  </aside>
</div>`;
    const pngIn = input('file', undefined, { accept: 'image/png,.png', multiple: '', hidden: '' }), sheetIn = input('file', undefined, { accept: 'image/png,.png', hidden: '' });
    body.append(pngIn, sheetIn);
    sp('tool').onchange = (e) => { SP.tool = e.target.value; SP.start = null; };
    sp('gridOn').onchange = sp('onionOn').onchange = spRender;
    sp('zoom').onchange = spZoom;
    const c = sp('canvas');
    c.onpointerdown = (e) => {
      spStop(); spSave(); SP.drawing = true; c.setPointerCapture(e.pointerId);
      SP.start = SP.end = spPoint(e); SP.last = null; SP.before = c.getContext('2d').getImageData(0, 0, SP.W, SP.H);
      spPaint(e);
      if (SP.tool === 'fill' || SP.tool === 'eyedropper') { SP.drawing = false; spSave(); spRefresh(); }
    };
    c.onpointermove = (e) => { if (!SP.drawing) return; SP.end = spPoint(e); spPaint(e); };
    const finish = () => {
      if (!SP.drawing) return;
      if (!FREEHAND.includes(SP.tool)) { const g = c.getContext('2d'); g.putImageData(SP.before, 0, 0); spShape(g, SP.tool, SP.start[0], SP.start[1], SP.end[0], SP.end[1], Math.max(1, +sp('size').value || 4), sp('color').value); }
      sp('overlay').getContext('2d').clearRect(0, 0, SP.W, SP.H);
      SP.drawing = false; SP.start = SP.last = null; spSave(); spRefresh();
    };
    c.onpointerup = (e) => { SP.end = spPoint(e); if (FREEHAND.includes(SP.tool)) spPaint(e); finish(); };
    c.onpointercancel = finish;
    sp('add').onclick = () => { spSave(); SP.frames.splice(SP.cur + 1, 0, new ImageData(SP.W, SP.H)); SP.cur++; spRefresh(); };
    sp('dup').onclick = () => { spSave(); SP.frames.splice(SP.cur + 1, 0, new ImageData(new Uint8ClampedArray(SP.frames[SP.cur].data), SP.W, SP.H)); SP.cur++; spRefresh(); };
    sp('del').onclick = () => { if (SP.frames.length === 1) SP.frames[0] = new ImageData(SP.W, SP.H); else { SP.frames.splice(SP.cur, 1); SP.cur = Math.min(SP.cur, SP.frames.length - 1); } spRefresh(); };
    const move = (dlt) => { const t = SP.cur + dlt; if (t < 0 || t >= SP.frames.length) return; spSave(); [SP.frames[SP.cur], SP.frames[t]] = [SP.frames[t], SP.frames[SP.cur]]; SP.cur = t; spRefresh(); };
    sp('left').onclick = () => move(-1); sp('right').onclick = () => move(1);
    sp('png').onclick = () => pngIn.click(); sp('sheet').onclick = () => sheetIn.click();
    pngIn.onchange = async () => { await spImportPngs([...pngIn.files]); pngIn.value = ''; };
    sheetIn.onchange = async () => { if (sheetIn.files[0]) await spImportSheet(sheetIn.files[0]); sheetIn.value = ''; };
    sp('play').onclick = spPlay; sp('stop').onclick = spStop;
    sp('exportSheet').onclick = () => { spSave(); const cv = document.createElement('canvas'); cv.width = SP.W * SP.frames.length; cv.height = SP.H; const g = cv.getContext('2d'); SP.frames.forEach((f, i) => g.putImageData(f, i * SP.W, 0)); cv.toBlob((b) => download('sprite-sheet.png', b)); };
    sp('exportZip').onclick = async () => { const blobs = await frameBlobs(); const entries = []; for (let i = 0; i < blobs.length; i++) entries.push({ name: `frame_${i + 1}.png`, bytes: new Uint8Array(await blobs[i].arrayBuffer()) }); download('animation-frames.zip', makeZip(entries)); };
    sp('insert').onclick = insertAnimation;
    if (innerWidth < 600) sp('zoom').value = '2';
    d.addEventListener('close', spStop);
  }
  if (!SP.frames.length) SP.frames = [new ImageData(SP.W, SP.H)];
  sp('insertHint').textContent = 'Adds the frames to your Orange+ project as pictures and puts animation code into the file you have open (Orange+ uses pygame pictures).';
  spZoom(); spRefresh();
  if (!d.open) d.showModal();
}
async function insertAnimation() {
  const b = sp('insert'); if (b.disabled) return;
  b.disabled = true; b.textContent = 'Adding…';
  try {
    if (S.lang() !== 'plus') { S.setLang('plus'); toast('Animations use pictures, so they go into your Orange+ project'); }
    const blobs = await frameBlobs();
    for (let i = 0; i < blobs.length; i++) {
      const data = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blobs[i]); });
      const f = S.setFile('plus', `frame_${i + 1}.png`, { kind: 'image', data });
      for (const fn of hooks.files) fn('plus', { changed: [f] });
    }
    const fps = Math.max(1, Math.min(30, +sp('fps').value || 8));
    let f = S.activeFile();
    if (!f || S.isImage(f)) { S.newFile('animation', ''); f = S.activeFile(); }
    const code = f.content || '';
    const screenName = (/^([A-Za-z_]\w*)\s*=\s*pygame\.display\.set_mode\s*\(/m.exec(code) || [, 'screen'])[1];
    const setup = `# Animation frames made in the Sprite editor
sprite_frames = [${SP.frames.map((_, i) => `pygame.image.load("frame_${i + 1}.png")`).join(', ')}]
sprite_fps = ${fps}
sprite_index = 0
sprite_timer = 0

def next_sprite_frame():
    global sprite_index, sprite_timer
    sprite_timer += 1
    if sprite_timer >= max(1, 60 // sprite_fps):
        sprite_index = (sprite_index + 1) % len(sprite_frames)
        sprite_timer = 0
    return sprite_frames[sprite_index]
`;
    const draw = `${screenName}.blit(next_sprite_frame(), (100, 100))`;
    let out;
    const loop = /^while\s+.+:\s*$/m.exec(code);
    if (!code.trim()) {
      out = `import pygame\npygame.init()\nscreen = pygame.display.set_mode((400, 300))\nclock = pygame.time.Clock()\n\n${setup}\nrunning = True\nwhile running:\n    for event in pygame.event.get():\n        if event.type == pygame.QUIT:\n            running = False\n    screen.fill("midnightblue")\n    ${draw}\n    pygame.display.flip()\n    clock.tick(60)\n`;
    } else if (loop && !code.includes('next_sprite_frame')) {
      const before = code.slice(0, loop.index), after = code.slice(loop.index);
      const lines = after.split('\n');
      let at = lines.findIndex((l, i) => i > 0 && /\.display\.(flip|update)\s*\(/.test(l));
      if (at < 0) at = lines.findIndex((l, i) => i > 0 && /\.tick\s*\(/.test(l));
      if (at > 0) lines.splice(at, 0, (/^\s*/.exec(lines[at])[0] || '    ') + draw);
      out = (/^\s*import pygame\s*$/m.test(before) ? '' : 'import pygame\n') + before + setup + '\n' + lines.join('\n') + (at > 0 ? '' : `\n# Put this line inside your game loop where you draw:\n# ${draw}\n`);
    } else if (!code.includes('next_sprite_frame')) {
      out = code.replace(/\s*$/, '\n\n') + (/^\s*import pygame\s*$/m.test(code) ? '' : 'import pygame\n') + setup + `\n# Put this line inside your game loop where you draw:\n# ${draw}\n`;
    } else out = code;
    S.replaceAll(out);
    $('spriteDlg').close();
    toast(`Added ${blobs.length} frame picture(s) and the animation code`);
  } catch (e) { alert('Could not add the animation: ' + e.message); }
  finally { b.disabled = false; b.textContent = 'Use in my game'; }
}

// ------------------------------------------------------------------ Team coding (Firebase)
const T = { app: null, auth: null, db: null, uid: '', room: '', ref: null, owner: '', members: {}, applying: false, sent: new Map(), pending: new Map(), timer: 0, cursorTimer: 0, run: null, runId: '', frameTimer: 0, viewing: null };
const TEAM_CFG = 'orangeTeamFirebaseConfig', TEAM_NAME = 'orangeTeamDisplayName';
const keyOf = (path) => encodeURIComponent(path).replace(/\./g, '%2E');
const sigOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16) + ':' + s.length; };
const COLORS = ['#e05b32', '#277da1', '#7b61a8', '#26966f', '#c18b22', '#c04c87'];
const colorOf = (uid) => { let h = 0; for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0; return COLORS[h % COLORS.length]; };
const TS = () => window.firebase.database.ServerValue.TIMESTAMP;

function teamSay(msg, kind) { const s = $('teamStatus'); if (s) { s.textContent = msg; s.className = 'teamstatus ' + (kind || ''); } }
function setTeamBadge() {
  const b = $('teamBtn');
  b.classList.toggle('live', !!T.ref);
  b.lastChild.textContent = T.ref ? `Team · ${Object.keys(T.members).length || 1}` : 'Team';
}
function readConfig(raw) {
  raw = String(raw || '').trim();
  if (!raw) throw new Error('Paste your Firebase web app settings first.');
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a >= 0 && b > a) raw = raw.slice(a, b + 1);
  let cfg;
  try { cfg = JSON.parse(raw.replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}')); }
  catch (e) { throw new Error("Couldn't read those settings. Paste the firebaseConfig { ... } object from the Firebase console."); }
  for (const k of ['apiKey', 'projectId', 'databaseURL', 'appId']) if (!cfg[k]) throw new Error(`The settings need ${k}. Turn on Realtime Database in Firebase, then copy the settings again.`);
  return cfg;
}
async function connect() {
  const cfg = readConfig($('teamCfg').value);
  if (!window.firebase || !window.firebase.database) {
    teamSay('Loading Firebase…');
    await loadScript(FIREBASE + 'firebase-app-compat.js');
    await loadScript(FIREBASE + 'firebase-auth-compat.js');
    await loadScript(FIREBASE + 'firebase-database-compat.js');
  }
  localStorage.setItem(TEAM_CFG, JSON.stringify(cfg));
  if (!T.app) {
    try { T.app = window.firebase.app('orange-code-team'); } catch (e) { T.app = window.firebase.initializeApp(cfg, 'orange-code-team'); }
    T.auth = T.app.auth(); T.db = T.app.database();
  }
  T.uid = T.auth.currentUser ? T.auth.currentUser.uid : (await T.auth.signInAnonymously()).user.uid;
  $('teamConn').textContent = 'Connected to Firebase';
}
function myName() {
  const n = $('teamName').value.trim().slice(0, 24);
  if (!n) throw new Error('Type your name first, so teammates know who you are.');
  localStorage.setItem(TEAM_NAME, n);
  T.name = n;
  return n;
}
function makeCode() { const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = new Uint8Array(8); crypto.getRandomValues(b); return Array.from(b, (x) => c[x % c.length]).join(''); }
function teamButtons() {
  const on = !!T.ref;
  $('teamCreate').disabled = on; $('teamJoin').disabled = on; $('teamLeave').disabled = !on; $('teamCopy').disabled = !on;
  setTeamBadge();
}
// ---- files
function publishFile(lang, f) {
  if (!T.ref || T.applying || !f) return;
  const path = `${lang}/${f.name}`;
  T.pending.set(path, { lang, f });
  clearTimeout(T.timer);
  T.timer = setTimeout(flushFiles, 250);
}
async function flushFiles() {
  const items = [...T.pending.values()]; T.pending.clear();
  for (const { lang, f } of items) {
    if (!T.ref) return;
    const path = `${lang}/${f.name}`, ref = T.ref.child('sharedFiles/' + keyOf(path));
    try {
      if (S.isImage(f)) {
        const b64 = String(f.data).split(',')[1] || '', sig = sigOf(b64);
        if (T.sent.get(path) === sig) continue;
        const size = 180 * 1024, chunks = Math.ceil(b64.length / size);
        await ref.set({ path, name: f.name, lang, kind: 'image', mime: String(f.data).slice(5, String(f.data).indexOf(';')), chunkCount: chunks, signature: sig, ownerUid: T.uid, complete: false, updatedAt: TS() });
        for (let i = 0; i < chunks; i++) await ref.child('chunks/' + i).set(b64.slice(i * size, (i + 1) * size));
        await ref.update({ complete: true, updatedAt: TS() });
        T.sent.set(path, sig);
      } else {
        const sig = sigOf(f.content || '');
        if (T.sent.get(path) === sig) continue;
        T.sent.set(path, sig);
        await ref.set({ path, name: f.name, lang, kind: 'text', text: f.content || '', signature: sig, ownerUid: T.uid, complete: true, chunkCount: 0, updatedAt: TS() });
      }
    } catch (e) { teamSay('Sharing a file failed: ' + (e.message || e.code), 'bad'); }
  }
}
async function receiveFile(snap) {
  const m = snap.val();
  if (!T.ref || !m || !m.complete || !m.path || !m.lang || !S.LANGS[m.lang] || !m.name || /[\\/]/.test(m.name)) return;
  if (T.sent.get(m.path) === m.signature) return;
  try {
    T.applying = true;
    if (m.kind === 'image') {
      const chunks = (await T.ref.child('sharedFiles/' + snap.key + '/chunks').once('value')).val() || {};
      let b64 = '';
      for (let i = 0; i < (m.chunkCount || 0); i++) { if (typeof chunks[i] !== 'string') throw new Error('part of the picture is missing'); b64 += chunks[i]; }
      if (sigOf(b64) !== m.signature || !/^image\/(png|jpeg|gif|webp)$/.test(m.mime)) throw new Error('the picture could not be checked');
      S.setFile(m.lang, m.name, { kind: 'image', data: `data:${m.mime};base64,${b64}` });
    } else if (typeof m.text === 'string') {
      S.setFile(m.lang, m.name, { content: m.text });
    }
    T.sent.set(m.path, m.signature);
    renderCursors();
  } catch (e) { teamSay(`Could not receive ${m.name}: ${e.message}`, 'bad'); }
  finally { T.applying = false; }
}
function removedFile(snap) {
  const m = snap.val();
  if (!m || !m.lang || !m.name || m.ownerUid === T.uid) return;
  T.sent.delete(m.path);
  S.removeFile(m.lang, m.name);
  toast(`A teammate deleted ${m.name}`);
}
hooks.edit.push((lang, f) => publishFile(lang, f));
hooks.files.push((lang, change) => {
  for (const f of change.changed || []) publishFile(lang, f);
  for (const name of change.removed || []) {
    if (!T.ref) continue;
    const path = `${lang}/${name}`;
    T.sent.delete(path);
    T.ref.child('sharedFiles/' + keyOf(path)).remove().catch(() => {});
  }
});
// ---- members and cursors
function renderMembers(snap) {
  T.members = snap.val() || {};
  const box = $('teamMembers'); box.textContent = '';
  const rows = Object.entries(T.members).sort((a, b) => String(a[1]?.name).localeCompare(String(b[1]?.name)));
  for (const [uid, m] of rows) {
    const li = el('li');
    const dot = el('span', 'mdot'); dot.style.background = colorOf(uid);
    li.append(dot, String(m?.name || 'Coder') + (uid === T.owner ? ' (host)' : '') + (uid === T.uid ? ' (you)' : ''));
    if (m?.cursor?.path) li.append(el('small', '', ' · ' + m.cursor.path.split('/').pop()));
    box.append(li);
  }
  setTeamBadge(); renderCursors();
}
const measure = document.createElement('canvas').getContext('2d');
function renderCursors() {
  let layer = $('teamCursors');
  if (!layer) { layer = el('div'); layer.id = 'teamCursors'; layer.setAttribute('aria-hidden', 'true'); S.area.append(layer); }
  layer.textContent = '';
  if (!T.ref) return;
  const ta = S.editor, f = S.activeFile();
  if (!f || S.isImage(f)) return;
  const path = `${S.lang()}/${f.name}`, cs = getComputedStyle(ta);
  measure.font = `${cs.fontSize} ${cs.fontFamily}`;
  const lh = parseFloat(cs.lineHeight) || S.lineH(), padL = parseFloat(cs.paddingLeft), padT = parseFloat(cs.paddingTop);
  const lines = ta.value.split('\n');
  for (const [uid, m] of Object.entries(T.members)) {
    if (uid === T.uid || !m?.cursor || m.cursor.path !== path) continue;
    const line = Math.max(0, +m.cursor.line || 0), col = Math.max(0, +m.cursor.column || 0);
    const x = padL + measure.measureText((lines[line] || '').slice(0, col)).width - ta.scrollLeft, y = padT + line * lh - ta.scrollTop;
    if (y < -lh || y > ta.clientHeight) continue;
    const c = el('div', 'tcaret'); c.style.left = Math.max(0, x - 1) + 'px'; c.style.top = y + 'px'; c.style.height = lh + 'px'; c.style.setProperty('--c', colorOf(uid));
    c.append(el('span', '', m.name || 'Coder'));
    layer.append(c);
  }
}
function publishCursor() {
  if (!T.ref || !T.uid) return;
  clearTimeout(T.cursorTimer);
  T.cursorTimer = setTimeout(() => {
    const f = S.activeFile(); if (!T.ref || !f) return;
    const before = S.editor.value.slice(0, S.editor.selectionStart).split('\n');
    T.ref.child('members/' + T.uid + '/cursor').set({ path: `${S.lang()}/${f.name}`, line: before.length - 1, column: before[before.length - 1].length, updatedAt: TS() }).catch(() => {});
  }, 80);
}
for (const ev of ['click', 'keyup', 'select']) S.editor.addEventListener(ev, publishCursor);
S.editor.addEventListener('scroll', renderCursors);
window.addEventListener('resize', renderCursors);
hooks.switch.push(() => { renderCursors(); publishCursor(); });
// ---- shared run: one person runs, everyone sees the game and output
async function beginRun() {
  if (!T.ref) return true;
  const runId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7), meta = T.ref.child('sharedRun/meta');
  const r = await meta.transaction((cur) => (cur && cur.status === 'running' && cur.ownerUid !== T.uid ? undefined : { runId, ownerUid: T.uid, ownerName: T.name || 'Coder', status: 'running', startedAt: TS() }));
  if (!r.committed) { toast('A teammate is running the project. Wait until they finish.'); term('A teammate is already running the shared project.', 'muted'); return false; }
  T.runId = runId;
  meta.onDisconnect().remove().catch(() => {});
  await T.ref.child('sharedRun/logs').remove().catch(() => {});
  await T.ref.child('sharedRun/frame').remove().catch(() => {});
  clearInterval(T.frameTimer);
  T.frameTimer = setInterval(() => {
    if (!T.ref || !T.runId || S.screen.hidden) return;
    try { T.ref.child('sharedRun/frame').set({ runId: T.runId, data: S.screen.toDataURL('image/jpeg', 0.6), at: TS() }).catch(() => {}); } catch (e) { /* ignore */ }
  }, 250);
  return true;
}
async function endRun() {
  clearInterval(T.frameTimer);
  if (!T.ref || !T.runId) return;
  const id = T.runId; T.runId = '';
  try {
    const meta = T.ref.child('sharedRun/meta');
    await meta.onDisconnect().cancel();
    await meta.transaction((cur) => (cur && cur.runId === id ? { ...cur, status: 'finished', finishedAt: TS() } : cur));
  } catch (e) { /* ignore */ }
}
S.setBeforeRun(beginRun);
hooks.runEnd.push(endRun);
hooks.print.push((text, level) => { if (T.ref && T.runId) T.ref.child('sharedRun/logs').push({ runId: T.runId, text: String(text).slice(0, 4000), level: level || '', at: TS() }).catch(() => {}); });
function viewer() {
  let box = $('teamView');
  if (!box) {
    box = el('div', 'teamview'); box.id = 'teamView';
    const bar = el('div', 'teamviewbar'); bar.id = 'teamViewBar';
    const img = el('img'); img.id = 'teamViewImg'; img.alt = 'Live picture of the game a teammate is running';
    const log = el('div', 'teamviewlog'); log.id = 'teamViewLog'; log.setAttribute('aria-live', 'polite');
    box.append(bar, img, log);
    $('viewGame').querySelector('.gamebox').prepend(box);
  }
  return box;
}
function onRunMeta(snap) {
  const m = snap.val();
  T.run = m;
  const mine = m && m.ownerUid === T.uid;
  const hint = $('gameHint');
  if (!m || mine) { if ($('teamView')) $('teamView').hidden = true; if (hint) hint.style.display = ''; return; }
  const box = viewer(); box.hidden = false; if (hint) hint.style.display = 'none';
  if (T.viewing !== m.runId) { T.viewing = m.runId; $('teamViewLog').textContent = ''; $('teamViewImg').removeAttribute('src'); }
  $('teamViewBar').textContent = `${m.ownerName || 'A teammate'} ${m.status === 'running' ? 'is running the project' : 'ran the project'}`;
  if (m.status === 'running') S.showView('Game');
}
function onRunFrame(snap) { const f = snap.val(); if (f && T.run && f.runId === T.run.runId && T.run.ownerUid !== T.uid) { viewer(); $('teamViewImg').src = String(f.data).startsWith('data:image/jpeg') ? f.data : ''; } }
function onRunLog(snap) {
  const l = snap.val();
  if (!l || !T.run || l.runId !== T.run.runId || T.run.ownerUid === T.uid) return;
  viewer();
  const d = el('div', l.level === 'error' ? 'err' : l.level === 'warn' ? 'warn' : '', String(l.text));
  const log = $('teamViewLog'); log.append(d); while (log.childElementCount > 200) log.firstChild.remove(); log.scrollTop = log.scrollHeight;
}
// ---- rooms
async function attach(code, data) {
  T.room = code; T.ref = T.db.ref('rooms/' + code); T.owner = data?.owner || '';
  const me = T.ref.child('members/' + T.uid);
  await me.set({ name: myName(), uid: T.uid, joinedAt: TS() });
  await me.onDisconnect().remove();
  T.ref.child('members').on('value', renderMembers, (e) => teamSay('Member list failed: ' + e.message, 'bad'));
  T.ref.child('sharedFiles').on('child_added', receiveFile);
  T.ref.child('sharedFiles').on('child_changed', receiveFile);
  T.ref.child('sharedFiles').on('child_removed', removedFile);
  T.ref.child('sharedRun/meta').on('value', onRunMeta);
  T.ref.child('sharedRun/frame').on('value', onRunFrame);
  T.ref.child('sharedRun/logs').on('child_added', onRunLog);
  $('teamCode').value = code;
  teamSay(`You're in room ${code}. Share the code with your team. Files in both Orange and Orange+ stay in sync.`, 'good');
  term(`Joined team room ${code}.`, 'ok');
  teamButtons(); publishCursor();
}
function detach() {
  if (T.ref) { for (const c of ['members', 'sharedFiles', 'sharedRun/meta', 'sharedRun/frame', 'sharedRun/logs']) T.ref.child(c).off(); }
  clearInterval(T.frameTimer);
  T.ref = null; T.room = ''; T.owner = ''; T.members = {}; T.sent.clear(); T.run = null; T.runId = '';
  if ($('teamView')) $('teamView').hidden = true;
  if ($('gameHint')) $('gameHint').style.display = '';
  $('teamMembers').textContent = '';
  renderCursors(); teamButtons();
}
function shareAll() { for (const lang of Object.keys(S.LANGS)) for (const f of S.filesOf(lang)) publishFile(lang, f); }
function openTeam() {
  const d = dialog('teamDlg', 'Team coding');
  const body = $('teamDlgBody');
  if (!$('teamCfg')) {
    body.innerHTML = `
<p class="hint2">Code together in real time. One person creates a room and shares its 8-letter code; everyone who joins sees the same files, each other's cursors, and the game when someone presses Run (one person runs at a time). Team coding uses your own free Firebase project (Realtime Database).</p>
<details class="setup"><summary>Firebase settings</summary>
<label class="field col"><span>Firebase web app settings (the firebaseConfig object)</span><textarea id="teamCfg" rows="5" spellcheck="false" placeholder='{"apiKey":"…","authDomain":"…","databaseURL":"…","projectId":"…","appId":"…"}'></textarea></label>
<div class="row2"><button type="button" class="btn2" id="teamSave">Save and connect</button><span class="hint2" id="teamConn">Not connected</span></div>
</details>
<label class="field col"><span>Your name</span><input id="teamName" maxlength="24" placeholder="Coder name" autocomplete="nickname"></label>
<div class="row2"><button type="button" class="run" id="teamCreate">Create a room</button></div>
<label class="field col"><span>Or join with a room code</span><input id="teamCode" maxlength="8" placeholder="8 letters" autocomplete="off" style="text-transform:uppercase;font-family:var(--mono)"></label>
<div class="row2"><button type="button" class="btn2" id="teamJoin">Join room</button><button type="button" class="btn2" id="teamCopy" disabled>Copy room code</button><button type="button" class="btn2 danger" id="teamLeave" disabled>Leave room</button></div>
<p class="teamstatus" id="teamStatus" role="status">You're not in a room yet.</p>
<ul class="members" id="teamMembers" aria-label="People in the room"></ul>
<p class="hint2">If two people type in the same file at the same moment, the last change wins, so it's best to work in different files or take turns.</p>`;
    $('teamCfg').value = (() => { try { const c = localStorage.getItem(TEAM_CFG); return c ? JSON.stringify(JSON.parse(c), null, 1) : ''; } catch (e) { return ''; } })();
    $('teamName').value = localStorage.getItem(TEAM_NAME) || '';
    if (!$('teamCfg').value) body.querySelector('details.setup').open = true;
    $('teamCode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 8); });
    const guard = (fn) => async () => { try { await fn(); } catch (e) { teamSay(e.code === 'PERMISSION_DENIED' ? 'Firebase said no. Check the Realtime Database rules in your Firebase project.' : (e.message || String(e)), 'bad'); } };
    $('teamSave').onclick = guard(async () => { await connect(); teamSay('Connected. Now type your name and create or join a room.', 'good'); });
    $('teamCreate').onclick = guard(async () => {
      myName(); await connect(); if (T.ref) detach();
      const code = makeCode();
      await T.db.ref(`roomMembers/${code}/${T.uid}`).set(true);
      const r = await T.db.ref('rooms/' + code).transaction((cur) => (cur === null ? { createdAt: TS(), owner: T.uid, members: {} } : undefined));
      if (!r.committed) throw new Error('Could not make a room. Try again.');
      await attach(code, r.snapshot.val());
      shareAll();
    });
    $('teamJoin').onclick = guard(async () => {
      myName(); await connect();
      const code = $('teamCode').value.trim().toUpperCase();
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) throw new Error('A room code is 8 letters and numbers.');
      if (T.ref) detach();
      const mem = T.db.ref(`roomMembers/${code}/${T.uid}`);
      await mem.set(true);
      const snap = await T.db.ref('rooms/' + code).once('value');
      if (!snap.exists()) { await mem.remove(); throw new Error('No room with that code. Check it and try again.'); }
      await attach(code, snap.val());
    });
    $('teamLeave').onclick = guard(async () => {
      if (T.runId) { S.stopProgram(); await endRun(); }
      if (T.ref) { await T.ref.child('members/' + T.uid).remove().catch(() => {}); await T.db.ref(`roomMembers/${T.room}/${T.uid}`).remove().catch(() => {}); }
      detach(); teamSay('You left the room.'); term('Left the team room.', 'muted');
    });
    $('teamCopy').onclick = async () => { try { await navigator.clipboard.writeText(T.room); teamSay('Copied room code ' + T.room, 'good'); } catch (e) { $('teamCode').select(); teamSay('Copy this room code: ' + T.room); } };
    teamButtons();
  }
  if (!d.open) d.showModal();
}

// ------------------------------------------------------------------ the Tools menu and Team button
const top = document.querySelector('.top'), runBtn = $('run');
const teamBtn = el('button', 'btn2 teambtn'); teamBtn.type = 'button'; teamBtn.id = 'teamBtn';
teamBtn.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.4 3.4 0 0 1 0 6.8M18.5 14.8c1.8.8 2.8 2.6 3 5.2"/></svg><span>Team</span>';
teamBtn.addEventListener('click', openTeam);
const tools = el('div', 'menu');
const toolsBtn = el('button', 'btn2', 'Tools'); toolsBtn.type = 'button'; toolsBtn.id = 'toolsBtn';
toolsBtn.setAttribute('aria-haspopup', 'menu'); toolsBtn.setAttribute('aria-expanded', 'false');
const menu = el('div', 'menupanel'); menu.setAttribute('role', 'menu'); menu.hidden = true;
const item = (text, fn) => { const b = el('button', '', text); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.addEventListener('click', () => { closeMenu(); fn(); }); menu.append(b); };
item('Sprite editor', openSprites);
item('Visual game builder', openBuilder);
item('Version history', openHistory);
menu.append(el('hr'));
item('Import a folder…', () => folderInput.click());
item('Import a ZIP file…', () => zipInput.click());
item('Export project as ZIP', exportProject);
const closeMenu = () => { menu.hidden = true; toolsBtn.setAttribute('aria-expanded', 'false'); };
toolsBtn.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; toolsBtn.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('button').focus(); });
document.addEventListener('click', (e) => { if (!tools.contains(e.target)) closeMenu(); });
menu.addEventListener('keydown', (e) => {
  const items = [...menu.querySelectorAll('button')], i = items.indexOf(document.activeElement);
  if (e.key === 'Escape') { closeMenu(); toolsBtn.focus(); }
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
});
tools.append(toolsBtn, menu);
top.insertBefore(tools, runBtn);
top.insertBefore(teamBtn, runBtn);
window.orangeTools = { openTeam, openSprites, openBuilder, openHistory, makeZip, readZip, addFiles, team: T }; // for testing
})();
