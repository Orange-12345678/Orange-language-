import { parse } from './parser.js';
import { interpret, createInterpreter, guard } from './interpreter.js';

export { OrangeSyntaxError } from './lexer.js';
export { OrangeRuntimeError } from './interpreter.js';

// Runs Orange source code from start to finish. `out(text, level)` receives each line printed:
// level is 'log' for Write and 'warn' for warn. Wait does not really wait here.
export function run(src, opts = {}) {
  interpret(parse(src), opts);
}

// Starts a program that can pause (Wait, forever) and react to clicks (when).
// next() runs until the next pause: { done: true } or { done: false, value: { type: 'wait' | 'frame', seconds? } }.
// fire(id) runs the `when` code of the element with that id.
export function start(src, opts = {}) {
  const interp = createInterpreter(opts);
  const gen = interp.main(parse(src));
  return {
    next() {
      const r = guard(() => gen.next());
      return r.done ? { done: true } : { done: false, value: r.value };
    },
    fire(id, event) { guard(() => interp.fire(id, event)); },
    // the page changed something the program can read (what was typed in an input, a web view's title...)
    setProp(id, name, value) { const el = interp.kit.els.get(id); if (el) el.props.set(name, value); },
    hasHandlers() { return interp.handlers.size > 0; },
    // the program's own top-level names and values (Orange Studio shares a DataScript's with other scripts)
    vars() { return interp.mainEnv ? Object.fromEntries(interp.mainEnv.vars) : {}; },
  };
}

// Like start(), but really waits (used by the command line).
export async function runAsync(src, opts = {}) {
  const sleep = opts.sleep ?? ((ms) => new Promise((res) => setTimeout(res, ms)));
  const program = start(src, opts);
  for (;;) {
    const r = program.next();
    if (r.done) return;
    await sleep(r.value.type === 'wait' ? r.value.seconds * 1000 : 16);
  }
}
