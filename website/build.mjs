// Builds the website into docs/ (GitHub Pages publishes that folder):
//   docs/index.html         the download page (from website/index.html)
//   docs/studio/index.html  Orange Studio in the browser (from app/dist/index.html)
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const version = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).version;
const docs = new URL('docs/', root);
const SITE = 'https://orange-12345678.github.io/Orange-language-/'; // where GitHub Pages publishes docs/
rmSync(docs, { recursive: true, force: true });
mkdirSync(new URL('studio/', docs), { recursive: true });
writeFileSync(new URL('index.html', docs), readFileSync(new URL('website/index.html', root), 'utf8').replaceAll('__VERSION__', version).replaceAll('__SITE__', SITE));
// the install scripts: curl -fsSL <site>/install.sh | sh   and   irm <site>/install.ps1 | iex
for (const f of ['install.sh', 'install.ps1']) writeFileSync(new URL(f, docs), readFileSync(new URL('website/' + f, root), 'utf8'));
writeFileSync(new URL('studio/index.html', docs), readFileSync(new URL('app/dist/index.html', root), 'utf8'));
writeFileSync(new URL('.nojekyll', docs), '');
writeFileSync(new URL('README.md', docs), `# The Orange website

Built by \`npm run build\`; don't edit these files by hand.

- \`index.html\`: the download page (source: \`website/index.html\`)
- \`studio/index.html\`: Orange Studio in the browser (source: \`app/\`)

GitHub Pages publishes this folder (Settings > Pages > Deploy from a branch > \`main\` / \`/docs\`).
`);
console.log(`wrote docs/ (download page and Orange Studio ${version})`);
