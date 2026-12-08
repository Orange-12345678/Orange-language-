// Builds the website into docs/ (GitHub Pages publishes that folder):
//   docs/index.html         the download page (from website/index.html)
//   docs/learn.html         the free lessons (from website/learn.mjs and the lessons in src/)
//   docs/install.sh, install.ps1   one-line installers
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { learnPage } from './learn.mjs';

const root = new URL('../', import.meta.url);
const rawVersion = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).version;
// 1.0.0-alpha is shown as 1.0 alpha
const version = rawVersion.replace(/^(\d+)\.(\d+)\.0(?=$|-)/, '$1.$2').replace(/-([a-z]+)\.?/, ' $1 ').trim();
const docs = new URL('docs/', root);
// The website's own address, used in the install commands it shows. Leave ORANGE_SITE unset and the
// page fills in whatever address it is opened from, so the same folder works on any host or domain.
const SITE = process.env.ORANGE_SITE ? process.env.ORANGE_SITE.replace(/\/?$/, '/') : '__SITE__';
rmSync(docs, { recursive: true, force: true });
mkdirSync(docs, { recursive: true });
writeFileSync(new URL('index.html', docs), readFileSync(new URL('website/index.html', root), 'utf8').replaceAll('__VERSION__', version).replaceAll('__SITE__', SITE));
// the install scripts: curl -fsSL <site>/install.sh | sh   and   irm <site>/install.ps1 | iex
for (const f of ['install.sh', 'install.ps1']) writeFileSync(new URL(f, docs), readFileSync(new URL('website/' + f, root), 'utf8'));
// The VS Code extension, downloadable straight from the website (made by scripts/build-vscode.mjs)
await import('../scripts/build-vscode.mjs');
writeFileSync(new URL('orange.vsix', docs), readFileSync(new URL('vscode-dist/orange.vsix', root)));
// Orange Studio in the web browser (the same app; projects are saved in the browser there)
{
  const studio = new URL('studio/dist/index.html', root);
  try { mkdirSync(new URL('studio/', docs), { recursive: true }); writeFileSync(new URL('studio/index.html', docs), readFileSync(studio)); }
  catch (e) { console.warn('website: Orange Studio is not built yet (node studio/build.mjs), so docs/studio/ was left out'); }
}
// Learn Orange: the lessons, with their real output
writeFileSync(new URL('learn.html', docs), await learnPage(version));
// (Orange Studio is set aside for now; its code is still in app/ and desktop/, and website/studio/ has its web-app files.)
writeFileSync(new URL('.nojekyll', docs), '');
writeFileSync(new URL('README.md', docs), `# The Orange website

Built by \`npm run build\`; don't edit these files by hand.

- \`index.html\`: the download page (source: \`website/index.html\`)
- \`studio/index.html\`: Orange Studio in the browser (source: \`app/\`)

GitHub Pages publishes this folder (Settings > Pages > Deploy from a branch > \`main\` / \`/docs\`).
`);
console.log(`wrote docs/ (Orange ${version}: download page and lessons)`);
