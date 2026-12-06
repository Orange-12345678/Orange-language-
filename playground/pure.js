import { KEYWORDS } from '../src/keywords.js';
import { KEYWORD_DOCS, MEMBER_DOCS, LIST_METHOD_DOCS, ELEMENT_PROP_DOCS } from '../src/docs.js';

// Helpers for the playground editor. They contain no browser code, so they can be tested in Node.

const KEYWORD_SET = new Set(Object.keys(KEYWORDS));
const PIECE = /\/\/.*|"(?:[^"\\]|\\.)*"?|\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|[\s\S]/g;

export function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightLine(line) {
  let html = '';
  for (const [piece] of line.matchAll(PIECE)) {
    const safe = escapeHtml(piece);
    if (piece.startsWith('//')) html += `<span class="cmt">${safe}</span>`;
    else if (piece[0] === '"') html += `<span class="str">${safe}</span>`;
    else if (piece[0] >= '0' && piece[0] <= '9') html += `<span class="num">${safe}</span>`;
    else if (KEYWORD_SET.has(piece)) html += `<span class="kw">${safe}</span>`;
    else html += safe;
  }
  return html;
}

// One <span class="l"> per line, so a line can be marked as the one with the error.
export function highlight(code, errLine = 0) {
  return code
    .split('\n')
    .map((line, i) => `<span class="l${i + 1 === errLine ? ' err' : ''}">${highlightLine(line) || '&#8203;'}</span>`)
    .join('');
}

// The indent for the next line, given the text of the current line before the cursor.
export function nextIndent(lineBeforeCursor) {
  const indent = /^ */.exec(lineBeforeCursor)[0];
  return /^\s*(function|repeat|each|claim|reason|item|important|forever|when)\b/.test(lineBeforeCursor) ? indent + '  ' : indent;
}

// ----- autocomplete -----

// Removes comments and the inside of text, so searching the code is not fooled by them.
const blank = (code) => code.replace(/\/\/.*|"(?:[^"\\\n]|\\.)*"?/g, (m) => ' '.repeat(m.length));

function insideTextOrComment(lineBefore) {
  let inStr = false;
  for (let i = 0; i < lineBefore.length; i++) {
    const c = lineBefore[i];
    if (inStr) {
      if (c === '\\') i++;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '/' && lineBefore[i + 1] === '/') return true;
  }
  return inStr;
}

function itemProps(code, name) {
  const props = new Set(['colors', 'material', 'texture']);
  const lines = blank(code).split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (new RegExp(`^\\s*item\\s+${name}\\b`).test(lines[i])) {
      for (let j = i + 1; j < lines.length; j++) {
        if (!lines[j].trim()) continue;
        const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*:/.exec(lines[j]);
        if (!m) break; // the item ends at the first line that is not name: value
        props.add(m[1]);
      }
    }
  }
  return [...props];
}

const callInsert = (sig, name) => (sig.includes('(') ? (/\(\)/.test(sig) ? `${name}()` : `${name}($0)`) : name);

function memberItems(code, obj) {
  const clean = blank(code);
  const asg = (re) => new RegExp(`^\\s*${obj}\\s*=\\s*${re}`, 'm').test(clean);
  if (Object.hasOwn(MEMBER_DOCS, obj)) {
    return Object.entries(MEMBER_DOCS[obj]).map(([n, d]) => ({ label: n, detail: d.sig, info: d.summary, insert: callInsert(d.sig, n), kind: 'member' }));
  }
  if (asg('List;\\(')) {
    return Object.entries(LIST_METHOD_DOCS).map(([n, d]) => ({ label: n, detail: d.sig, info: d.summary, insert: callInsert(d.sig, n), kind: 'member' }));
  }
  if (new RegExp(`^\\s*item\\s+${obj}\\b`, 'm').test(clean)) {
    return itemProps(code, obj).map((n) => ({ label: n, detail: `${obj}.${n}`, info: 'An item property.', insert: n, kind: 'member' }));
  }
  if (asg('(page|heading|text|button|link|image)\\s*\\(')) {
    return Object.entries(ELEMENT_PROP_DOCS).map(([n, d]) => ({ label: n, detail: d.sig, info: d.summary, insert: n, kind: 'member' }));
  }
  return [];
}

// What to suggest at the caret. Returns null when nothing should pop up, otherwise
// { from, items: [{ label, detail, info, insert, kind }] } where `from` is where the typed word starts.
export function completions(code, caret) {
  const lineStart = code.lastIndexOf('\n', caret - 1) + 1;
  const before = code.slice(lineStart, caret);
  if (insideTextOrComment(before)) return null;

  const mem = /([A-Za-z_][A-Za-z0-9_]*)\.([A-Za-z0-9_]*)$/.exec(before);
  if (mem) {
    const prefix = mem[2].toLowerCase();
    const items = memberItems(code, mem[1]).filter((i) => i.label.toLowerCase().startsWith(prefix) && i.label.toLowerCase() !== prefix);
    return items.length ? { from: caret - mem[2].length, items } : null;
  }

  const word = /[A-Za-z_][A-Za-z0-9_]*$/.exec(before);
  if (!word) return null;
  const prefix = word[0];
  if (/\d$/.test(before.slice(0, before.length - prefix.length))) return null; // the tail of a number like 5x
  const low = prefix.toLowerCase();

  if (/\bshow:\s*[A-Za-z]*$/.test(before)) {
    return 'write'.startsWith(low) ? { from: caret - prefix.length, items: [{ label: 'Write', detail: 'show:Write.1', info: KEYWORD_DOCS.show.summary, insert: 'Write.', kind: 'keyword' }] } : null;
  }

  const items = [];
  for (const [w, d] of Object.entries(KEYWORD_DOCS)) {
    if (w.toLowerCase().startsWith(low) && w !== prefix) {
      items.push({ label: w, detail: d.snippet.replace('$0', '').replace(/\n\s*/g, ' ').trim(), info: d.summary, insert: d.snippet, kind: 'keyword', exact: w.startsWith(prefix) });
    }
  }
  items.sort((a, b) => Number(b.exact) - Number(a.exact) || a.label.length - b.label.length || a.label.localeCompare(b.label));

  const names = new Set(blank(code.slice(0, lineStart) + code.slice(caret)).match(/[A-Za-z_][A-Za-z0-9_]*/g) || []);
  for (const n of [...names].sort()) {
    if (n.toLowerCase().startsWith(low) && n !== prefix && !Object.hasOwn(KEYWORDS, n)) {
      items.push({ label: n, detail: 'your name', info: 'A name you already used in this script.', insert: n, kind: 'name' });
    }
  }
  return items.length ? { from: caret - prefix.length, items: items.slice(0, 8) } : null;
}

// Turns a snippet into the text to insert (lines after the first keep the current indent) and where the cursor goes.
export function expandSnippet(snippet, indent = '') {
  const at = snippet.indexOf('$0');
  const text = snippet.replace('$0', '').replace(/\n/g, '\n' + indent);
  const cursor = at === -1 ? text.length : snippet.slice(0, at).replace(/\n/g, '\n' + indent).length;
  return { text, cursor };
}
