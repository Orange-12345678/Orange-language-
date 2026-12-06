import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight, nextIndent } from '../playground/pure.js';
import { buildEngine, buildPage } from '../playground/build.js';

test('highlight colours keywords, text and numbers, and escapes HTML', () => {
  const h = highlight('Write("a<b", 42)');
  assert.match(h, /<span class="kw">Write<\/span>/);
  assert.match(h, /<span class="str">"a&lt;b"<\/span>/);
  assert.match(h, /<span class="num">42<\/span>/);
  assert.ok(!h.includes('a<b'));
});

test('highlight marks the error line and keeps empty lines', () => {
  const h = highlight('a = 1\n\nb = 2', 3);
  assert.equal((h.match(/class="l"/g) || []).length, 2);
  assert.equal((h.match(/class="l err"/g) || []).length, 1);
  assert.match(h, /&#8203;/);
});

test('highlight shows comments but not // inside text', () => {
  assert.match(highlight('Write(1) // note'), /<span class="cmt">\/\/ note<\/span>/);
  const h = highlight('Write("a//b")');
  assert.ok(!h.includes('class="cmt"'));
});

test('names that merely contain a keyword are not highlighted', () => {
  assert.ok(!highlight('ending = 1').includes('class="kw"'));
});

test('auto-indent keeps the indent and adds two spaces after a block opener', () => {
  assert.equal(nextIndent('function f(a)'), '  ');
  assert.equal(nextIndent('  claim x > 1'), '    ');
  assert.equal(nextIndent('  reason else'), '    ');
  assert.equal(nextIndent('  Write(1)'), '  ');
  assert.equal(nextIndent('each x in list'), '  ');
  assert.equal(nextIndent('item Crate'), '  ');
  assert.equal(nextIndent('important;('), '  ');
  assert.equal(nextIndent('x = 1'), '');
});

test('the bundled engine is plain browser code and runs programs', () => {
  const engine = buildEngine();
  assert.ok(!/^\s*(import|export)\b/m.test(engine));
  const api = new Function(engine + '\nreturn { run, OrangeSyntaxError, OrangeRuntimeError };')();
  const lines = [];
  api.run('function sq(n)\n  return n * n\nend\nWrite(sq(7), not false)', { out: (l) => lines.push(l) });
  assert.deepEqual(lines, ['49 true']);
  assert.throws(() => api.run('Write(x)', { out() {} }), api.OrangeRuntimeError);
});

test('the page embeds every example and the engine', () => {
  const page = buildPage();
  assert.ok(!page.includes('/*__ENGINE__*/') && !page.includes('/*__EXAMPLES__*/'));
  assert.match(page, /Hello and variables/);
  assert.match(page, /function interpret\(/);
  assert.ok(page.length < 200000);
});
