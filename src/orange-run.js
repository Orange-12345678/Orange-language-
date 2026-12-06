// Runs one Orange program in the terminal. Used by the `orange` command (inside a worker thread,
// so programs get a big stack). If the program needs a screen (canvas, Draw, a web page),
// it stops and answers 'window' so the command can open it in a window instead.
import { lex } from './lexer.js';
import { runAsync, OrangeSyntaxError, OrangeRuntimeError } from './index.js';

export async function runOrangeProgram({ src, file, color, tokens }) {
  if (tokens) {
    for (const t of lex(src)) if (t.type !== 'NEWLINE') console.log(`${t.line}:${t.col}\t${t.type}\t${JSON.stringify(t.value)}`);
    return 0;
  }
  let wantsScreen = false;
  const screen = () => { wantsScreen = true; throw new Error('needs a window'); };
  const host = { get canvas() { return screen(); }, get draw() { return screen(); }, get page() { return screen(); } };
  const YELLOW = '\x1b[33m', RESET = '\x1b[0m';
  const out = (text, level) => {
    if (level !== 'warn') console.log(text);
    else console.log(color ? `${YELLOW}warning: ${text}${RESET}` : `warning: ${text}`);
  };
  try {
    await runAsync(src, { out, host, maxDepth: 10000 });
    return 0;
  } catch (e) {
    if (wantsScreen) return 'window';
    if (e instanceof OrangeSyntaxError) { console.error(`syntax error in ${file}: ${e.message}`); return 2; }
    if (e instanceof OrangeRuntimeError) { console.error(`error in ${file}: ${e.message}`); return 1; }
    throw e;
  }
}
