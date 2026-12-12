// The code editor: a textarea with coloured code drawn underneath it, line numbers,
// suggestions as you type, smart indenting, and live problem checking.
import { parse } from '../../src/parser.js';
import { KEYWORDS } from '../../src/keywords.js';
import { KEYWORD_DOCS, MEMBER_DOCS, KIT_DOCS } from '../../src/docs.js';
import { orangeToPython } from '../../src/pyorange.js';

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ORANGE_WORDS = new Set(Object.keys(KEYWORDS));
const PY_WORDS = new Set(['import', 'from', 'as', 'def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or', 'is', 'None', 'True', 'False', 'try', 'except', 'finally', 'with', 'lambda', 'pass', 'break', 'continue', 'global', 'nonlocal', 'yield', 'raise', 'del', 'assert', 'async', 'await', 'self']);
const PY_BUILTINS = ['print', 'input', 'range', 'len', 'str', 'int', 'float', 'list', 'dict', 'set', 'tuple', 'abs', 'min', 'max', 'sum', 'round', 'sorted', 'enumerate', 'zip', 'isinstance', 'open'];
const STUDIO_WORDS = { find: { summary: 'Gets an object from your 3D scene by its name: ship = find("Ship")', snippet: 'find("$0")' }, Model: { summary: 'Adds a copy of a model file to the 3D scene: rock = Model("asteroid.obj")', snippet: 'Model("$0")' } };
const OBJECT_MEMBERS = { x: 'left and right', y: 'up and down', z: 'forward and back', turn: 'turn around (degrees)', tilt: 'tilt forward (degrees)', roll: 'roll sideways (degrees)', size: 'how big (1 is normal)', color: 'its colour, like "orange"', visible: 'true or false', play: 'play("fly") plays an animation', stop: 'stop() stops its animation', distance: 'distance(other) between two objects', touching: 'touching(other) is true when they overlap', remove: 'remove() takes it out of the scene' };

export function highlight(code, lang, errLine = 0) {
  const lines = code.split('\n');
  return lines.map((line, i) => {
    const out = [];
    const re = lang === 'plus'
      ? /(#[^\n]*)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([\s\S])/g
      : /(\/\/[^\n]*)|("(?:[^"\\]|\\.)*"?|“[^”\n]*”?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([\s\S])/g;
    let m;
    while ((m = re.exec(line))) {
      const [, cmt, str, num, word, other] = m;
      if (cmt !== undefined) out.push(`<span class="cmt">${esc(cmt)}</span>`);
      else if (str !== undefined) out.push(`<span class="str">${esc(str)}</span>`);
      else if (num !== undefined) out.push(`<span class="nm">${num}</span>`);
      else if (word !== undefined) {
        const after = line.slice(re.lastIndex).trimStart();
        if (ORANGE_WORDS.has(word)) out.push(`<span class="kw">${word}</span>`);
        else if (lang === 'plus' && PY_WORDS.has(word)) out.push(`<span class="pk">${word}</span>`);
        else if (after.startsWith('(')) out.push(`<span class="fn">${word}</span>`);
        else out.push(word);
      } else out.push(esc(other));
    }
    const html = out.join('') || ' ';
    return i + 1 === errLine ? `<span class="errline">${html}</span>` : html;
  }).join('\n') + '\n';
}

export function problemsOf(code, lang) {
  if (!code.trim()) return [];
  if (lang === 'plus') return orangeToPython(code).errors.map((e) => ({ line: e.line, message: e.msg.replace(/`/g, '') }));
  try { parse(code); return []; } catch (e) { return [{ line: e.line || 0, message: e.detail || e.message }]; }
}

export class Editor {
  constructor({ textarea, hl, gutter, pop, area, onChange, onCaret, onRun }) {
    Object.assign(this, { ta: textarea, hl, gutter, pop, area, onChange, onCaret, onRun });
    this.lang = 'orange';
    this.errLine = 0;
    this.sugg = null;
    this.readOnly = false;
    const ta = textarea;
    ta.addEventListener('input', () => { this.paint(); this.suggestSoon(); this.onChange && this.onChange(ta.value); });
    ta.addEventListener('scroll', () => this.sync());
    ta.addEventListener('keydown', (e) => this.key(e));
    ta.addEventListener('click', () => { this.closePop(); this.caret(); });
    ta.addEventListener('keyup', (e) => { if (!['ArrowUp', 'ArrowDown'].includes(e.key) || !this.sugg) this.caret(); });
    ta.addEventListener('blur', () => setTimeout(() => this.closePop(), 150));
    pop.addEventListener('mousedown', (e) => { const li = e.target.closest('li'); if (li) { e.preventDefault(); this.pick = Number(li.dataset.i); this.accept(); } });
  }
  set(value, lang) {
    this.lang = lang; this.ta.value = value; this.errLine = 0;
    this.ta.style.tabSize = this.hl.style.tabSize = lang === 'plus' ? 4 : 2;
    this.closePop(); this.paint(); this.ta.scrollTop = 0; this.ta.scrollLeft = 0; this.sync();
  }
  get value() { return this.ta.value; }
  setReadOnly(on) { this.readOnly = on; this.ta.readOnly = on; }
  paint() {
    this.hl.innerHTML = highlight(this.ta.value, this.lang, this.errLine);
    const n = this.ta.value.split('\n').length;
    if (this.gutter.childElementCount !== n || this.gutter.textContent.split('\n').length !== n) this.gutter.textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n');
    this.sync();
  }
  sync() { this.hl.scrollTop = this.ta.scrollTop; this.hl.scrollLeft = this.ta.scrollLeft; this.gutter.scrollTop = this.ta.scrollTop; this.onScroll && this.onScroll(); }
  caret() {
    const before = this.ta.value.slice(0, this.ta.selectionStart).split('\n');
    this.onCaret && this.onCaret(before.length, before[before.length - 1].length + 1);
  }
  showError(line) { this.errLine = line; this.paint(); }
  gotoLine(n) {
    const lines = this.ta.value.split('\n'), at = lines.slice(0, Math.max(0, n - 1)).join('\n').length + (n > 1 ? 1 : 0);
    this.ta.focus(); this.ta.setSelectionRange(at, at + (lines[n - 1] || '').length);
    const lh = parseFloat(getComputedStyle(this.ta).lineHeight) || 24;
    this.ta.scrollTop = Math.max(0, (n - 4) * lh); this.sync(); this.caret();
  }
  insert(text) {
    const ta = this.ta;
    ta.focus();
    if (!document.execCommand || !document.execCommand('insertText', false, text)) ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
    ta.dispatchEvent(new Event('input'));
  }
  indentUnit() { return this.lang === 'plus' ? '    ' : '  '; }
  key(e) {
    const ta = this.ta;
    if (this.sugg) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.pick = (this.pick + (e.key === 'ArrowDown' ? 1 : -1) + this.sugg.length) % this.sugg.length; this.drawPop(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); this.accept(); return; }
      if (e.key === 'Escape') { e.preventDefault(); this.closePop(); return; }
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); this.onRun && this.onRun(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); this.toggleComment(); return; }
    if (this.readOnly) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      const { selectionStart: s, selectionEnd: en, value } = ta;
      if (s !== en && value.slice(s, en).includes('\n')) {
        const start = value.lastIndexOf('\n', s - 1) + 1, block = value.slice(start, en), unit = this.indentUnit();
        const changed = e.shiftKey ? block.replace(new RegExp('^(' + unit + '|\\t| {1,' + unit.length + '})', 'gm'), '') : block.replace(/^/gm, unit);
        ta.setSelectionRange(start, en); this.insert(changed); ta.setSelectionRange(start, start + changed.length);
      } else if (e.shiftKey) {
        const start = value.lastIndexOf('\n', s - 1) + 1, m = /^( +|\t)/.exec(value.slice(start));
        if (m) { const cut = Math.min(m[0].length, this.indentUnit().length); ta.setSelectionRange(start, start + cut); this.insert(''); }
      } else this.insert(this.indentUnit());
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const s = ta.selectionStart, line = ta.value.slice(ta.value.lastIndexOf('\n', s - 1) + 1, s);
      let ind = /^\s*/.exec(line)[0];
      const t = line.trim();
      if (/^(function|repeat|each|claim|reason|forever|when|item)\b/.test(t) || /^important\s*;\s*\($/.test(t) || (this.lang === 'plus' && /:\s*(#.*)?$/.test(t))) ind += this.indentUnit();
      this.insert('\n' + ind);
      return;
    }
    if (e.key === 'Backspace' && ta.selectionStart === ta.selectionEnd) {
      const s = ta.selectionStart, start = ta.value.lastIndexOf('\n', s - 1) + 1, before = ta.value.slice(start, s), unit = this.indentUnit();
      if (before.length && /^ +$/.test(before) && before.length % unit.length === 0) { e.preventDefault(); ta.setSelectionRange(s - unit.length, s); this.insert(''); }
    }
  }
  toggleComment() {
    const ta = this.ta, v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
    const start = v.lastIndexOf('\n', s - 1) + 1, endNl = v.indexOf('\n', en), end = endNl < 0 ? v.length : endNl;
    const mark = this.lang === 'plus' ? '# ' : '// ', lines = v.slice(start, end).split('\n');
    const all = lines.every((l) => !l.trim() || l.trimStart().startsWith(mark.trim()));
    const out = lines.map((l) => (!l.trim() ? l : all ? l.replace(new RegExp('^(\\s*)' + mark.trim().replace(/\//g, '\\/') + ' ?'), '$1') : l.replace(/^(\s*)/, '$1' + mark))).join('\n');
    ta.setSelectionRange(start, end); this.insert(out); ta.setSelectionRange(start, start + out.length);
  }
  // ---- suggestions
  suggestSoon() { clearTimeout(this.st); this.st = setTimeout(() => this.suggest(), 60); }
  suggest() {
    const ta = this.ta, s = ta.selectionStart;
    if (s !== ta.selectionEnd) return this.closePop();
    const before = ta.value.slice(0, s), line = before.slice(before.lastIndexOf('\n') + 1);
    if ((this.lang === 'plus' ? /#/ : /\/\//).test(line) || (line.split('"').length - 1) % 2) return this.closePop();
    let m = /([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z_0-9]*)$/.exec(line), items = [];
    if (m) {
      const docs = MEMBER_DOCS[m[1]];
      const vars = this.objectVars();
      if (docs) items = Object.entries(docs).map(([k, d]) => ({ word: k, note: d.summary, insert: /\(\)$/.test(d.sig) ? k + '()' : /\(/.test(d.sig) ? k + '($0)' : k }));
      else if (vars.has(m[1])) items = Object.entries(OBJECT_MEMBERS).map(([k, note]) => ({ word: k, note, insert: ['play', 'distance', 'touching'].includes(k) ? k + '($0)' : ['stop', 'remove'].includes(k) ? k + '()' : k }));
      this.prefix = m[2];
    } else {
      m = /([A-Za-z_][A-Za-z0-9_]*)$/.exec(line);
      if (!m || m[1].length < 2) return this.closePop();
      this.prefix = m[1];
      const words = { ...Object.fromEntries(Object.entries(KEYWORD_DOCS).map(([k, d]) => [k, { note: d.summary, insert: d.snippet }])), ...Object.fromEntries(Object.entries(KIT_DOCS).map(([k, d]) => [k, { note: d.summary, insert: d.snippet }])), ...Object.fromEntries(Object.entries(STUDIO_WORDS).map(([k, d]) => [k, { note: d.summary, insert: d.snippet }])) };
      if (this.lang === 'plus') for (const w of [...PY_WORDS, ...PY_BUILTINS]) words[w] ||= { note: 'Python', insert: PY_BUILTINS.includes(w) ? w + '($0)' : w };
      for (const v of this.names()) words[v] ||= { note: 'your name', insert: v };
      items = Object.entries(words).map(([word, d]) => ({ word, note: d.note, insert: d.insert || word }));
    }
    const p = this.prefix.toLowerCase();
    items = items.filter((x) => x.word.toLowerCase().startsWith(p) && x.word !== this.prefix).sort((a, b) => a.word.length - b.word.length).slice(0, 12);
    if (!items.length) return this.closePop();
    this.sugg = items; this.pick = 0; this.drawPop();
  }
  names() { const set = new Set(); for (const m of this.ta.value.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)) set.add(m[1]); for (const m of this.ta.value.matchAll(/\bfunction\s+([A-Za-z_]\w*)/g)) set.add(m[1]); return set; }
  objectVars() { const set = new Set(); for (const m of this.ta.value.matchAll(/^\s*([A-Za-z_]\w*)\s*=\s*(find|Model)\s*\(/gm)) set.add(m[1]); return set; }
  drawPop() {
    const pop = this.pop;
    pop.innerHTML = this.sugg.map((x, i) => `<li role="option" id="sg${i}" data-i="${i}" aria-selected="${i === this.pick}"><b>${esc(x.word)}</b><small>${esc(String(x.note || '').slice(0, 70))}</small></li>`).join('');
    this.ta.setAttribute('aria-activedescendant', 'sg' + this.pick);
    // place it under the caret
    const ta = this.ta, before = ta.value.slice(0, ta.selectionStart).split('\n'), cs = getComputedStyle(ta);
    const lh = parseFloat(cs.lineHeight) || 24, ctx = (this._m ||= document.createElement('canvas').getContext('2d'));
    ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
    const x = parseFloat(cs.paddingLeft) + ctx.measureText(before[before.length - 1]).width - ta.scrollLeft;
    const y = parseFloat(cs.paddingTop) + before.length * lh - ta.scrollTop;
    pop.style.left = Math.max(4, Math.min(x, this.area.clientWidth - 250)) + 'px';
    pop.style.top = y + 'px';
    pop.hidden = false;
    const li = pop.children[this.pick]; if (li) li.scrollIntoView({ block: 'nearest' });
  }
  accept() {
    const x = this.sugg && this.sugg[this.pick];
    if (!x) return;
    const ta = this.ta, s = ta.selectionStart;
    let text = x.insert.replace(/\$\{?\d+(:[^}]*)?\}?/g, '\u0000');
    const ind = /^\s*/.exec(ta.value.slice(ta.value.lastIndexOf('\n', s - 1) + 1, s))[0];
    text = text.split('\n').map((l, i) => (i ? ind + l.replace(/^ {2}/, this.indentUnit()) : l)).join('\n');
    const caret = text.indexOf('\u0000');
    text = text.replace(/\u0000/g, '');
    ta.setSelectionRange(s - this.prefix.length, s);
    this.closePop();
    this.insert(text);
    if (caret >= 0) { const at = s - this.prefix.length + caret; ta.setSelectionRange(at, at); }
  }
  closePop() { this.sugg = null; this.pop.hidden = true; this.ta.removeAttribute('aria-activedescendant'); }
}
