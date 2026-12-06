// Files the `orange` command needs. When running from this folder they are read from disk;
// the standalone `orange` program (scripts/build-cli.mjs) gets a copy of this file with them built in.
import { readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (rel) => { const u = new URL(rel, root); return existsSync(u) ? readFileSync(u, 'utf8') : null; };

export const assets = {
  version: JSON.parse(read('package.json')).version,
  python: {
    'cli_runner.py': read('app/python/cli_runner.py'),
    'pygame_shim.py': read('app/python/pygame_shim.py'),
    'orange_prelude.py': read('app/python/orange_prelude.py'),
  },
  studio: () => read('app/dist/index.html'), // Orange Studio as one web page (made by `npm run build`)
  worker: null, // null: start src/orange-worker.js from disk
};
