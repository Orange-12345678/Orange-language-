// Builds Orange Studio into one page: app/dist/index.html.
// The desktop app (desktop/) shows that page; the website serves it at /studio/.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { buildEngine } from '../playground/build.js';

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), 'utf8');
const version = JSON.parse(read('../package.json')).version;
const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const safe = (s) => JSON.stringify(s).replace(/</g, '\\u003c').split(LS).join('\\u2028').split(PS).join('\\u2029');
const translator = read('../src/pyorange.js').replace(/^export /gm, '');
const engine = [
  buildEngine(),
  `const orangeToPython = (() => {\n${translator}\nreturn orangeToPython;\n})();`,
  `const PYGAME_SHIM = ${safe(read('./python/pygame_shim.py'))};`,
  `const ORANGE_PRELUDE = ${safe(read('./python/orange_prelude.py'))};`,
].join('\n');
const app = read('./src/app.js').replace('__VERSION__', version) + '\n' + read('./src/tools.js');
if (/<\/script/i.test(engine + app)) throw new Error('a script contains </script');

const html = read('./src/app.html')
  .replace('/*__CSS__*/', () => read('./src/app.css'))
  .replace('/*__ENGINE__*/', () => engine)
  .replace('/*__APP__*/', () => app);
mkdirSync(here('./dist/'), { recursive: true });
writeFileSync(here('./dist/index.html'), html);
console.log(`wrote app/dist/index.html (Orange Studio ${version}, ${Math.round(html.length / 1024)} KB)`);
