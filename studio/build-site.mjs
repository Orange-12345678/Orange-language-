// Makes docs/: the website that GitHub Pages publishes. It is Orange Studio, which has both
// the Orange (Java tab) side and the Python side, so docs/index.html is the whole site.
import { mkdirSync, copyFileSync, writeFileSync, rmSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const site = new URL('docs/', root);
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });

copyFileSync(new URL('studio/Orange_Studio.html', root), new URL('index.html', site));
writeFileSync(new URL('.nojekyll', site), ''); // GitHub Pages: serve the files exactly as they are
writeFileSync(new URL('README.md', site), `# Orange Studio website

\`index.html\` is Orange Studio: code in Orange (the Java tab) and Python in the browser.

GitHub Pages publishes this \`docs/\` folder (Settings > Pages > Deploy from a branch > \`main\` / \`/docs\`).
Don't edit \`index.html\` by hand: change the source (\`src/\`, \`studio/\`, \`playground/\`),
run \`npm run build\`, and commit the new \`docs/\`.
`);
console.log('wrote docs/index.html (Orange Studio)');
