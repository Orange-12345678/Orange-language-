// Runs a script in the Game panel: Orange (with the built-in interpreter) or Orange+ (Python, with
// Pyodide). Programs can draw in 2D (canvas, Draw, pygame), make web pages, play sounds, read keys
// and the mouse, and move the objects of the 3D scene: find("Ship"), Model("rock.obj").
import { start, OrangeSyntaxError, OrangeRuntimeError } from '../../src/index.js';
import { explain } from '../../src/help.js';
import { orangeToPython } from '../../src/pyorange.js';
import { makeHandle, orangeItem } from './scene.js';
import PYGAME_SHIM from '../../app/python/pygame_shim.py';
import ORANGE_PRELUDE from '../../app/python/orange_prelude.py';

const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/';
const KEY_NAMES = { arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down', ' ': 'space', enter: 'enter', escape: 'escape', shift: 'shift', tab: 'tab', backspace: 'backspace' };
const typing = (t) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t && t.isContentEditable);

export class Runner {
  // ui: { screen, pageBox, hint, state, print(text, level), problem(card), ask(prompt) -> Promise<string>, setRunning(on), show3d(scene) , stop3d() }
  constructor(ui) {
    this.ui = ui;
    this.g = ui.screen.getContext('2d');
    this.running = false; this.token = 0; this.raf = 0; this.timer = 0; this.prog = null;
    this.keysDown = new Set(); this.keysPressed = new Set(); this.rawKeys = {};
    this.mouse = { x: 0, y: 0, down: false, clicked: false, buttons: {} }; this.clickPending = false;
    this.pyEvents = []; this.py = null; this.pyLoading = null; this.pyRunning = false; this.stopWaiters = new Set();
    this.pressedPy = new Set(); this.clickPy = false; this.clickNowPy = false;
    this.images = new Map(); this.textCache = new Map(); this.nodes = new Map(); this.nodeOwner = new WeakMap(); this.progs = [];
    window.addEventListener('keydown', (e) => {
      if (!this.running || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); this.stop(); return; }
      const raw = e.key.toLowerCase(), k = KEY_NAMES[raw] || raw;
      if (['left', 'right', 'up', 'down', 'space'].includes(k)) e.preventDefault();
      if (!this.keysDown.has(k)) { this.keysPressed.add(k); this.pressedPy.add(k); }
      this.keysDown.add(k); this.rawKeys[raw] = true; this.pyEvents.push(['keydown', raw, null, null]);
    });
    window.addEventListener('keyup', (e) => { const raw = e.key.toLowerCase(); this.keysDown.delete(KEY_NAMES[raw] || raw); this.rawKeys[raw] = false; if (this.running) this.pyEvents.push(['keyup', raw, null, null]); });
    window.addEventListener('blur', () => { this.keysDown.clear(); this.rawKeys = {}; });
    const scr = ui.screen, box = ui.gameBox;
    const point = (e) => { const t = scr.hidden ? box : scr, r = t.getBoundingClientRect(); this.mouse.x = Math.round((e.clientX - r.left) * (scr.hidden ? 1 : scr.width / r.width)); this.mouse.y = Math.round((e.clientY - r.top) * (scr.hidden ? 1 : scr.height / r.height)); };
    box.addEventListener('pointermove', (e) => { point(e); if (this.running) this.pyEvents.push(['mousemove', null, [this.mouse.x, this.mouse.y], 0]); });
    box.addEventListener('pointerdown', (e) => { point(e); box.focus && scr.focus(); this.mouse.down = true; this.mouse.buttons[e.button + 1] = true; this.clickPending = true; this.clickPy = true; if (this.running) this.pyEvents.push(['mousedown', null, [this.mouse.x, this.mouse.y], e.button + 1]); });
    window.addEventListener('pointerup', (e) => { this.mouse.down = false; this.mouse.buttons[e.button + 1] = false; if (this.running) this.pyEvents.push(['mouseup', null, [this.mouse.x, this.mouse.y], e.button + 1]); });
    ui.pageBox.addEventListener('click', (ev) => {
      const n = ev.target.closest('[data-oid]');
      if (!n) return;
      if (n.tagName === 'A' && n.getAttribute('href') === '#') ev.preventDefault();
      const owner = this.nodeOwner.get(n);
      if (owner && owner.prog.hasHandlers()) { try { owner.prog.fire(Number(n.dataset.oid)); } catch (err) { this.orangeError(err, owner.sc); } }
    });
    ui.pageBox.addEventListener('input', (ev) => {
      const n = ev.target.closest && ev.target.closest('input[data-oid]');
      const owner = n && this.nodeOwner.get(n);
      if (owner) { try { owner.prog.setProp(Number(n.dataset.oid), 'text', n.value); } catch (err) { this.orangeError(err, owner.sc); } }
    });
    ui.pageBox.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' || ev.isComposing) return;
      const n = ev.target.closest && ev.target.closest('input[data-oid]');
      const owner = n && this.nodeOwner.get(n);
      if (owner) { try { owner.prog.setProp(Number(n.dataset.oid), 'text', n.value); if (owner.prog.hasHandlers()) owner.prog.fire(Number(n.dataset.oid), 'enter'); } catch (err) { this.orangeError(err, owner.sc); } }
    });
    ui.pageBox.addEventListener('load', (ev) => {
      const f = ev.target, box = f && f.parentNode;
      if (!f || f.tagName !== 'IFRAME' || !box || !box.dataset || !box.dataset.oid) return;
      const owner = this.nodeOwner.get(box);
      if (!owner || !f.src || f.src === 'about:blank') return;
      let title = ''; try { title = new URL(f.src).hostname; } catch (_) { /* no title */ }
      try { const id = Number(box.dataset.oid); owner.prog.setProp(id, 'title', title); owner.prog.setProp(id, 'loading', false); if (owner.prog.hasHandlers()) owner.prog.fire(id, 'loaded'); } catch (err) { this.orangeError(err, owner.sc); }
    }, true);
    this.pyBridge();
  }

  // ---------------- 2D, pages and sound (shared by Orange and Orange+)
  setCanvas(w, h) {
    const s = this.ui.screen; s.width = w; s.height = h; s.hidden = false; this.ui.hint.hidden = true;
    this.g.clearRect(0, 0, w, h);
    if (!this.scene3d) { this.g.fillStyle = '#000'; this.g.fillRect(0, 0, w, h); }
  }
  reset() {
    const s = this.ui.screen; s.hidden = true; this.g.clearRect(0, 0, s.width, s.height);
    this.ui.pageBox.hidden = true; this.ui.pageBox.textContent = ''; this.ui.pageBox.removeAttribute('style'); this.nodes.clear();
    this.ui.hint.hidden = false;
    this.keysDown.clear(); this.keysPressed.clear(); this.pyEvents = []; this.mouse.down = false; this.clickPending = false;
  }
  tone(freq, at, dur, type = 'square', endFreq = freq, vol = 0.07) {
    const a = this.audio, o = a.createOscillator(), gn = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, a.currentTime + at);
    if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(endFreq, a.currentTime + at + dur);
    gn.gain.setValueAtTime(vol, a.currentTime + at); gn.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur);
    o.connect(gn).connect(a.destination); o.start(a.currentTime + at); o.stop(a.currentTime + at + dur + 0.02);
  }
  sound(name, x, y) {
    try {
      this.audio = this.audio || new (window.AudioContext || window.webkitAudioContext)();
      if (this.audio.state === 'suspended') this.audio.resume();
      const n = String(name);
      if (this.ui.soundFile && /\.(mp3|wav|ogg|m4a)$/i.test(n)) { this.ui.soundFile(n).then((url) => { if (url) { const el = new Audio(url); el.play().catch(() => {}); } }); return; }
      if (n === 'beep') { this.tone(Math.min(20000, Math.max(20, Number(x) || 440)), 0, Math.min(5, Math.max(0.02, Number(y) || 0.2))); return; }
      if (n === 'coin') { this.tone(988, 0, 0.08); this.tone(1319, 0.08, 0.22); }
      else if (n === 'jump') this.tone(300, 0, 0.18, 'square', 700);
      else if (n === 'hit') this.tone(220, 0, 0.18, 'sawtooth', 70, 0.1);
      else if (n === 'win') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, i * 0.11, 0.18));
      else if (n === 'lose') [440, 370, 311, 262].forEach((f, i) => this.tone(f, i * 0.16, 0.22, 'triangle', f, 0.1));
    } catch (e) { /* sound is optional */ }
  }
  draw(c) {
    const g = this.g, s = this.ui.screen;
    switch (c.op) {
      case 'clear': g.fillStyle = c.color; g.fillRect(0, 0, s.width, s.height); break;
      case 'rect': g.fillStyle = c.color; g.fillRect(c.x, c.y, c.w, c.h); break;
      case 'circle': g.fillStyle = c.color; g.beginPath(); g.arc(c.x, c.y, c.r, 0, Math.PI * 2); g.fill(); break;
      case 'line': g.strokeStyle = c.color; g.lineWidth = 2; g.beginPath(); g.moveTo(c.x1, c.y1); g.lineTo(c.x2, c.y2); g.stroke(); break;
      case 'text': g.fillStyle = c.color; g.font = '16px "DM Mono", ui-monospace, monospace'; g.fillText(c.text, c.x, c.y); break;
      case 'item': {
        const cols = c.colors.length ? c.colors : ['gray'], band = c.h / cols.length;
        cols.forEach((col, i) => { g.fillStyle = col; g.fillRect(c.x, c.y + i * band, c.w, Math.ceil(band)); });
        break;
      }
    }
  }
  pageNode(e) {
    let n;
    if (e.tag === 'heading') n = document.createElement('h' + Math.min(3, Math.max(1, e.level || 1)));
    else if (e.tag === 'text') n = document.createElement('p');
    else if (e.tag === 'button') { n = document.createElement('button'); n.type = 'button'; }
    else if (e.tag === 'link') { n = document.createElement('a'); n.rel = 'noopener noreferrer'; n.target = '_blank'; n.href = e.href; }
    else if (e.tag === 'image') { n = document.createElement('img'); n.src = e.src; n.alt = e.alt || ''; n.style.maxWidth = '100%'; }
    else if (e.tag === 'input') { n = document.createElement('input'); n.type = 'text'; n.placeholder = e.placeholder || ''; n.autocomplete = 'off'; n.spellcheck = false; }
    else if (e.tag === 'web') return this.webNode(e);
    else if (e.tag === 'row' || e.tag === 'column' || e.tag === 'box') { n = document.createElement('div'); n.className = 'pk-' + e.tag; }
    else n = document.createElement('div');
    if (e.tag !== 'image' && e.tag !== 'input' && e.tag !== 'row' && e.tag !== 'column' && e.tag !== 'box') n.textContent = e.text ?? '';
    n.dataset.oid = e.id;
    return n;
  }
  // A web view: a sandboxed frame. It can run its own page scripts, but it can not touch Orange Studio,
  // your files or your sign-ins (no same-origin, no top navigation, no downloads, no camera/mic/location).
  webNode(e) {
    const box = document.createElement('div'); box.className = 'pk-web'; box.dataset.oid = e.id;
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.setAttribute('allow', '');
    f.setAttribute('loading', 'eager');
    f.title = 'web view';
    if (/^https?:\/\//i.test(e.href || '')) f.src = e.href;
    box.append(f);
    return box;
  }
  host(sc) {
    const pb = this.ui.pageBox, ownerOf = () => (this.progs || []).find((p) => p.sc === sc);
    return {
      canvas: (w, h) => this.setCanvas(w, h),
      draw: (c) => this.draw(c),
      keys: { down: (k) => this.keysDown.has(k), pressed: (k) => this.keysPressed.has(k) },
      mouse: () => ({ x: this.mouse.x, y: this.mouse.y, down: this.mouse.down, clicked: this.mouse.clicked }),
      sound: (c) => (c.op === 'beep' ? this.sound('beep', c.freq, c.seconds) : this.sound(c.name)),
      store: {
        get: (k) => { try { const v = localStorage.getItem(`orange:save:${this.ui.projectKey ? this.ui.projectKey() : 'project'}:${k}`); return v === null ? undefined : v; } catch (_) { return undefined; } },
        set: (k, v) => { try { localStorage.setItem(`orange:save:${this.ui.projectKey ? this.ui.projectKey() : 'project'}:${k}`, v); } catch (_) { /* storage full or blocked */ } },
      },
      page: {
        title: (t) => { pb.hidden = false; this.ui.hint.hidden = true; let h = pb.querySelector('.ptitle'); if (!h) { h = document.createElement('h1'); h.className = 'ptitle'; pb.prepend(h); } h.textContent = t; },
        add: (e) => { pb.hidden = false; this.ui.hint.hidden = true; const n = this.pageNode(e); this.nodes.set(sc.name + ':' + e.id, n); this.nodeOwner.set(n, { get prog() { return ownerOf().prog; }, sc }); pb.append(n); },
        group: (id, tag, kids) => { const g = this.nodes.get(sc.name + ':' + id); if (!g) return; for (const k of kids) { const kn = this.nodes.get(sc.name + ':' + k); if (kn) g.append(kn); } },
        update: (id, prop, value) => { const n = this.nodes.get(sc.name + ':' + id); if (!n) return; if (n.classList.contains('pk-web')) { if (prop === 'href' && /^https?:\/\//i.test(value)) { const f = n.firstChild; const same = f.src === value; f.src = value; if (same) { try { f.src = 'about:blank'; setTimeout(() => { f.src = value; }, 0); } catch (_) { /* ignore */ } } } return; } if (n.tagName === 'INPUT') { if (prop === 'text') n.value = value; else if (prop === 'placeholder') n.placeholder = value; return; } if (prop === 'text') n.textContent = value; else if (prop === 'href') n.href = value; else if (prop === 'src') n.src = value; else if (prop === 'alt') n.alt = value; },
        style: (id, prop, value) => { const n = id === 'page' ? pb : this.nodes.get(sc.name + ':' + id); if (n) n.style.setProperty(prop, value); },
      },
    };
  }

  // ---------------- 3D objects for programs
  bindScene(scene) {
    this.scene3d = scene;
    this.handles = new Map();
  }
  handleFor(o, fail) { let h = this.handles.get(o.id); if (!h) { h = makeHandle(this.scene3d, o, fail); this.handles.set(o.id, h); } return h; }
  sceneFind(name, fail) {
    const s = this.scene3d, o = s && s.byName(name);
    if (!o) fail(`there is no object called "${name}" in your 3D scene${s ? ` (it has: ${s.objects().map((x) => x.name).join(', ')})` : ''}`);
    return o;
  }
  sceneModel(file, fail) {
    const s = this.scene3d, name = String(file).replace(/^models\//, '');
    if (!s || !s.models.has(name)) fail(`there is no model file called "${name}" (import it first; models you have: ${s ? [...s.models.keys()].join(', ') || 'none' : 'none'})`);
    return s.add('model', { src: name, position: [0, 0, 0] });
  }
  orangeGlobals() {
    const fail = (m) => { throw new OrangeRuntimeError(m); };
    const wrap = (o, c) => orangeItem(this.scene3d, o, c.fail);
    return {
      find: { kind: 'native', name: 'find', arity: 1, fn: ([n], c) => wrap(this.sceneFind(n, c.fail), c) },
      Model: { kind: 'native', name: 'Model', arity: 1, fn: ([n], c) => wrap(this.sceneModel(n, c.fail), c) },
      __fail: fail,
    };
  }

  // ---------------- running
  // scripts: [{ name, code, lang, kind: 'script' | 'data' | 'service' | 'object', object }]
  // The first one is the script you have open. DataScripts run first and share their values with
  // the others; ServiceScripts and ObjectScripts run alongside it the whole time.
  async run({ scripts, files, scene }) {
    this.stop(true);
    this.reset();
    this.bindScene(scene);
    if (scene) this.ui.show3d(scene);
    this.started = performance.now();
    const main = scripts[0];
    const same = scripts.filter((x) => x.lang === main.lang);
    const others = same.filter((x) => x !== main).map((x) => x.name);
    this.ui.print(`> Playing ${main.name}${others.length ? ` with ${others.join(', ')}` : ''}…`, 'muted');
    const skipped = scripts.filter((x) => x.lang !== main.lang);
    if (skipped.length) this.ui.print(`(${skipped.map((x) => x.name).join(', ')} ${skipped.length === 1 ? 'is' : 'are'} in the other language, so ${skipped.length === 1 ? 'it' : 'they'} didn't run)`, 'muted');
    if (main.lang === 'plus') return this.runPlus(same, files);
    return this.runOrange(same);
  }
  setRunning(on) { this.running = on; this.ui.setRunning(on); }
  finished(msg) {
    this.setRunning(false);
    this.ui.stop3d();
    const ms = Math.max(1, Math.round(performance.now() - this.started));
    this.ui.print(msg || `Finished in ${ms} ms.`, msg ? 'muted' : 'ok');
  }
  stop(quiet) {
    const was = this.running;
    this.token++; clearTimeout(this.timer); cancelAnimationFrame(this.raf);
    this.prog = null; this.progs = [];
    if (this.pyRunning) { window.__orangeStop = true; for (const c of [...this.stopWaiters]) { this.stopWaiters.delete(c); c(); } this.pyEvents.push(['quit', null, null, null]); }
    if (this.audio) { try { this.audio.close(); } catch (e) { /* ignore */ } this.audio = null; }
    if (!this.pyRunning) { this.setRunning(false); this.ui.stop3d(); }
    if (was && !quiet && !this.pyRunning) this.ui.print('Stopped.', 'muted');
  }
  orangeError(err, sc) {
    const where = sc && sc.name ? sc.name : '';
    if (!(err instanceof OrangeSyntaxError || err instanceof OrangeRuntimeError)) { this.ui.problem({ title: 'Something went wrong' + (where ? ' in ' + where : ''), message: String(err && err.message || err), file: where }); return; }
    const x = explain(err, (sc && sc.code) || '');
    this.ui.problem({ title: x.title + (where ? ` (${where})` : ''), message: x.message, line: x.line, tip: (x.fixes || [])[0], file: where });
  }
  runOrange(scripts) {
    const my = ++this.token;
    const base = this.orangeGlobals(); delete base.__fail;
    const order = [...scripts.filter((x) => x.kind === 'data'), ...scripts.filter((x) => x.kind !== 'data')];
    let shared = {};
    const progs = [];
    for (const sc of order) {
      const globals = { ...base, ...shared };
      if (sc.kind === 'object') {
        const o = this.scene3d && this.scene3d.byName(sc.object);
        if (!o) { this.ui.print(`${sc.name} belongs to "${sc.object}", which isn't in the scene, so it didn't run.`, 'warn'); continue; }
        globals.me = orangeItem(this.scene3d, o, (m) => { throw new OrangeRuntimeError(m); });
      }
      let prog;
      try { prog = start(sc.code, { out: (t, level) => this.ui.print(t, level === 'warn' ? 'warn' : ''), host: this.host(sc), globals, maxDepth: 400, maxSteps: 5000000, random: Math.random }); }
      catch (e) { this.orangeError(e, sc); this.finished('Stopped because of a problem.'); return; }
      if (sc.kind === 'data') {
        try {
          for (;;) { const r = prog.next(); if (r.done) break; throw new OrangeRuntimeError('a DataScript only keeps values for other scripts, so it can\'t use Wait or forever (put those in a Script or ServiceScript)'); }
        } catch (e) { this.orangeError(e, sc); this.finished('Stopped because of a problem.'); return; }
        shared = { ...shared, ...prog.vars() };
        continue;
      }
      progs.push({ sc, prog, wake: 0, done: false });
    }
    this.progs = progs;
    this.prog = progs[0] ? progs[0].prog : null;
    this.setRunning(true);
    const step = () => {
      if (my !== this.token) return;
      const now = performance.now();
      this.mouse.clicked = this.clickPending; this.clickPending = false;
      for (const p of progs) {
        if (p.done || p.wake > now) continue;
        let r;
        try { r = p.prog.next(); }
        catch (e) { this.progs = []; this.prog = null; this.setRunning(false); this.ui.stop3d(); this.orangeError(e, p.sc); this.ui.print('Stopped because of a problem.', 'err'); return; }
        if (r.done) p.done = true;
        else if (r.value.type === 'wait') p.wake = now + r.value.seconds * 1000;
      }
      this.keysPressed.clear(); this.mouse.clicked = false;
      const left = progs.filter((p) => !p.done);
      if (!left.length) {
        if (progs.some((p) => p.prog.hasHandlers())) { if (!this.waitingMsg) { this.waitingMsg = true; this.ui.print('Waiting for clicks on your page. Press Stop to end.', 'muted'); } this.raf = requestAnimationFrame(step); return; }
        if (this.scene3d && this.scene3d.objects().length > 1) { this.ui.print('Your scripts finished. The 3D scene keeps playing until you press Stop.', 'muted'); return; }
        this.prog = null; this.finished(); return;
      }
      const soonest = Math.min(...left.map((p) => p.wake));
      if (soonest > now + 20) this.timer = setTimeout(() => { this.raf = requestAnimationFrame(step); }, soonest - now);
      else this.raf = requestAnimationFrame(step);
    };
    this.waitingMsg = false;
    step();
  }

  // ---------------- Orange+ (Python)
  pyBridge() {
    const self = this;
    const findAsset = (path) => { const k = String(path).replace(/\\/g, '/').replace(/^\.\//, ''); return this.images.get(k) || this.textCache.get(path) || this.images.get(k.split('/').pop()) || null; };
    Object.assign(window, {
      orangeDraw(op, x, y, w, h, color, width = 0, extra = '') {
        const s = self.ui.screen, g = self.g;
        if (s.hidden) throw new Error('Make the game screen first with canvas(width, height) or pygame.display.set_mode((width, height)).');
        g.lineWidth = width || 1;
        if (op === 'clear') { g.fillStyle = color; g.fillRect(0, 0, s.width, s.height); }
        else if (op === 'rect') { g.fillStyle = g.strokeStyle = color; if (width) g.strokeRect(x, y, w, h); else g.fillRect(x, y, w, h); }
        else if (op === 'circle') { g.beginPath(); g.arc(x, y, w, 0, Math.PI * 2); g.fillStyle = g.strokeStyle = color; if (width) g.stroke(); else g.fill(); }
        else if (op === 'line') { g.beginPath(); g.moveTo(x, y); g.lineTo(w, h); g.strokeStyle = color; g.lineWidth = width || 1; g.stroke(); }
        else if (op === 'text') { g.fillStyle = color; g.font = '16px "DM Mono", ui-monospace, monospace'; g.fillText(String(extra), x, y); }
        else if (op === 'polygon') { try { const pts = JSON.parse(extra); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = g.strokeStyle = color; if (width) g.stroke(); else g.fill(); } catch (e) { /* bad points */ } }
      },
      orangeImageInfo(path) { const it = findAsset(path); if (!it) throw new Error('Picture not found: ' + path + '. Import it with Import files…'); return [it.width, it.height]; },
      orangeBlit(path, x, y, w, h) { const it = findAsset(path); if (!it) throw new Error('Picture not found: ' + path); self.g.drawImage(it.image, x, y, w, h); },
      orangeMakeText(text, size, color) {
        const c = document.createElement('canvas'), cg = c.getContext('2d'); cg.font = `${size}px Arial`;
        const width = Math.ceil(cg.measureText(text).width) + 2, height = Math.ceil(size * 1.35);
        c.width = width; c.height = height; cg.font = `${size}px Arial`; cg.fillStyle = color; cg.textBaseline = 'top'; cg.fillText(text, 0, 0);
        const id = '__orange_text_' + Math.random().toString(36).slice(2); self.textCache.set(id, { image: c, width, height });
        if (self.textCache.size > 500) self.textCache.delete(self.textCache.keys().next().value);
        return [id, width, height];
      },
      orangeEvents(a) {
        if (a) {
          if (a === 'mouse_pos') return [self.mouse.x, self.mouse.y];
          if (a.startsWith('mouse_')) return !!self.mouse.buttons[Number(a.slice(6))];
          const k = a.slice(4), map = { left: 'arrowleft', right: 'arrowright', up: 'arrowup', down: 'arrowdown', space: ' ', enter: 'enter', escape: 'escape' };
          return !!self.rawKeys[map[k] || k];
        }
        const q = self.pyEvents; self.pyEvents = [];
        return q.map(([t, k, p, b]) => [t === 'quit' ? 256 : t === 'keydown' ? 768 : t === 'keyup' ? 769 : t === 'mousedown' ? 1025 : t === 'mouseup' ? 1026 : 1024, k, p, b]);
      },
      orangeSetCanvas(w, h) { self.setCanvas(Math.round(w), Math.round(h)); },
      orangeStopFlag: () => !!window.__orangeStop,
      orangeKeyPressed: (name) => self.pressedPy.has(String(name)),
      orangeClicked: () => self.clickNowPy,
      orangeEndFrame() { self.pressedPy.clear(); self.clickNowPy = self.clickPy; self.clickPy = false; },
      orangeSound: (n, a, b) => self.sound(n, a, b),
      orangeWarn: (t) => self.ui.print(t, 'warn'),
      orangeFind(name) { const fail = (m) => { throw new Error(m); }; return self.handleFor(self.sceneFind(name, fail), fail); },
      orangeModel(file) { const fail = (m) => { throw new Error(m); }; return self.handleFor(self.sceneModel(file, fail), fail); },
    });
  }
  loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('could not load ' + src)); }; document.head.append(s); }); }
  async ensurePython() {
    if (this.py) return this.py;
    if (this.pyLoading) return this.pyLoading;
    this.pyLoading = (async () => {
      this.ui.print('Loading Python for Orange+ (only the first time)…', 'muted');
      let indexURL = './pyodide/';
      try { await this.loadScript(indexURL + 'pyodide.js'); } catch (e) { indexURL = PYODIDE_CDN; await this.loadScript(indexURL + 'pyodide.js'); }
      const p = await window.loadPyodide({ indexURL, stdout: (t) => this.ui.print(t), stderr: (t) => this.ui.print(t, 'err') });
      p.globals.set('orangeInput', (q) => this.ui.ask(q, this.stopWaiters));
      p.globals.set('orangeWait', (seconds) => new Promise((resolve, reject) => {
        const cancel = () => { clearTimeout(t); reject(new Error('OrangeStopped')); };
        const t = setTimeout(() => { this.stopWaiters.delete(cancel); resolve(); }, Math.max(0, Number(seconds) || 0) * 1000);
        this.stopWaiters.add(cancel);
      }));
      await p.runPythonAsync(PYGAME_SHIM);
      await p.runPythonAsync(ORANGE_PRELUDE);
      await p.runPythonAsync('import builtins\nfrom js import orangeFind as _of, orangeModel as _om\ndef find(name):\n    return _of(name)\ndef Model(file):\n    return _om(file)\nbuiltins.find = find\nbuiltins.Model = Model');
      this.ui.print('Python is ready.', 'ok');
      this.py = p;
      return p;
    })();
    try { return await this.pyLoading; } catch (e) { this.pyLoading = null; throw e; }
  }
  // files: [{ path, text } | { path, bytes }] the project's other scripts and pictures
  async runPlus(scripts, files) {
    const main = scripts[0], name = main.name;
    const tr = new Map(), maps = new Map();
    for (const sc of scripts) {
      const t = orangeToPython(sc.code);
      if (t.errors.length) { const x = t.errors[0]; this.ui.problem({ title: x.msg.replace(/`/g, '') + ` (${sc.name})`, message: '', line: x.line, file: sc.name }); this.finished('Stopped because of a problem.'); return; }
      tr.set(sc, t.code); maps.set(sc, t.lineMap);
    }
    const t = { code: tr.get(main) };
    this.setRunning(true); this.pyRunning = true;
    window.__orangeStop = false; this.stopWaiters.clear(); this.pressedPy.clear(); this.clickPy = false; this.pyEvents = [];
    try {
      const p = await this.ensurePython();
      if (window.__orangeStop) throw new Error('OrangeStopped');
      const dir = '/home/pyodide/project';
      try { p.FS.mkdirTree(dir); } catch (e) { /* exists */ }
      const wipe = (d) => { for (const n of p.FS.readdir(d)) { if (n === '.' || n === '..') continue; const full = d + '/' + n; if (p.FS.isDir(p.FS.stat(full).mode)) { wipe(full); p.FS.rmdir(full); } else p.FS.unlink(full); } };
      wipe(dir);
      this.images.clear();
      for (const f of files) {
        const base = f.path.split('/').pop();
        if (f.bytes) {
          const parts = f.path.split('/'); if (parts.length > 1) p.FS.mkdirTree(dir + '/' + parts.slice(0, -1).join('/'));
          p.FS.writeFile(dir + '/' + f.path, f.bytes); p.FS.writeFile(dir + '/' + base, f.bytes);
          if (/\.(png|jpe?g|gif|webp|svg)$/i.test(base)) {
            const url = URL.createObjectURL(new Blob([f.bytes], { type: /\.svg$/i.test(base) ? 'image/svg+xml' : 'image/' + base.split('.').pop().replace('jpg', 'jpeg') }));
            const img = new Image(); img.src = url;
            try { await img.decode(); const it = { image: img, width: img.naturalWidth, height: img.naturalHeight }; this.images.set(f.path, it); this.images.set(base, it); } catch (e) { /* not a picture */ }
          }
        } else if (/\.orangeplus$/.test(base) && base !== name) p.FS.writeFile(dir + '/' + base.replace(/\.orangeplus$/, '.py'), orangeToPython(f.text).code);
      }
      // DataScripts first (their values are shared), then ServiceScripts and ObjectScripts as tasks that run alongside
      p.globals.set('__orange_side', p.toPy(scripts.filter((x) => x !== main).map((x) => ({ name: x.name, kind: x.kind, object: x.object || '', code: tr.get(x) }))));
      await p.runPythonAsync(`import os, sys\nif ${JSON.stringify(dir)} not in sys.path: sys.path.insert(0, ${JSON.stringify(dir)})\nos.chdir(${JSON.stringify(dir)})\nfor _m in [k for k, v in list(sys.modules.items()) if getattr(v, '__file__', '') and str(v.__file__).startswith(${JSON.stringify(dir)})]:\n    del sys.modules[_m]\n_orange_begin()\nimport ast as _ast, asyncio as _asyncio\n_orange_tasks = []\nfor _s in __orange_side:\n    _code = compile(_s['code'], _s['name'], 'exec', flags=_ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)\n    if _s['kind'] == 'data':\n        _r = eval(_code, globals())\n        if _r is not None: await _r\n        continue\n    _ns = dict(globals())\n    if _s['kind'] == 'object': _ns['me'] = find(_s['object'])\n    _r = eval(_code, _ns)\n    if _r is not None: _orange_tasks.append(_asyncio.ensure_future(_r))`);
      await p.runPythonAsync(t.code);
      if (scripts.length > 1) await p.runPythonAsync('for _t in _orange_tasks:\n    try:\n        await _t\n    except Exception as _e:\n        raise _e');
      this.pyRunning = false;
      if (this.scene3d && this.scene3d.objects().length > 1 && this.running) { this.ui.print('Your program finished. The 3D scene keeps playing until you press Stop.', 'muted'); return; }
      this.finished(); this.ui.stop3d();
    } catch (e) {
      this.pyRunning = false;
      const msg = String(e && e.message || e);
      if (/OrangeStopped/.test(msg)) { this.setRunning(false); this.ui.stop3d(); this.ui.print('Stopped.', 'muted'); return; }
      this.setRunning(false); this.ui.stop3d();
      if (!this.py) { this.ui.problem({ title: 'Python could not load', message: msg, tip: 'Orange+ needs Python. The desktop app includes it; in a web browser it downloads the first time, so check your internet.' }); return; }
      const lines = msg.trim().split('\n'), last = lines[lines.length - 1] || msg;
      const frames = [...msg.matchAll(/File "<exec>", line (\d+)/g)];
      const km = /^(\w+(?:Error|Exception)?):\s*([\s\S]*)$/.exec(last);
      this.ui.problem({ title: km ? km[1] : 'Error', message: km ? km[2] : last, line: frames.length ? ((maps.get(main) || [])[Number(frames[frames.length - 1][1]) - 1] || Number(frames[frames.length - 1][1])) : 0 });
      this.ui.print('Stopped because of a problem.', 'err');
    }
  }
}
