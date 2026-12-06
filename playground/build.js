import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const here = (f) => new URL(f, import.meta.url);
const strip = (s) =>
  s.replace(/^import .*;\n/gm, '').replace(/^export \{[^}]*\} from .*;\n/gm, '').replace(/^export /gm, '');

// The whole language (lexer, parser, interpreter) plus the editor helpers, as plain browser code.
export function buildEngine() {
  const files = [
    '../src/keywords.js', '../src/lexer.js', '../src/values.js', '../src/natives.js', '../src/parser.js',
    '../src/interpreter.js', '../src/index.js', '../src/colors.js', '../src/docs.js', '../src/lessons.js', '../src/help.js', '../src/assistant.js', 'pure.js',
  ];
  return files.map((f) => strip(readFileSync(here(f), 'utf8'))).join('\n');
}

const LABELS = {
  hello: 'Hello and variables',
  comments: 'Comments',
  labels: 'Write.1 and show',
  warn: 'Warnings',
  functions: 'Functions',
  repeat: 'Repeat',
  loops: 'Loops with a test',
  lists: 'Lists, each, stop, skip',
  claim: 'Claim and reason',
  logic: 'And, or, not',
  nil: 'Nil',
  scope: 'Variables in functions',
  items: 'Items',
  services: 'Services and math',
  important: 'Important first',
  wait: 'Wait',
  game: 'A small game',
  page: 'A web page',
};

export function buildPage() {
  const dir = here('../examples/');
  const examples = readdirSync(dir)
    .filter((f) => f.endsWith('.orange'))
    .map((f) => f.replace('.orange', ''))
    .sort((a, b) => Object.keys(LABELS).indexOf(a) - Object.keys(LABELS).indexOf(b))
    .map((id) => ({ id, label: LABELS[id] ?? id, code: readFileSync(new URL(id + '.orange', dir), 'utf8') }));
  const json = JSON.stringify(examples).replace(/</g, '\\u003c');
  return readFileSync(here('template.html'), 'utf8')
    .replace('/*__ENGINE__*/', () => buildEngine())
    .replace('/*__EXAMPLES__*/[]', () => json);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(here('index.html'), buildPage());
  console.log('wrote playground/index.html');
}
