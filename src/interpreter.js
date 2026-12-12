import { KEYWORDS } from './keywords.js';
import { isObj, isCallable, typeName, show, valuesEqual } from './values.js';
import { makeServices, makeKit, setElementProp, native } from './natives.js';

export class OrangeRuntimeError extends Error {
  constructor(message, line) {
    super(line ? `line ${line}: ${message}` : message);
    this.line = line;
    this.detail = message;
  }
}

class ReturnSignal { constructor(value) { this.value = value; } }
class StopSignal {}
class SkipSignal {}

class Env {
  constructor(parent = null) {
    this.vars = new Map();
    this.parent = parent;
  }
  has(name) {
    for (let e = this; e; e = e.parent) if (e.vars.has(name)) return true;
    return false;
  }
  get(name) {
    for (let e = this; e; e = e.parent) if (e.vars.has(name)) return e.vars.get(name);
  }
  // Updates the variable if it already exists somewhere outside, otherwise creates it here.
  assign(name, value) {
    for (let e = this; e; e = e.parent) {
      if (e.vars.has(name)) { e.vars.set(name, value); return; }
    }
    this.vars.set(name, value);
  }
  define(name, value) { this.vars.set(name, value); }
}

function listMethod(list, name, fail) {
  const spot = (i, what) => {
    if (typeof i !== 'number' || !Number.isInteger(i)) fail(`${what} needs a whole number spot like 0, but got ${typeName(i)}`);
    if (i < 0 || i >= list.length) fail(`${what}: spot ${i} doesn't exist (the list has ${list.length} item${list.length === 1 ? '' : 's'})`);
  };
  switch (name) {
    case 'add': return native('add', 1, ([x]) => { list.push(x); return null; });
    case 'remove': return native('remove', 1, ([i]) => { spot(i, 'remove'); return list.splice(i, 1)[0]; });
    case 'length': return native('length', 0, () => list.length);
    case 'contains': return native('contains', 1, ([x]) => list.some((y) => valuesEqual(x, y)));
    default: return null;
  }
}

const KEYWORD_NAMES = Object.keys(KEYWORDS);
const keywordHint = (name) => {
  const k = KEYWORD_NAMES.find((w) => w.toLowerCase() === name.toLowerCase() && w !== name);
  return k ? ` (did you mean the keyword \`${k}\`?)` : '';
};

function calleeName(c) {
  if (c.type === 'Var') return c.name;
  if (c.type === 'Member') return `${calleeName(c.object)}.${c.name}`;
  if (c.type === 'Service') return c.name;
  return 'that value';
}

const PROPS_NEEDING_TEXT = ['colors', 'material', 'texture'];

class Interpreter {
  constructor({ out, maxDepth, maxSteps, random, host, globals }) {
    this.out = out;
    this.globals = globals || null; // extra names a host gives every program (Orange Studio: find, Model)
    this.maxDepth = maxDepth;
    this.maxSteps = maxSteps;
    this.random = random;
    this.host = host;
    this.steps = 0;
    this.depth = 0;
    this.nextId = 0;
    this.labels = new Map();      // saved messages from Write.1("...")
    this.handlers = new Map();    // element id -> [{ body, env }] from `when`
    this.services = makeServices();
    this.kit = makeKit(this);       // input, row, column, box, web, save, load, index
  }

  fail(msg, line) { throw new OrangeRuntimeError(msg, line); }

  makeCtx(line) {
    return { fail: (m) => this.fail(m, line), random: this.random, host: this.host, newId: () => ++this.nextId, els: this.kit && this.kit.els };
  }

  needBool(v, op, line) {
    if (typeof v !== 'boolean') {
      this.fail(`\`${op}\` needs true/false on both sides (like x > 3 ${op} y < 9), but got ${typeName(v)}`, line);
    }
  }

  tick(line) {
    if (++this.steps > this.maxSteps) {
      this.fail('this program ran for too long (is something repeating forever?)', line);
    }
  }

  // ----- running a whole program (a generator: it can pause for Wait and forever) -----
  *main(program) {
    const env = new Env();
    this.mainEnv = env;
    if (this.globals) for (const [name, value] of Object.entries(this.globals)) env.define(name, value);
    // functions are known from the start, wherever they are written, so they can be used from the very first line
    for (const list of [program.important || [], program.body]) {
      for (const st of list) if (st.type === 'Function') env.define(st.name, { kind: 'function', name: st.name, params: st.params, body: st.body, env });
    }
    // important;( ) blocks run first, wherever they were written
    if (program.important) {
      try {
        yield* this.runBlockY(program.important, env);
      } catch (e) {
        if (e instanceof OrangeRuntimeError) {
          throw new OrangeRuntimeError(`important;( ) failed, so the script did not start: ${e.detail}`, e.line);
        }
        throw e;
      }
    }
    yield* this.runBlockY(program.body, env);
  }

  // Runs the code of a `when` after its element was clicked.
  fire(id, event = 'click') {
    this.steps = 0;
    const key = event === 'click' ? id : `${id}:${event}`;
    for (const h of this.handlers.get(key) || []) {
      const local = new Env(h.env);
      this.depth++;
      try {
        this.runBlock(h.body, local);
      } catch (sig) {
        if (!(sig instanceof ReturnSignal)) throw sig;
      } finally {
        this.depth--;
      }
    }
  }

  runBlock(stmts, env) {
    for (const s of stmts) {
      this.tick(s.line);
      this.exec(s, env);
    }
  }

  // Runs one turn of a loop. Returns true when the loop should stop.
  runLoopBody(body, env) {
    try {
      this.runBlock(body, env);
    } catch (sig) {
      if (sig instanceof StopSignal) return true;
      if (sig instanceof SkipSignal) return false;
      throw sig;
    }
    return false;
  }

  // ----- the same, for blocks that contain Wait or forever (can pause) -----
  *runBlockY(stmts, env) {
    for (const s of stmts) {
      this.tick(s.line);
      if (s.y) yield* this.execY(s, env);
      else this.exec(s, env);
    }
  }

  *loopBodyY(body, env) {
    try {
      yield* this.runBlockY(body, env);
    } catch (sig) {
      if (sig instanceof StopSignal) return true;
      if (sig instanceof SkipSignal) return false;
      throw sig;
    }
    return false;
  }

  *execY(s, env) {
    switch (s.type) {
      case 'Wait': {
        const n = this.eval(s.seconds, env);
        if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > 3600) {
          this.fail(`Wait needs a number of seconds from 0 to 3600, like Wait(1), but got ${show(n, true)}`, s.line);
        }
        this.steps = 0;
        yield { type: 'wait', seconds: n };
        return;
      }
      case 'Forever':
        for (;;) {
          this.tick(s.line);
          if (yield* this.loopBodyY(s.body, env)) break;
          this.steps = 0;
          yield { type: 'frame' };
        }
        return;
      case 'Claim':
        for (const b of s.branches) {
          if (b.test === null) { yield* this.runBlockY(b.body, env); return; }
          if (this.claimTest(b, env)) { yield* this.runBlockY(b.body, env); return; }
        }
        return;
      case 'Repeat': {
        const plan = this.repeatStart(s, env);
        if (plan.test) {
          let go = plan.go;
          while (go) {
            this.tick(s.line);
            if (yield* this.loopBodyY(s.body, env)) break;
            go = this.repeatRecheck(s, env);
          }
          return;
        }
        for (let i = 0; i < plan.n; i++) {
          this.tick(s.line);
          if (yield* this.loopBodyY(s.body, env)) break;
        }
        return;
      }
      case 'Each':
        for (const it of this.eachItems(s, env)) {
          this.tick(s.line);
          env.assign(s.name, it);
          if (yield* this.loopBodyY(s.body, env)) break;
        }
        return;
      default:
        this.fail(`internal error: ${s.type} cannot pause`, s.line);
    }
  }

  claimTest(b, env) {
    const ok = this.eval(b.test, env);
    if (typeof ok !== 'boolean') {
      this.fail(`a claim/reason needs a true/false answer (like points > 3), but got ${typeName(ok)}: ${show(ok)}`, b.line);
    }
    return ok;
  }

  repeatStart(s, env) {
    const first = this.eval(s.count, env);
    if (typeof first === 'boolean') return { test: true, go: first };
    if (typeof first !== 'number' || !Number.isInteger(first) || first < 0) {
      this.fail(`repeat needs a whole number like repeat(3) or a true/false test like repeat(x < 10), but got ${show(first)}`, s.line);
    }
    return { test: false, n: first };
  }

  repeatRecheck(s, env) {
    const go = this.eval(s.count, env);
    if (typeof go !== 'boolean') this.fail(`repeat(...) changed from a true/false test to ${typeName(go)}`, s.line);
    return go;
  }

  eachItems(s, env) {
    const coll = this.eval(s.iterable, env);
    if (Array.isArray(coll) || typeof coll === 'string') return [...coll];
    this.fail(`each needs a list or text to go through, but got ${typeName(coll)}`, s.line);
  }

  checkProp(key, v, line) {
    if (!PROPS_NEEDING_TEXT.includes(key)) return;
    const ok = typeof v === 'string' || (key === 'colors' && Array.isArray(v) && v.every((x) => typeof x === 'string'));
    if (!ok) {
      const hint = key === 'colors' ? 'text like "red" (or a list of text)' : 'text like "wood"';
      this.fail(`${key} needs ${hint}, but got ${typeName(v)}`, line);
    }
  }

  exec(s, env) {
    switch (s.type) {
      case 'Assign':
        env.assign(s.name, this.evalValue(s.value, env));
        return;
      case 'SetMember': {
        const obj = this.eval(s.object, env);
        const v = this.evalValue(s.value, env);
        if (isObj(obj) && obj.kind === 'item') {
          this.checkProp(s.name, v, s.line);
          obj.props.set(s.name, v);
          return;
        }
        if (isObj(obj) && obj.kind === 'element') {
          setElementProp(this.makeCtx(s.line), obj, s.name, v);
          return;
        }
        if (isObj(obj) && obj.kind === 'service') {
          this.fail(`you can't change ${obj.name} directly; use ${obj.name}.set("name", value)`, s.line);
        }
        this.fail(`${typeName(obj)} has no properties to change`, s.line);
        return;
      }
      case 'SetIndex': {
        const list = this.eval(s.object, env);
        const idx = this.eval(s.index, env);
        const v = this.evalValue(s.value, env);
        this.checkSpot(list, idx, s.line);
        list[idx] = v;
        return;
      }
      case 'Write': {
        const text = s.args.map((a) => show(this.eval(a, env))).join(' ');
        if (s.label !== null) this.labels.set(s.label, text);
        else this.out(text, 'log');
        return;
      }
      case 'Show':
        if (!this.labels.has(s.label)) {
          this.fail(`there is no Write.${s.label} yet; create it first with Write.${s.label}("...")`, s.line);
        }
        this.out(this.labels.get(s.label), 'log');
        return;
      case 'Warn':
        this.out(s.args.map((a) => show(this.eval(a, env))).join(' '), 'warn');
        return;
      case 'ExprStmt':
        this.eval(s.expr, env);
        return;
      case 'Function':
        env.define(s.name, { kind: 'function', name: s.name, params: s.params, body: s.body, env });
        return;
      case 'Item': {
        const props = new Map();
        for (const p of s.props) {
          const v = this.evalValue(p.value, env);
          this.checkProp(p.key, v, p.line);
          props.set(p.key, v);
        }
        env.define(s.name, { kind: 'item', name: s.name, props });
        return;
      }
      case 'When': {
        const target = this.eval(s.target, env);
        if (!isObj(target) || target.kind !== 'element') {
          this.fail(`${s.event === 'click' ? 'when' : s.event} needs a ${s.event === 'enter' ? 'typing box (input)' : s.event === 'loaded' ? 'web view (web)' : 'button, link or other page element'} like \`${s.event === 'click' ? 'when myButton' : s.event === 'enter' ? 'enter bar' : 'loaded view'}\`, but got ${typeName(target)}`, s.line);
        }
        if (s.event === 'enter' && target.tag !== 'input') this.fail('`enter` works on a typing box made with input(...), but this is a ' + target.tag, s.line);
        if (s.event === 'loaded' && target.tag !== 'web') this.fail('`loaded` works on a web view made with web(...), but this is a ' + target.tag, s.line);
        const hkey = s.event === 'click' ? target.id : `${target.id}:${s.event}`;
        if (!this.handlers.has(hkey)) this.handlers.set(hkey, []);
        this.handlers.get(hkey).push({ body: s.body, env });
        return;
      }
      case 'Return':
        if (this.depth === 0) this.fail('`return` can only be used inside a function', s.line);
        throw new ReturnSignal(s.value ? this.eval(s.value, env) : null);
      case 'Stop': throw new StopSignal();
      case 'Skip': throw new SkipSignal();
      case 'Repeat': {
        const plan = this.repeatStart(s, env);
        if (plan.test) {
          let go = plan.go;
          while (go) {
            this.tick(s.line);
            if (this.runLoopBody(s.body, env)) break;
            go = this.repeatRecheck(s, env);
          }
          return;
        }
        for (let i = 0; i < plan.n; i++) {
          this.tick(s.line);
          if (this.runLoopBody(s.body, env)) break;
        }
        return;
      }
      case 'Each':
        for (const it of this.eachItems(s, env)) {
          this.tick(s.line);
          env.assign(s.name, it);
          if (this.runLoopBody(s.body, env)) break;
        }
        return;
      case 'Claim':
        for (const b of s.branches) {
          if (b.test === null) { this.runBlock(b.body, env); return; }
          if (this.claimTest(b, env)) { this.runBlock(b.body, env); return; }
        }
        return;
      default:
        this.fail(`internal error: ${s.type} reached a place where it can't run`, s.line);
    }
  }

  checkSpot(list, idx, line) {
    if (!Array.isArray(list)) this.fail(`${typeName(list)} doesn't have numbered spots`, line);
    if (typeof idx !== 'number' || !Number.isInteger(idx)) {
      this.fail(`list spots are whole numbers like list[0], but got ${show(idx, true)}`, line);
    }
    if (idx < 0 || idx >= list.length) {
      this.fail(list.length === 0
        ? `spot ${idx} doesn't exist: the list is empty`
        : `spot ${idx} doesn't exist: the list has ${list.length} item${list.length === 1 ? '' : 's'}, numbered 0 to ${list.length - 1}`, line);
    }
  }

  getMember(obj, name, line) {
    if (Array.isArray(obj)) {
      const m = listMethod(obj, name, (msg) => this.fail(msg, line));
      if (m) return m;
      this.fail(`a list has no \`${name}\` (it has: add, remove, length, contains)`, line);
    }
    if (isObj(obj) && obj.kind === 'service') {
      if (Object.hasOwn(obj.members, name)) {
        const m = obj.members[name];
        return isObj(m) && m.kind === 'getter' ? m.get(this.makeCtx(line)) : m;
      }
      this.fail(`${obj.name} has no \`${name}\` (it has: ${Object.keys(obj.members).join(', ')})`, line);
    }
    if (isObj(obj) && obj.kind === 'item') {
      if (obj.props.has(name)) return obj.props.get(name);
      this.fail(`the item ${obj.name} has no \`${name}\` yet (it has: ${[...obj.props.keys()].join(', ') || 'nothing'})`, line);
    }
    if (isObj(obj) && obj.kind === 'element') {
      if (obj.methods && Object.hasOwn(obj.methods, name)) return obj.methods[name];
      if (obj.tag === 'web' && name === 'url') return obj.props.get('href');
      if (obj.props.has(name)) return obj.props.get(name);
      this.fail(`this ${obj.tag} has no \`${name}\` (it has: ${[...obj.props.keys()].join(', ')})`, line);
    }
    this.fail(`${typeName(obj)} has no \`${name}\``, line);
  }

  // The value on the right of `=` (or of `name:` in an item). A single word that is not a
  // variable yet is taken as text, so `bot_name = bob` means the same as `bot_name = "bob"`.
  evalValue(e, env) {
    if (e.type === 'Var' && !env.has(e.name)) return e.name;
    return this.eval(e, env);
  }

  eval(e, env) {
    switch (e.type) {
      case 'Num':
      case 'Str':
      case 'Bool':
        return e.value;
      case 'Nil': return null;
      case 'ListLit': return e.items.map((x) => this.eval(x, env));
      case 'Service': return this.services[e.name];
      case 'Var':
        if (!env.has(e.name) && Object.hasOwn(this.kit.names, e.name)) return this.kit.names[e.name];
        if (!env.has(e.name)) {
          this.fail(`I don't know \`${e.name}\` yet; create it first with ${e.name} = ...${keywordHint(e.name)}`, e.line);
        }
        return env.get(e.name);
      case 'Member': return this.getMember(this.eval(e.object, env), e.name, e.line);
      case 'Index': {
        const list = this.eval(e.object, env);
        const idx = this.eval(e.index, env);
        this.checkSpot(list, idx, e.line);
        return list[idx];
      }
      case 'Neg': {
        const v = this.eval(e.value, env);
        if (typeof v !== 'number') this.fail(`can't put a minus sign on ${typeName(v)}`, e.line);
        return -v;
      }
      case 'Not': {
        const v = this.eval(e.value, env);
        if (typeof v !== 'boolean') this.fail(`\`not\` needs a true/false value, but got ${typeName(v)}`, e.line);
        return !v;
      }
      case 'Logic': {
        const l = this.eval(e.left, env);
        this.needBool(l, e.op, e.line);
        if (e.op === 'and' && !l) return false;
        if (e.op === 'or' && l) return true;
        const r = this.eval(e.right, env);
        this.needBool(r, e.op, e.line);
        return r;
      }
      case 'Binary': return this.binary(e, env);
      case 'Call': return this.call(e, env);
      default:
        this.fail(`internal error: unknown expression ${e.type}`, e.line);
    }
  }

  binary(e, env) {
    const l = this.eval(e.left, env);
    const r = this.eval(e.right, env);
    const op = e.op;
    if (op === '==') return valuesEqual(l, r);
    if (op === '!=') return !valuesEqual(l, r);
    if (op === '+') {
      if (typeof l === 'number' && typeof r === 'number') return l + r;
      if (typeof l === 'string' || typeof r === 'string') return show(l) + show(r);
      if (Array.isArray(l) && Array.isArray(r)) return [...l, ...r];
      this.fail(`can't add ${typeName(l)} and ${typeName(r)}`, e.line);
    }
    if (['<', '>', '<=', '>='].includes(op)) {
      const both = (t) => typeof l === t && typeof r === t;
      if (!both('number') && !both('string')) {
        this.fail(`can't compare ${typeName(l)} with ${typeName(r)} using ${op}`, e.line);
      }
      if (op === '<') return l < r;
      if (op === '>') return l > r;
      if (op === '<=') return l <= r;
      return l >= r;
    }
    if (typeof l !== 'number' || typeof r !== 'number') {
      this.fail(`\`${op}\` needs two numbers, but got ${typeName(l)} and ${typeName(r)}`, e.line);
    }
    if (op === '-') return l - r;
    if (op === '*') return l * r;
    if ((op === '/' || op === '%') && r === 0) this.fail("can't divide by zero", e.line);
    return op === '/' ? l / r : l % r;
  }

  call(e, env) {
    const name = calleeName(e.callee);
    let fn;
    if (e.callee.type === 'Var') {
      if (env.has(e.callee.name)) fn = env.get(e.callee.name);
      else if (Object.hasOwn(this.kit.names, e.callee.name)) fn = this.kit.names[e.callee.name];
      else this.fail(`I don't know a function called \`${name}\`${keywordHint(name)}`, e.line);
    } else {
      fn = this.eval(e.callee, env);
    }
    if (!isCallable(fn)) this.fail(`\`${name}\` is ${typeName(fn)}, not a function, so it can't be called`, e.line);
    const arity = fn.kind === 'native' ? fn.arity : fn.params.length;
    const [min, max] = Array.isArray(arity) ? arity : [arity, arity];
    if (e.args.length < min || e.args.length > max) {
      const want = min === max ? `${min} input${min === 1 ? '' : 's'}` : `${min} or ${max} inputs`;
      this.fail(`\`${name}\` needs ${want}, but got ${e.args.length}`, e.line);
    }
    const args = e.args.map((a) => this.eval(a, env));
    if (fn.kind === 'native') return fn.fn(args, this.makeCtx(e.line));
    if (this.depth >= this.maxDepth) {
      this.fail('too many calls inside calls (is a function calling itself forever?)', e.line);
    }
    const local = new Env(fn.env);
    fn.params.forEach((p, i) => local.define(p, args[i]));
    this.depth++;
    try {
      this.runBlock(fn.body, local);
      return null;
    } catch (sig) {
      if (sig instanceof ReturnSignal) return sig.value;
      throw sig;
    } finally {
      this.depth--;
    }
  }
}

const defaultOut = (text, level) => console.log(level === 'warn' ? `warning: ${text}` : text);

export function createInterpreter({ out = defaultOut, maxDepth = 500, maxSteps = Infinity, random = Math.random, host = {}, globals = null } = {}) {
  return new Interpreter({ out, maxDepth, maxSteps, random, host, globals });
}

// A JavaScript stack overflow means the Orange program nested too deeply.
export function guard(fn) {
  try {
    return fn();
  } catch (e) {
    if (e instanceof RangeError) throw new OrangeRuntimeError('the program nested too deeply and ran out of room');
    throw e;
  }
}

// Runs a whole program to the end without real waiting: Wait returns at once and forever runs
// up to `maxFrames` times. (The playground and the command line pause for real instead.)
export function interpret(program, opts = {}) {
  const { maxFrames = 10000 } = opts;
  const interp = createInterpreter(opts);
  const gen = interp.main(program);
  let frames = 0;
  guard(() => {
    for (;;) {
      const r = gen.next();
      if (r.done) return;
      if (r.value.type === 'frame' && ++frames > maxFrames) {
        throw new OrangeRuntimeError(`\`forever\` ran ${maxFrames} times without a \`stop\`; in the playground it keeps going until you press Stop`);
      }
    }
  });
}
