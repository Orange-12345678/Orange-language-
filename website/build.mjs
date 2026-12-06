// Builds the website into docs/ (GitHub Pages publishes that folder):
//   docs/index.html         the download page (from website/index.html)
//   docs/studio/index.html  Orange Studio in the browser (from app/dist/index.html)
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const version = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).version;
const docs = new URL('docs/', root);
// The website's own address, used in the install commands it shows. Leave ORANGE_SITE unset and the
// page fills in whatever address it is opened from, so the same folder works on any host or domain.
const SITE = process.env.ORANGE_SITE ? process.env.ORANGE_SITE.replace(/\/?$/, '/') : '__SITE__';
rmSync(docs, { recursive: true, force: true });
mkdirSync(new URL('studio/', docs), { recursive: true });
writeFileSync(new URL('index.html', docs), readFileSync(new URL('website/index.html', root), 'utf8').replaceAll('__VERSION__', version).replaceAll('__SITE__', SITE));
// the install scripts: curl -fsSL <site>/install.sh | sh   and   irm <site>/install.ps1 | iex
for (const f of ['install.sh', 'install.ps1']) writeFileSync(new URL(f, docs), readFileSync(new URL('website/' + f, root), 'utf8'));
// Orange Studio on the website is also an installable web app (no security warning, works offline)
const APP_HEAD = `<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#c84a05">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Orange Studio">`;
const studioHtml = readFileSync(new URL('app/dist/index.html', root), 'utf8');
if (!studioHtml.includes('</title>') || !studioHtml.includes('</body>')) throw new Error('app/dist/index.html is missing </title> or </body>');
writeFileSync(new URL('studio/index.html', docs), studioHtml.replace('</title>', '</title>\n' + APP_HEAD).replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="install-app.js"></script>\n</body>'));
mkdirSync(new URL('studio/icons/', docs), { recursive: true });
for (const f of ['manifest.webmanifest', 'sw.js', 'install-app.js']) writeFileSync(new URL('studio/' + f, docs), readFileSync(new URL('website/studio/' + f, root), 'utf8').replaceAll('__VERSION__', version));
for (const f of readdirSync(new URL('website/studio/icons/', root))) copyFileSync(new URL('website/studio/icons/' + f, root), new URL('studio/icons/' + f, docs));
writeFileSync(new URL('.nojekyll', docs), '');
writeFileSync(new URL('README.md', docs), `# The Orange website

Built by \`npm run build\`; don't edit these files by hand.

- \`index.html\`: the download page (source: \`website/index.html\`)
- \`studio/index.html\`: Orange Studio in the browser (source: \`app/\`)

GitHub Pages publishes this folder (Settings > Pages > Deploy from a branch > \`main\` / \`/docs\`).
`);
console.log(`wrote docs/ (download page and Orange Studio ${version})`);
