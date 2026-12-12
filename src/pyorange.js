// Orange Python: lets the Python side of the studio use Orange's keywords.
//
//   orangeToPython(code) -> { code, errors: [{ line, msg }], lineMap }
//   lineMap[i] is the Orange line that Python line i+1 came from (they only differ when a block was lifted to the top)
//
// Every line of Orange stays on the same line in the Python it becomes, so error line numbers match.
// The one exception: `important;( )` blocks and top-level `function`s are lifted to the top (just under
// any imports), so they work wherever they are written. `lineMap` says where each line came from.
// Normal Python keeps working: a `claim x:` or `for ...:` with a colon is a Python-style block
// (closed by indentation); `claim x`, `repeat(3)`, `each`, `function`, `forever`, `important;(`
// without a colon are Orange-style blocks closed by `end`.
//
// The result is meant to run with top-level `await` allowed (Pyodide's runPythonAsync does that).

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const PY_WORDS = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield print input len range str int float list dict set tuple type self'.split(' '));
const ORANGE_VALUES = new Set(['true', 'false', 'nil']);
const WEB_WORDS = ['page', 'heading', 'text', 'button', 'link', 'image', 'style'];

const indentWidth = (s) => s.replace(/\t/g, '    ').length;

// Walks one line keeping track of strings across lines. Returns the new state and the length of the
// code part of the line (before a # comment). state = { triple: null | '"""' | "'''", depth: number }
function scanLine(line, state) {
  let { triple, depth } = state;
  let codeEnd = line.length;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (triple) {
      if (c === '\\') { i++; continue; }
      if (line.startsWith(triple, i)) { i += 2; triple = null; }
      continue;
    }
    if (c === '#') { codeEnd = i; break; }
    if (c === '"' || c === "'") {
      if (line.startsWith(c.repeat(3), i)) { triple = c.repeat(3); i += 2; continue; }
      // a normal string ends on this line
      let j = i + 1;
      while (j < line.length && line[j] !== c) { if (line[j] === '\\') j++; j++; }
      i = j;
      continue;
    }
    if ('([{'.includes(c)) depth++;
    else if (')]}'.includes(c)) depth = Math.max(0, depth - 1);
  }
  // a line ending in a backslash continues on the next line
  const cont = triple !== null || depth > 0 || /\\\s*$/.test(line.slice(0, codeEnd));
  return { state: { triple, depth }, codeEnd, cont };
}

// input(), Wait()/wait() and clock.tick() need `await` in the main script. Inside a function they
// can't wait, so input() asks with a pop-up box there and Wait is not allowed.
function awaitables(line, inDef, fail) {
  const parts = line.split(PROTECT);
  return parts.map((p, i) => {
    if (i % 2 === 1) return p;
    if (inDef) {
      if (/(^|[^.\w])[Ww]ait\s*\(/.test(p)) fail('`Wait` can only be used in the main script, not inside a function.');
      return p
        .replace(/(^|[^.\w])input\s*\(/g, '$1_orange_input_sync(')
        .replace(/\b([A-Za-z_]\w*)\.tick\s*\(/g, '_orange_tick_sync($1, ');
    }
    return p
      .replace(/(^|[^.\w])input\s*\(/g, '$1await orangeInput(')
      .replace(/(^|[^.\w])[Ww]ait\s*\(/g, '$1await orangeWait(')
      .replace(/\b([A-Za-z_]\w*)\.tick\s*\(/g, 'await $1.tick(');
  }).join('');
}

// Replaces Orange words inside expressions, leaving text and comments alone.
const PROTECT = /("""[\s\S]*?"""|'''[\s\S]*?'''|[rRbBfFuU]{0,2}"(?:\\.|[^"\\\n])*"|[rRbBfFuU]{0,2}'(?:\\.|[^'\\\n])*'|#[^\n]*)/;
function replaceExpressions(code) {
  const parts = code.split(PROTECT);
  return parts.map((p, i) => {
    if (i % 2 === 1) return p; // text or comment
    return p
      .replace(/\bList\s*;\s*\(/g, 'List(')
      .replace(/(^|[^.\w])true\b/g, '$1True')
      .replace(/(^|[^.\w])false\b/g, '$1False')
      .replace(/(^|[^.\w])nil\b/g, '$1None')

  }).join('');
}

export function orangeToPython(code) {
  const lines = String(code).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  const errors = [];
  const stack = []; // open Orange blocks: { kind, user, out, body, line }
  const scopes = []; // `def` / `class` blocks we are inside: { o, kind }
  let state = { triple: null, depth: 0 };
  let cont = false;
  let contInDef = false; // whether the line that started a multi-line statement is inside a function
  let item = null;  // { name, out } while reading the `name: value` lines of an item
  const err = (line, msg) => errors.push({ line, msg });
  const lifted = []; // top-level `function` and `important;( )` blocks: { kind, start, end } as positions in `out`

  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    const lineNo = n + 1;
    if (cont) { // inside brackets or a multi-line string: keep the line as it is
      const r = scanLine(raw, state);
      const wasText = state.triple !== null;
      state = r.state; cont = r.cont;
      out.push(wasText ? raw : awaitables(raw, contInDef, (msg) => err(lineNo, msg)));
      continue;
    }
    const lead = /^[ \t]*/.exec(raw)[0];
    let t = raw.slice(lead.length).replace(/\s+$/, '');
    if (!t) { out.push(''); continue; }
    // `// comment` at the start of a line is an Orange comment (in the middle of a line, // is
    // Python's whole-number division, so use # there)
    if (t.startsWith('//')) { out.push(lead.replace(/\t/g, '    ') + '#' + t.slice(2)); continue; }
    const user = indentWidth(lead);
    const bare = t.replace(/\s+(#.*|\/\/.*)$/, '').trim(); // without a trailing comment

    // ---- item properties: `name: value` lines right under `item Name`
    if (item) {
      const m = /^([A-Za-z_]\w*)\s*:\s*(\S.*)$/.exec(t);
      if (m && !PY_WORDS.has(m[1])) {
        out.push(' '.repeat(item.out) + `${item.name}.${m[1]} = ${m[2]}`);
        continue;
      }
      item = null;
    }

    // ---- where does this line go?
    const top = stack[stack.length - 1];
    if (/^end$/.test(bare)) {
      if (!top) { err(lineNo, 'This `end` has nothing to close. Orange-style blocks (claim, repeat, each, function, forever) need `end`; Python-style blocks ending in a colon do not.'); out.push(''); continue; }
      stack.pop();
      out.push(top.hasBody ? '' : ' '.repeat(top.out + 4) + 'pass'); // an empty block still needs one line in Python
      if (top.lift) top.lift.end = out.length - 1;
      continue;
    }
    if (bare === ')' && top && top.kind === 'important') {
      stack.pop(); out.push(top.hasBody ? '' : ' '.repeat(top.out + 4) + 'pass');
      if (top.lift) top.lift.end = out.length - 1;
      continue;
    }

    const isReason = /^reason\b/.test(bare) && !bare.endsWith(':') && top && top.kind === 'claim';
    let o;
    if (!top) o = user;
    else if (isReason) {
      o = top.out;
      if (!top.hasBody) out[top.header] = out[top.header].replace(/:(\s+#.*)?$/, ': pass$1');
      top.header = out.length;
      top.hasBody = false;
    } else {
      top.hasBody = true;
      const rel = user - top.user;
      if (top.body === null) top.body = Math.max(0, rel);
      o = top.out + 4 + Math.max(0, rel - top.body);
    }
    while (scopes.length && scopes[scopes.length - 1].o >= o) scopes.pop();
    const inDef = scopes.some((x) => x.kind === 'def');
    const inClassBody = scopes.length > 0 && scopes[scopes.length - 1].kind === 'class';
    const pad = ' '.repeat(o);
    const open = (kind, py) => {
      const entry = { kind, user, out: o, body: null, line: lineNo, header: out.length, hasBody: false };
      if ((kind === 'function' || kind === 'important') && !top && o === 0) { entry.lift = { kind, start: out.length, end: null }; lifted.push(entry.lift); }
      stack.push(entry);
      return py;
    };

    let py = null;
    let m;
    const colon = bare.endsWith(':');
    if (isReason) {
      py = /^reason\s+else$/.test(bare) ? 'else:' : 'elif ' + bare.replace(/^reason\s+/, '') + ':';
    } else if (/^reason\b/.test(bare) && !colon) {
      err(lineNo, '`reason` must come after a `claim` (and before its `end`).');
      py = bare;
    } else if ((m = /^claim\s+(.+)$/.exec(bare)) && !colon) {
      py = open('claim', `if ${m[1]}:`);
    } else if ((m = /^function\s+([A-Za-z_]\w*)\s*\((.*)\)$/.exec(bare))) {
      py = open('function', `def ${m[1]}(${m[2]}):`);
      scopes.push({ o, kind: 'def' });
    } else if ((m = /^repeat\s*\((.+)\)$/.exec(bare))) {
      py = open('repeat', inDef ? `for _ in _orange_repeat_sync(lambda: (${m[1]})):` : `async for _ in _orange_repeat(lambda: (${m[1]})):`);
    } else if ((m = /^each\s+([A-Za-z_]\w*)\s+in\s+(.+)$/.exec(bare)) && !colon) {
      py = open('each', inDef ? `for ${m[1]} in _orange_guard_iter(${m[2]}):` : `async for ${m[1]} in _orange_aiter(${m[2]}):`);
    } else if (bare === 'forever') {
      if (inDef) err(lineNo, '`forever` can only be used in the main script, not inside a function.');
      py = open('forever', 'while await _orange_frame():');
    } else if (/^important\s*;\s*\($/.test(bare)) {
      py = open('important', 'if True:  # important;( runs first');
    } else if ((m = /^item\s+([A-Za-z_]\w*)$/.exec(bare))) {
      py = `${m[1]} = _orange_item(${JSON.stringify(m[1])})`;
      item = { name: m[1], out: o };
    } else if ((m = /^when\s+(.+)$/.exec(bare)) && !colon) {
      err(lineNo, '`when` and web pages are only in the Orange tab for now. In Python, use pygame events to react to clicks.');
      py = open('when', 'if False:');
    } else if (bare === 'stop') {
      py = 'break';
    } else if (bare === 'skip') {
      py = 'continue';
    } else if ((m = /^Write\.([A-Za-z0-9_]+)\((.*)\)$/.exec(bare))) {
      py = `_orange_save(${JSON.stringify(m[1])}, ${m[2] || '""'})`;
    } else if ((m = /^show\s*:\s*Write\.([A-Za-z0-9_]+)$/.exec(bare))) {
      py = `_orange_show(${JSON.stringify(m[1])})`;
    } else if ((m = /^([A-Za-z_]\w*)\s*=\s*([A-Za-z_]\w*)$/.exec(bare)) && !PY_WORDS.has(m[2]) && !ORANGE_VALUES.has(m[2]) && !inClassBody) {
      // `bot_name = bob`: a single word that is not a variable yet is text, like in Orange
      py = `${m[1]} = _orange_word(lambda: ${m[2]}, ${JSON.stringify(m[2])})`;
    } else {
      // plain Python (or Python-style claim/reason with a colon)
      py = t;
      if ((m = /^claim\s+(.+):$/.exec(bare))) py = t.replace(/^claim\b/, 'if');
      else if (/^reason\s+else\s*:$/.test(bare)) py = t.replace(/^reason\s+else\b/, 'else');
      else if (/^reason\s+.+:$/.test(bare)) py = t.replace(/^reason\b/, 'elif');
      else if (/^(def|async\s+def)\b/.test(bare)) scopes.push({ o, kind: 'def' });
      else if (/^class\b/.test(bare)) scopes.push({ o, kind: 'class' });
      else if (/^while\s+.+:$/.test(bare)) {
        // let the page breathe in long loops, so Stop and the editor keep working
        py = t.replace(/^while\s+/, inDef ? 'while _orange_guard() and ' : 'while await _orange_tick() and ');
      } else if ((m = /^for\s+(.+?)\s+in\s+(.+):$/.exec(bare)) && !inClassBody) {
        const tail = t.slice(bare.length);
        py = inDef ? `for ${m[1]} in _orange_guard_iter(${m[2]}):${tail}` : `async for ${m[1]} in _orange_aiter(${m[2]}):${tail}`;
      }
      // a trailing comment on an Orange line is kept
    }
    if (py !== t && /\s#.*$/.test(t) && !py.includes('#')) py += '  ' + /#.*$/.exec(t)[0];
    py = awaitables(py, inDef, (msg) => err(lineNo, msg));
    out.push(pad + py);
    // remember strings/brackets that run onto the next lines
    const r = scanLine(raw.slice(lead.length), state);
    state = r.state; cont = r.cont; contInDef = inDef;
    // the `(` of important;( is closed by a `)` line of its own, not a bracket to keep reading through
    if (/^important\s*;\s*\($/.test(bare)) { state = { triple: null, depth: 0 }; cont = false; }
  }

  for (const b of stack) {
    const what = b.kind === 'important' ? 'important;( (it needs a `)` line)' : b.kind;
    err(b.line, `This ${what} has no \`end\`. Add a line with just \`end\` where it should finish.`);
  }
  // lift the blocks to the top, under any imports: functions first (so `important;( )` can call them), then important blocks
  let head = 0;
  while (head < out.length && /^\s*$|^\s*#|^(import|from)\s/.test(out[head])) head++;
  const order = out.map((_, i) => i);
  const move = lifted.filter((b) => b.end !== null && b.start >= head);
  if (move.length) {
    const moved = new Set();
    const chunk = [];
    for (const kind of ['function', 'important']) {
      for (const b of move.filter((x) => x.kind === kind)) for (let i = b.start; i <= b.end; i++) { chunk.push(i); moved.add(i); }
    }
    const rest = order.filter((i) => i >= head && !moved.has(i));
    order.splice(head, order.length - head, ...chunk, ...rest);
  }
  const placed = order.map((i) => out[i]);
  return { code: replaceExpressions(placed.join('\n')), errors: errors.sort((a, b) => a.line - b.line), lineMap: order.map((i) => i + 1) };
}
