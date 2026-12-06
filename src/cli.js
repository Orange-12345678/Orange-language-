#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { Worker, isMainThread, workerData } from 'node:worker_threads';
import { lex } from './lexer.js';
import { runAsync, OrangeSyntaxError, OrangeRuntimeError } from './index.js';

async function main(args) {
  const [cmd, file] = args;
  if (!['run', 'tokens'].includes(cmd) || !file) {
    console.error('usage: node src/cli.js run <file>\n       node src/cli.js tokens <file>');
    return 64;
  }
  let src;
  try {
    src = readFileSync(file, 'utf8');
  } catch (e) {
    console.error(`cannot read ${file}: ${e.message}`);
    return 66;
  }
  try {
    if (cmd === 'tokens') {
      for (const t of lex(src)) {
        if (t.type !== 'NEWLINE') console.log(`${t.line}:${t.col}\t${t.type}\t${JSON.stringify(t.value)}`);
      }
    } else {
      const YELLOW = '\x1b[33m', RESET = '\x1b[0m';
      const out = (text, level) => {
        if (level !== 'warn') console.log(text);
        else console.log(workerData.color ? `${YELLOW}warning: ${text}${RESET}` : `warning: ${text}`);
      };
      await runAsync(src, { out, maxDepth: 10000 });
    }
    return 0;
  } catch (e) {
    if (e instanceof OrangeSyntaxError) {
      console.error(`syntax error in ${file}: ${e.message}`);
      return 2;
    }
    if (e instanceof OrangeRuntimeError) {
      console.error(`error in ${file}: ${e.message}`);
      return 1;
    }
    throw e;
  }
}

// Programs run in a worker thread so they get a big stack (deep recursion is fine).
if (isMainThread) {
  const w = new Worker(new URL(import.meta.url), {
    workerData: { args: process.argv.slice(2), color: Boolean(process.stdout.isTTY) },
    resourceLimits: { stackSizeMb: 256 },
  });
  w.on('error', (e) => { console.error(e); process.exit(1); });
  w.on('exit', (code) => process.exit(code));
} else {
  main(workerData.args).then((code) => process.exit(code), (e) => { console.error(e); process.exit(1); });
}
