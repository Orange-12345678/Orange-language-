// Packs the `orange` command into one JavaScript file, cli-dist/orange.cjs, with everything it needs
// built in (the Orange+ Python helpers, Orange Studio's page for game windows, the worker).
// GitHub's build then turns that file into a standalone program with Node's "single executable
// application" feature, so people don't need Node.js installed (see .github/workflows/release.yml).
//   needs esbuild:  npm install --no-save esbuild   then   node scripts/build-cli.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
let esbuild;
for (const from of [root + 'package.json', '/opt/npm-tools/node_modules/']) {
  try { esbuild = createRequire(from)('esbuild'); break; } catch (e) { /* try the next place */ }
}
if (!esbuild) { console.error('esbuild is needed: npm install --no-save esbuild'); process.exit(1); }

const studio = root + 'app/dist/index.html';
if (!existsSync(studio)) { console.error('Build Orange Studio first: npm run build'); process.exit(1); }
const out = root + 'cli-dist/';
mkdirSync(out, { recursive: true });
const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node20', logLevel: 'warning', define: { 'import.meta.url': '"file:///orange/"' } };

// 1. the worker thread, as text the command starts with `new Worker(code, { eval: true })`
const worker = await esbuild.build({ ...common, entryPoints: [root + 'src/orange-worker.js'], write: false });
const workerCode = worker.outputFiles[0].text;

// 2. the command, with src/cli-assets.js swapped for one that has the files built in
const read = (p) => readFileSync(root + p, 'utf8');
const version = JSON.parse(read('package.json')).version;
const assetsModule = `export const assets = ${JSON.stringify({
  version,
  python: { 'cli_runner.py': read('app/python/cli_runner.py'), 'pygame_shim.py': read('app/python/pygame_shim.py'), 'orange_prelude.py': read('app/python/orange_prelude.py') },
  worker: workerCode,
})};\nconst STUDIO = ${JSON.stringify(read('app/dist/index.html'))};\nassets.studio = () => STUDIO;\n`;
await esbuild.build({
  ...common,
  entryPoints: [root + 'src/orange-cli.js'],
  outfile: out + 'orange.cjs',
  plugins: [{
    name: 'built-in-assets',
    setup(b) {
      b.onResolve({ filter: /cli-assets\.js$/ }, () => ({ path: 'cli-assets', namespace: 'orange-assets' }));
      b.onLoad({ filter: /.*/, namespace: 'orange-assets' }, () => ({ contents: assetsModule, loader: 'js' }));
    },
  }],
});
writeFileSync(out + 'sea-config.json', JSON.stringify({ main: 'orange.cjs', output: 'orange.blob', disableExperimentalSEAWarning: true, useCodeCache: false, useSnapshot: false }, null, 2));
console.log(`wrote cli-dist/orange.cjs (Orange ${version}, ${Math.round(readFileSync(out + 'orange.cjs').length / 1024)} KB) and cli-dist/sea-config.json`);
