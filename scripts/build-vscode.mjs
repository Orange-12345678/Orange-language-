// Builds the Orange extension for VS Code: vscode-dist/orange.vsix
// (install it in VS Code: Extensions view > ... menu > Install from VSIX...).
// Colours, hover help and suggestions all come from the language's own word lists in src/,
// so they stay right when Orange gets new words.
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { deflateRawSync, crc32 } from 'node:zlib';
import { KEYWORDS } from '../src/keywords.js';
import { KEYWORD_DOCS, MEMBER_DOCS } from '../src/docs.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root));
// VS Code wants plain numbers (1.0.0), so the -alpha part is left off here
const version = JSON.parse(read('package.json')).version.replace(/-.*/, '');

// ---- grammar (colours)
const words = Object.keys(KEYWORDS);
const groups = {
  control: ['function', 'return', 'repeat', 'each', 'in', 'stop', 'skip', 'end', 'claim', 'reason', 'else', 'forever', 'when', 'important'],
  operator: ['and', 'or', 'not'],
  constant: ['true', 'false', 'nil'],
};
const grouped = new Set(Object.values(groups).flat());
const builtins = words.filter((w) => !grouped.has(w));
const alt = (list) => `\\b(?:${list.join('|')})\\b`;
const orangePatterns = [
  { name: 'comment.line.double-slash.orange', match: '//.*$' },
  { name: 'string.quoted.double.orange', begin: '"', end: '"|$', patterns: [{ name: 'constant.character.escape.orange', match: '\\\\.' }] },
  { name: 'constant.numeric.orange', match: '\\b\\d+(?:\\.\\d+)?\\b' },
  { match: '\\b(function)\\s+([A-Za-z_][A-Za-z0-9_]*)', captures: { 1: { name: 'keyword.control.orange' }, 2: { name: 'entity.name.function.orange' } } },
  { match: '\\b(item)\\s+([A-Za-z_][A-Za-z0-9_]*)', captures: { 1: { name: 'storage.type.orange' }, 2: { name: 'entity.name.type.orange' } } },
  { name: 'keyword.control.orange', match: alt(groups.control.filter((w) => w !== 'function')) },
  { name: 'keyword.operator.word.orange', match: alt(groups.operator) },
  { name: 'constant.language.orange', match: alt(groups.constant) },
  { name: 'support.function.builtin.orange', match: alt(builtins) },
  { name: 'entity.name.function.call.orange', match: '\\b[A-Za-z_][A-Za-z0-9_]*(?=\\s*\\()' },
  { name: 'keyword.operator.orange', match: '==|!=|<=|>=|[-+*/%<>=]' },
];
const orangeGrammar = { $schema: 'https://raw.githubusercontent.com/martinring/tmlanguage/master/tmlanguage.json', name: 'Orange', scopeName: 'source.orange', patterns: orangePatterns };
// Orange+: Orange's words first, then everything Python (VS Code's built-in Python colours)
const plusGrammar = {
  name: 'Orange+', scopeName: 'source.orangeplus',
  patterns: [
    { name: 'comment.line.number-sign.orangeplus', match: '#.*$' },
    { name: 'keyword.control.orangeplus', match: alt(['claim', 'reason', 'end', 'repeat', 'each', 'forever', 'function']) },
    { name: 'support.function.builtin.orangeplus', match: alt(['Write', 'warn', 'List', 'Wait', 'Draw', 'canvas', 'key', 'mouse', 'sound', 'score', 'touching', 'textservice']) },
    { include: 'source.python' },
  ],
};

// ---- snippets (typing a word offers to fill in the rest)
const snippets = {};
for (const [word, d] of Object.entries(KEYWORD_DOCS)) {
  if (!d.snippet || !d.snippet.includes('\n')) continue; // only multi-line blocks; one-word ones come from suggestions
  snippets[word] = { prefix: word, body: d.snippet.split('\n'), description: d.summary };
}

// ---- files
const files = {
  'extension/package.json': read('vscode/package.json').toString().replace('__VERSION__', version),
  'extension/extension.js': read('vscode/extension.js'),
  'extension/docs.json': JSON.stringify({ keywords: KEYWORD_DOCS, members: MEMBER_DOCS }),
  'extension/language-configuration.json': read('vscode/language-configuration.json'),
  'extension/language-configuration-plus.json': read('vscode/language-configuration-plus.json'),
  'extension/syntaxes/orange.tmLanguage.json': JSON.stringify(orangeGrammar, null, 1),
  'extension/syntaxes/orangeplus.tmLanguage.json': JSON.stringify(plusGrammar, null, 1),
  'extension/snippets/orange.json': JSON.stringify(snippets, null, 1),
  'extension/icon.png': read('vscode/icon.png'),
  'extension/README.md': read('vscode/README.md'),
  'extension/LICENSE.txt': 'MIT License\n\nCopyright (c) the Orange team\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.\n',
  'extension.vsixmanifest': `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="orange" Version="${version}" Publisher="orange-lang"/>
    <DisplayName>Orange</DisplayName>
    <Description xml:space="preserve">Orange and Orange+ for VS Code: colours, help when you hover, suggestions, and a Run button.</Description>
    <Tags>orange,orangeplus,beginner,education,__ext_orange,__ext_orangeplus</Tags>
    <Categories>Programming Languages,Snippets</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="^1.75.0"/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value=""/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value=""/>
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace"/>
      <Property Id="Microsoft.VisualStudio.Services.Links.Source" Value="https://github.com/Orange-12345678/Orange-language-"/>
    </Properties>
    <License>extension/LICENSE.txt</License>
    <Icon>extension/icon.png</Icon>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code"/>
  </Installation>
  <Dependencies/>
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true"/>
    <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/icon.png" Addressable="true"/>
  </Assets>
</PackageManifest>
`,
  '[Content_Types].xml': '<?xml version="1.0" encoding="utf-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension=".json" ContentType="application/json"/><Default Extension=".js" ContentType="application/javascript"/><Default Extension=".md" ContentType="text/markdown"/><Default Extension=".txt" ContentType="text/plain"/><Default Extension=".png" ContentType="image/png"/><Default Extension=".vsixmanifest" ContentType="text/xml"/><Default Extension=".xml" ContentType="text/xml"/></Types>\n',
};

// ---- a small ZIP writer (a .vsix file is a ZIP)
function zip(entries) {
  const parts = [], central = [];
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const [name, content] of entries) {
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content);
    const packed = deflateRawSync(data, { level: 9 });
    const n = Buffer.from(name), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8); local.writeUInt16LE(dosTime, 10); local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(packed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
    parts.push(local, n, packed);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10); c.writeUInt16LE(dosTime, 12); c.writeUInt16LE(dosDate, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(packed.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + packed.length;
  }
  const size = central.reduce((s, b) => s + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

const out = new URL('vscode-dist/', root);
mkdirSync(out, { recursive: true });
const order = ['extension.vsixmanifest', '[Content_Types].xml', ...Object.keys(files).filter((f) => f.startsWith('extension/'))];
writeFileSync(new URL('orange.vsix', out), zip(order.map((f) => [f, files[f]])));
// also the unpacked extension, for testing
for (const f of Object.keys(files).filter((f) => f.startsWith('extension/'))) {
  const dest = new URL(f.replace(/^extension\//, 'unpacked/'), out);
  mkdirSync(new URL('./', dest), { recursive: true });
  writeFileSync(dest, files[f]);
}
console.log(`wrote vscode-dist/orange.vsix (Orange ${version} for VS Code, ${Math.round(statSync(new URL('orange.vsix', out)).size / 1024)} KB)`);
