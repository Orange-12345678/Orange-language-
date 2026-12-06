#!/usr/bin/env node
// Orange+ in a terminal: translates the Orange keywords to Python and runs it with Python 3.
//   node src/cli-plus.js run program.orangeplus
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { orangeToPython } from './pyorange.js';

const runner = join(dirname(fileURLToPath(import.meta.url)), '..', 'app', 'python', 'cli_runner.py');
const [cmd, file] = process.argv.slice(2);
if (cmd !== 'run' || !file) {
  console.error('usage: node src/cli-plus.js run <file.orangeplus>');
  process.exit(64);
}
let src;
try { src = readFileSync(file, 'utf8'); } catch (e) { console.error(`cannot read ${file}: ${e.message}`); process.exit(66); }

const t = orangeToPython(src);
if (t.errors.length) {
  for (const e of t.errors) console.error(`${file}, line ${e.line}: ${e.msg.replace(/`/g, '')}`);
  process.exit(2);
}
// translate the other .orangeplus files in the same folder so they can be imported
const work = mkdtempSync(join(tmpdir(), 'orangeplus-'));
for (const name of readdirSync(dirname(file) || '.')) {
  if (name.endsWith('.orangeplus') && name !== basename(file)) {
    const other = orangeToPython(readFileSync(join(dirname(file), name), 'utf8'));
    writeFileSync(join(work, name.slice(0, -'.orangeplus'.length) + '.py'), other.code);
  }
}
const codeFile = join(work, '__main__.py');
writeFileSync(codeFile, t.code);
const python = process.platform === 'win32' ? 'python' : 'python3';
const r = spawnSync(python, [runner, file, codeFile], { stdio: 'inherit' });
rmSync(work, { recursive: true, force: true });
if (r.error) { console.error(`Orange+ needs Python 3 (could not start ${python}: ${r.error.message})`); process.exit(69); }
process.exit(r.status ?? 1);
