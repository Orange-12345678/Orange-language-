// Makes the language-only downloads: orange.zip and orange-plus.zip (used by the release build).
//   node scripts/pack-languages.mjs <output folder>
import { mkdirSync, cpSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const out = resolve(process.argv[2] || 'out');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
mkdirSync(out, { recursive: true });

function pack(name, files, readme) {
  const dir = join(out, name);
  rmSync(dir, { recursive: true, force: true });
  for (const f of files) cpSync(join(root, f), join(dir, f), { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version, type: 'module', private: true }, null, 2) + '\n');
  writeFileSync(join(dir, 'README.txt'), readme);
  execFileSync('zip', ['-qr', join(out, name + '.zip'), name], { cwd: out });
  rmSync(dir, { recursive: true, force: true });
  console.log('wrote', join(out, name + '.zip'));
}

pack('orange', ['src', 'examples'], `Orange ${version}

Run an Orange program in a terminal (needs Node.js 20 or newer):

  node src/cli.js run examples/hello.orange

For games, web pages and lessons, use Orange Studio: https://orange-12345678.github.io/Orange-language-/
`);
pack('orange-plus', ['src', 'app/python'], `Orange+ ${version}

Run an Orange+ program in a terminal (needs Node.js 20 or newer and Python 3):

  node src/cli-plus.js run my-program.orangeplus

Other .orangeplus files in the same folder can be imported (from helper import something).
Games and drawing need Orange Studio: https://orange-12345678.github.io/Orange-language-/
`);
