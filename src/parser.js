import { lex, OrangeSyntaxError } from './lexer.js';

// Turns source text into a tree describing the program.
export function parse(src) {
  return new Parser(lex(src)).program();
}

const COMPARE = ['==', '!=', '<', '>', '<=', '>='];
const NON_NAME_TYPES = new Set(['IDENT', 'NUMBER', 'STRING', 'SYMBOL', 'NEWLINE', 'EOF']);
// words that start a statement; they can't be used as an item's property names
const STATEMENT_TOKENS = new Set([
  'WRITE', 'WARN', 'SHOW', 'FUNCTION', 'REPEAT', 'EACH', 'ITEM', 'RETURN', 'CLAIM', 'STOP', 'SKIP',
  'IMPORTANT', 'WAIT', 'FOREVER', 'WHEN', 'ENTER', 'LOADED', 'REASON', 'ELSE',
]);
const SERVICE_TOKENS = new Set([
  'MATH', 'TEXTSERVICE', 'NETWORKSERVICE', 'USERSERVICE',
  'CANVAS', 'DRAW', 'KEY', 'MOUSE', 'TOUCHING', 'SOUND', 'SCORE',
  'PAGE', 'HEADING', 'TEXT', 'BUTTON', 'LINK', 'IMAGE', 'STYLE',
]);

class Parser {
  constructor(tokens) {
    this.t = tokens;
    this.p = 0;
    this.loopDepth = 0;   // how many repeat/each blocks we are inside (inside the current function)
    this.inImportant = 0; // inside important;( ... )
    this.importants = []; // every important;( ) block, wherever it was written
    this.atTop = false;   // reading statements that are directly in the script (not inside a function, repeat, claim...)
    this.topNext = false;
    this.noYield = 0;     // inside a function, `when` or important;( ), where Wait/forever can't pause
  }

  // ----- helpers -----
  get cur() { return this.t[this.p]; }
  peekAt(n) { return this.t[Math.min(this.p + n, this.t.length - 1)]; }
  next() {
    const tok = this.t[this.p];
    if (tok.type !== 'EOF') this.p++;
    return tok;
  }
  isSym(v) { return this.cur.type === 'SYMBOL' && this.cur.value === v; }
  fail(msg, tok = this.cur) { throw new OrangeSyntaxError(msg, tok.line, tok.col); }
  describe(tok) {
    if (tok.type === 'NEWLINE') return 'the end of the line';
    if (tok.type === 'EOF') return 'the end of the file';
    if (tok.type === 'STRING') return `the text "${tok.value}"`;
    return `\`${tok.value}\``;
  }
  expectSym(v, why) {
    if (!this.isSym(v) && v === ')' && this.isSym('=')) this.fail('to check if two things are the same, use == (two equals signs), like `repeat(x == 3)`. One = puts a value into a variable.');
    if (!this.isSym(v)) this.fail(`expected \`${v}\` ${why}, but found ${this.describe(this.cur)}`);
    return this.next();
  }
  skipNewlines() { while (this.cur.type === 'NEWLINE') this.next(); }
  endOfLine() {
    if (this.cur.type === 'NEWLINE') { this.next(); return; }
    if (this.cur.type === 'EOF') return;
    if (this.inImportant > 0 && this.isSym(')')) return;
    if (this.isSym('=')) this.fail('to check if two things are the same, use == (two equals signs), like `claim points == 100`. One = puts a value into a variable.');
    this.fail(`expected the end of the line, but found ${this.describe(this.cur)} (put each command on its own line)`);
  }
  name(what) {
    const tok = this.cur;
    if (tok.type === 'IDENT') { this.next(); return tok.value; }
    if (!NON_NAME_TYPES.has(tok.type)) this.fail(`\`${tok.value}\` is a reserved word, so it can't be used as ${what}`);
    this.fail(`expected ${what}, but found ${this.describe(tok)}`);
  }
  labelName() {
    const t = this.cur;
    if (t.type === 'NUMBER' && Number.isInteger(t.value)) { this.next(); return String(t.value); }
    if (t.type === 'IDENT') { this.next(); return t.value; }
    this.fail('expected a label after the dot, like Write.1 or Write.intro');
  }

  // ----- statements -----
  program() {
    this.skipNewlines();
    // important;( ) can be written on any line of the script; every one of them runs first, in the order written
    this.topNext = true;
    const body = this.block(new Set(['EOF']), null);
    return { type: 'Program', important: this.importants.length ? this.importants.flat() : null, body };
  }

  importantStmt() {
    const tok = this.next();
    this.expectSym(';', 'right after important (write important;( ... ))');
    this.expectSym('(', 'after `important;`');
    this.inImportant++;
    const body = [];
    for (;;) {
      this.skipNewlines();
      if (this.isSym(')')) break;
      if (this.cur.type === 'EOF') this.fail(`missing \`)\` for the important;( that started on line ${tok.line}`, this.cur);
      body.push(this.statement());
    }
    this.inImportant--;
    this.next(); // the closing )
    this.endOfLine();
    return body;
  }

  // Reads statements until one of the `stops` token types (which it leaves unread).
  block(stops, opener) {
    const body = [];
    const savedTop = this.atTop;
    this.atTop = this.topNext; this.topNext = false;
    try {
      for (;;) {
        this.skipNewlines();
        const tok = this.cur;
        if (stops.has(tok.type)) return body;
        if (tok.type === 'EOF') {
          this.fail(`missing \`end\` for the ${opener.what} that started on line ${opener.line}`, tok);
        }
        const st = this.statement();
        if (st) body.push(st); // an important;( ) block is lifted out, so it gives nothing here
      }
    } finally { this.atTop = savedTop; }
  }

  statement() {
    const tok = this.cur;
    switch (tok.type) {
      case 'WRITE': return this.writeStmt();
      case 'WARN': return this.warnStmt();
      case 'SHOW': return this.showStmt();
      case 'FUNCTION': return this.functionStmt();
      case 'REPEAT': return this.repeatStmt();
      case 'EACH': return this.eachStmt();
      case 'ITEM': return this.itemStmt();
      case 'WAIT': return this.waitStmt();
      case 'FOREVER': return this.foreverStmt();
      case 'WHEN': return this.whenStmt('click');
      case 'ENTER': return this.whenStmt('enter');
      case 'LOADED': return this.whenStmt('loaded');
      case 'RETURN': return this.returnStmt();
      case 'CLAIM': return this.claimStmt();
      case 'STOP':
      case 'SKIP':
        this.next();
        if (this.loopDepth === 0) this.fail(`\`${tok.value}\` can only be used inside a repeat or each`, tok);
        this.endOfLine();
        return { type: tok.type === 'STOP' ? 'Stop' : 'Skip', line: tok.line };
      case 'IMPORTANT':
        if (this.inImportant > 0) this.fail('`important;(` can not be inside another `important;(`');
        if (!this.atTop) this.fail('`important;(` has to be written in the main script, not inside a function, `repeat`, `claim` or anything else with an `end`');
        this.importants.push(this.importantStmt());
        return null;
      case 'END': this.fail('this `end` has nothing to close');
      case 'REASON': this.fail('`reason` must come after a `claim`');
      case 'ELSE': this.fail('`else` can only be used as `reason else`');
      case 'IDENT':
        if (this.peekAt(1).type === 'SYMBOL' && this.peekAt(1).value === '=') {
          this.next(); this.next();
          const value = this.expression();
          this.endOfLine();
          return { type: 'Assign', name: tok.value, value, line: tok.line };
        }
    }
    // `score = 100`: the name is one of Orange's own words
    if (tok.type !== 'IDENT' && /^[A-Za-z_]\w*$/.test(String(tok.value)) && this.peekAt(1).type === 'SYMBOL' && this.peekAt(1).value === '=') {
      this.fail(`\`${tok.value}\` is already an Orange word, so it can't be a variable name. Pick another name, like \`my_${String(tok.value).toLowerCase()}\` or \`points\``, tok);
    }
    const expr = this.expression();
    if (this.isSym('=')) {
      if (expr.type === 'Member' || expr.type === 'Index') {
        this.next();
        const value = this.expression();
        this.endOfLine();
        return expr.type === 'Member'
          ? { type: 'SetMember', object: expr.object, name: expr.name, value, line: tok.line }
          : { type: 'SetIndex', object: expr.object, index: expr.index, value, line: tok.line };
      }
      this.fail('you can only put a value into a variable, a list spot like list[0], or an item property like Crate.colors', tok);
    }
    if (expr.type !== 'Call') {
      this.fail('this line does nothing; start it with a command (Write, claim, repeat, ...) or a variable name followed by =', tok);
    }
    this.endOfLine();
    return { type: 'ExprStmt', expr, line: tok.line };
  }

  // `(` already consumed. Newlines are allowed inside the brackets.
  argList(finish) {
    const args = [];
    this.skipNewlines();
    if (!this.isSym(')')) {
      args.push(this.expression());
      this.skipNewlines();
      while (this.isSym(',')) {
        this.next();
        this.skipNewlines();
        args.push(this.expression());
        this.skipNewlines();
      }
    }
    this.expectSym(')', finish);
    return args;
  }

  writeStmt() {
    const tok = this.next();
    let label = null;
    if (this.isSym('.')) { this.next(); label = this.labelName(); }
    this.expectSym('(', label === null ? 'after Write' : `after Write.${label}`);
    const args = this.argList('to finish Write');
    this.endOfLine();
    return { type: 'Write', label, args, line: tok.line };
  }

  warnStmt() {
    const tok = this.next();
    this.expectSym('(', 'after warn');
    const args = this.argList('to finish warn');
    this.endOfLine();
    return { type: 'Warn', args, line: tok.line };
  }

  showStmt() {
    const tok = this.next();
    this.expectSym(':', 'right after show (write show:Write.1)');
    if (this.cur.type !== 'WRITE') this.fail('after `show:` put the Write you want to show, like show:Write.1');
    this.next();
    this.expectSym('.', 'after Write (like show:Write.1)');
    const label = this.labelName();
    this.endOfLine();
    return { type: 'Show', label, line: tok.line };
  }

  functionStmt() {
    const tok = this.next();
    const name = this.name('a function name');
    this.expectSym('(', 'after the function name');
    const params = [];
    if (!this.isSym(')')) {
      for (;;) {
        const ptok = this.cur;
        const p = this.name('an input name');
        if (params.includes(p)) this.fail(`the input \`${p}\` is used twice`, ptok);
        params.push(p);
        if (this.isSym(',')) { this.next(); continue; }
        break;
      }
    }
    this.expectSym(')', 'to finish the inputs');
    this.endOfLine();
    const savedLoops = this.loopDepth;
    this.loopDepth = 0; // stop/skip inside a function can't reach a loop outside it
    this.noYield++;
    const body = this.block(new Set(['END']), { what: `function \`${name}\``, line: tok.line });
    this.noYield--;
    this.loopDepth = savedLoops;
    this.next(); // end
    this.endOfLine();
    return { type: 'Function', name, params, body, line: tok.line };
  }

  repeatStmt() {
    const tok = this.next();
    this.expectSym('(', 'after repeat');
    const count = this.expression();
    this.expectSym(')', 'to finish repeat(...)');
    this.endOfLine();
    this.loopDepth++;
    const body = this.block(new Set(['END']), { what: 'repeat', line: tok.line });
    this.loopDepth--;
    this.next(); // end
    this.endOfLine();
    return { type: 'Repeat', count, body, line: tok.line, y: body.some((x) => x.y) };
  }

  eachStmt() {
    const tok = this.next();
    const name = this.name('a name for each item');
    if (this.cur.type !== 'IN') this.fail(`expected \`in\` after \`each ${name}\`, but found ${this.describe(this.cur)}`);
    this.next();
    const iterable = this.expression();
    this.endOfLine();
    this.loopDepth++;
    const body = this.block(new Set(['END']), { what: 'each', line: tok.line });
    this.loopDepth--;
    this.next(); // end
    this.endOfLine();
    return { type: 'Each', name, iterable, body, line: tok.line, y: body.some((x) => x.y) };
  }

  waitStmt() {
    const tok = this.next();
    if (this.noYield > 0) {
      this.fail('`Wait` can only be used in the main script (or in important;( )), not inside a function or `when`', tok);
    }
    this.expectSym('(', 'after Wait');
    const seconds = this.expression();
    this.expectSym(')', 'to finish Wait(...)');
    this.endOfLine();
    return { type: 'Wait', seconds, line: tok.line, y: true };
  }

  foreverStmt() {
    const tok = this.next();
    if (this.noYield > 0) {
      this.fail('`forever` can only be used in the main script, not inside a function or `when`', tok);
    }
    if (this.inImportant > 0) this.fail('`forever` can not be inside `important;(`: the rest of your script would never get to start. Put it in the main script.', tok);
    this.endOfLine();
    this.loopDepth++;
    const body = this.block(new Set(['END']), { what: 'forever', line: tok.line });
    this.loopDepth--;
    this.next(); // end
    this.endOfLine();
    return { type: 'Forever', body, line: tok.line, y: true };
  }

  whenStmt(event = 'click') {
    const tok = this.next();
    const target = this.expression();
    this.endOfLine();
    const savedLoops = this.loopDepth;
    this.loopDepth = 0;
    this.noYield++;
    const body = this.block(new Set(['END']), { what: 'when', line: tok.line });
    this.noYield--;
    this.loopDepth = savedLoops;
    this.next(); // end
    this.endOfLine();
    return { type: 'When', target, body, event, line: tok.line };
  }

  // An item has no `end`: it is the lines of `name: value` right below `item Name`.
  // It finishes by itself at the first line that is not one of those.
  itemStmt() {
    const tok = this.next();
    const name = this.name('an item name');
    this.endOfLine();
    const props = [];
    const seen = new Set();
    const isKey = (t) => t.type === 'IDENT' || (!NON_NAME_TYPES.has(t.type) && t.type !== 'END' && !STATEMENT_TOKENS.has(t.type));
    for (;;) {
      this.skipNewlines();
      const t = this.cur;
      const nextIsColon = this.peekAt(1).type === 'SYMBOL' && this.peekAt(1).value === ':';
      const forgotColon = ['COLORS', 'MATERIAL', 'TEXTURE'].includes(t.type) && !nextIsColon;
      if (!(isKey(t) && nextIsColon) && !forgotColon) break;
      this.next();
      if (seen.has(t.value)) this.fail(`the item \`${name}\` already has \`${t.value}\``, t);
      seen.add(t.value);
      this.expectSym(':', `after \`${t.value}\``);
      const value = this.expression();
      this.endOfLine();
      props.push({ key: t.value, value, line: t.line });
    }
    return { type: 'Item', name, props, line: tok.line };
  }

  returnStmt() {
    const tok = this.next();
    let value = null;
    const stops = ['NEWLINE', 'EOF', 'END', 'REASON'];
    if (!stops.includes(this.cur.type) && !(this.inImportant > 0 && this.isSym(')'))) value = this.expression();
    this.endOfLine();
    return { type: 'Return', value, line: tok.line };
  }

  claimStmt() {
    const tok = this.next();
    const opener = { what: 'claim', line: tok.line };
    const branches = [];
    const test = this.expression();
    this.endOfLine();
    branches.push({ test, line: tok.line, body: this.block(new Set(['END', 'REASON']), opener) });
    while (this.cur.type === 'REASON') {
      const r = this.next();
      if (this.cur.type === 'ELSE') {
        this.next();
        this.endOfLine();
        branches.push({ test: null, line: r.line, body: this.block(new Set(['END', 'REASON']), opener) });
        if (this.cur.type === 'REASON') this.fail('nothing can come after `reason else`; it must be the last branch');
        break;
      }
      const rtest = this.expression();
      this.endOfLine();
      branches.push({ test: rtest, line: r.line, body: this.block(new Set(['END', 'REASON']), opener) });
    }
    this.next(); // end
    this.endOfLine();
    return { type: 'Claim', branches, line: tok.line, y: branches.some((b) => b.body.some((x) => x.y)) };
  }

  // ----- expressions -----
  expression() { return this.orExpr(); }

  orExpr() {
    let left = this.andExpr();
    while (this.cur.type === 'OR') {
      const op = this.next();
      left = { type: 'Logic', op: 'or', left, right: this.andExpr(), line: op.line };
    }
    return left;
  }
  andExpr() {
    let left = this.notExpr();
    while (this.cur.type === 'AND') {
      const op = this.next();
      left = { type: 'Logic', op: 'and', left, right: this.notExpr(), line: op.line };
    }
    return left;
  }
  notExpr() {
    if (this.cur.type === 'NOT') {
      const op = this.next();
      return { type: 'Not', value: this.notExpr(), line: op.line };
    }
    return this.comparison();
  }

  binary(next, ops) {
    let left = next.call(this);
    while (this.cur.type === 'SYMBOL' && ops.includes(this.cur.value)) {
      const op = this.next();
      const right = next.call(this);
      left = { type: 'Binary', op: op.value, left, right, line: op.line };
    }
    return left;
  }
  comparison() { return this.binary(this.additive, COMPARE); }
  additive() { return this.binary(this.multiplicative, ['+', '-']); }
  multiplicative() { return this.binary(this.unary, ['*', '/', '%']); }

  unary() {
    if (this.isSym('-')) {
      const op = this.next();
      return { type: 'Neg', value: this.unary(), line: op.line };
    }
    return this.postfix();
  }

  // calls f(x), members a.b, list spots a[0]
  postfix() {
    let e = this.primary();
    for (;;) {
      if (this.isSym('(')) {
        const open = this.next();
        e = { type: 'Call', callee: e, args: this.argList('to finish the call'), line: open.line };
      } else if (this.isSym('.')) {
        this.next();
        const nt = this.cur;
        if (nt.type === 'IDENT' || !NON_NAME_TYPES.has(nt.type)) {
          this.next();
          e = { type: 'Member', object: e, name: nt.value, line: nt.line };
        } else {
          this.fail(`expected a name after the dot, but found ${this.describe(nt)}`);
        }
      } else if (this.isSym('[')) {
        const open = this.next();
        const index = this.expression();
        this.expectSym(']', 'to close the list spot');
        e = { type: 'Index', object: e, index, line: open.line };
      } else {
        break;
      }
    }
    return e;
  }

  primary() {
    const tok = this.cur;
    switch (tok.type) {
      case 'NUMBER': this.next(); return { type: 'Num', value: tok.value };
      case 'STRING': this.next(); return { type: 'Str', value: tok.value };
      case 'TRUE':
      case 'FALSE': this.next(); return { type: 'Bool', value: tok.type === 'TRUE' };
      case 'NIL': this.next(); return { type: 'Nil' };
      case 'IDENT': this.next(); return { type: 'Var', name: tok.value, line: tok.line };
      case 'LIST': {
        this.next();
        this.expectSym(';', 'after List (write List;(1, 2, 3))');
        this.expectSym('(', 'after `List;`');
        return { type: 'ListLit', items: this.argList('to finish List;(...)'), line: tok.line };
      }
      default:
    }
    if (SERVICE_TOKENS.has(tok.type)) { this.next(); return { type: 'Service', name: tok.value, line: tok.line }; }
    if (this.isSym('(')) {
      this.next();
      const e = this.expression();
      this.expectSym(')', 'to close the bracket');
      return e;
    }
    if (!NON_NAME_TYPES.has(tok.type)) this.fail(`expected a value, but found the reserved word \`${tok.value}\``);
    this.fail(`expected a value, but found ${this.describe(tok)}`);
  }
}
