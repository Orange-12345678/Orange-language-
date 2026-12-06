import test from 'node:test';
import assert from 'node:assert/strict';
import { lex, OrangeSyntaxError } from '../src/lexer.js';

const types = (src) => lex(src).map((t) => t.type).filter((t) => t !== 'NEWLINE');

test('keywords become their own tokens, other words are identifiers', () => {
  assert.deepEqual(types('Write function repeat return end name'), [
    'WRITE', 'FUNCTION', 'REPEAT', 'RETURN', 'END', 'IDENT', 'EOF',
  ]);
});

test('keywords are case sensitive', () => {
  assert.deepEqual(types('write Write'), ['IDENT', 'WRITE', 'EOF']);
});

test('a function and a repeat block', () => {
  const src = 'function greet(name)\n  Write("Hi")\n  return 1\nend\nrepeat(3)\n  Write("x")\nend\n';
  assert.deepEqual(types(src), [
    'FUNCTION', 'IDENT', 'SYMBOL', 'IDENT', 'SYMBOL',
    'WRITE', 'SYMBOL', 'STRING', 'SYMBOL',
    'RETURN', 'NUMBER', 'END',
    'REPEAT', 'SYMBOL', 'NUMBER', 'SYMBOL',
    'WRITE', 'SYMBOL', 'STRING', 'SYMBOL', 'END', 'EOF',
  ]);
});

test('numbers, text values and escapes', () => {
  const t = lex('3.14 42 "a\\nb"');
  assert.equal(t[0].value, 3.14);
  assert.equal(t[1].value, 42);
  assert.equal(t[2].value, 'a\nb');
});

test('two-character operators', () => {
  const ops = lex('a <= b == c != d >= e').filter((t) => t.type === 'SYMBOL').map((t) => t.value);
  assert.deepEqual(ops, ['<=', '==', '!=', '>=']);
});

test('tokens remember their line and column', () => {
  const t = lex('Write\n  end');
  assert.deepEqual([t[0].line, t[0].col], [1, 1]);
  const end = t.find((x) => x.type === 'END');
  assert.deepEqual([end.line, end.col], [2, 3]);
});

test('errors say where the problem is', () => {
  assert.throws(() => lex('Write("oops'), (e) => e instanceof OrangeSyntaxError && e.line === 1 && /closing/.test(e.message));
  assert.throws(() => lex('a @ b'), /line 1, column 3/);
});
