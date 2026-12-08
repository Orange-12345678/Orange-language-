// Builds Orange Studio into one web page: studio/dist/index.html
// (the desktop app in desktop/ shows this page; GitHub's build puts Python next to it).
//   node studio/build.mjs      (needs esbuild: npm install --no-save esbuild)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
let esbuild;
for (const from of [root + 'package.json', '/opt/npm-tools/node_modules/']) { try { esbuild = createRequire(from)('esbuild'); break; } catch (e) { /* next */ } }
if (!esbuild) { console.error('esbuild is needed: npm install --no-save esbuild'); process.exit(1); }
const version = JSON.parse(readFileSync(root + 'package.json', 'utf8')).version;
const r = await esbuild.build({
  entryPoints: [root + 'studio/src/app.js'], bundle: true, format: 'iife', target: 'es2020', write: false, minify: false,
  loader: { '.py': 'text' }, define: { 'import.meta.url': '"file:///studio/"' }, logLevel: 'warning',
});
const js = r.outputFiles[0].text.replace('__VERSION__', version).split('</script').join('<\\/script');
const css = readFileSync(root + 'studio/src/studio.css', 'utf8');
const html = readFileSync(root + 'studio/src/index.html', 'utf8').split('/*__CSS__*/').join(css).split('/*__JS__*/').join(js);
mkdirSync(root + 'studio/dist', { recursive: true });
writeFileSync(root + 'studio/dist/index.html', html);
console.log(`wrote studio/dist/index.html (Orange Studio ${version}, ${Math.round(html.length / 1024)} KB)`);
