// Copies the studio's pygame layer out of studio-base.html so the tests can run it in real Python.
import { readFileSync, writeFileSync } from 'node:fs';
const s = readFileSync(new URL('./studio-base.html', import.meta.url), 'utf8');
const a = s.indexOf('const shim=`') + 12, b = s.indexOf('`\nconst imageCache');
writeFileSync(new URL('./.shim-extract.py', import.meta.url), s.slice(a, b).replace(/\\\\/g, '\\'));
