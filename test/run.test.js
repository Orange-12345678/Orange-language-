import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { run, OrangeSyntaxError, OrangeRuntimeError } from '../src/index.js';

const output = (src, opts = {}) => {
  const lines = [];
  run(src, { out: (l) => lines.push(l), ...opts });
  return lines;
};

test('every example prints what its .out file says', () => {
  const dir = new URL('../examples/', import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith('.orange'));
  assert.ok(files.length >= 10);
  for (const f of files) {
    if (!existsSync(new URL(f.replace('.orange', '.out'), dir))) continue; // screen examples are tested in games.test.js
    const expected = readFileSync(new URL(f.replace('.orange', '.out'), dir), 'utf8');
    const lines = [];
    run(readFileSync(new URL(f, dir), 'utf8'), { out: (l) => lines.push(l) });
    assert.equal(lines.map((l) => l + '\n').join(''), expected, f);
  }
});

test('variables with =', () => {
  assert.deepEqual(output('orange = 5\norange = orange * 2\nWrite(orange)'), ['10']);
});

test('arithmetic, precedence, brackets, minus', () => {
  assert.deepEqual(output('Write(2 + 3 * 4, (2 + 3) * 4, -3 + 10, 7 % 3, 9 / 2)'), ['14 20 7 1 4.5']);
});

test('text joins with +, comparisons give true/false', () => {
  assert.deepEqual(output('Write("a" + "b", "n=" + 3, 1 < 2, "x" == "y")'), ['ab n=3 true false']);
});

test('function with no return gives nil', () => {
  assert.deepEqual(output('function f()\n  x = 1\nend\nWrite(f())'), ['nil']);
});

test('repeat(0) runs zero times; nested blocks work', () => {
  assert.deepEqual(output('repeat(0)\n  Write("no")\nend\nrepeat(2)\n  repeat(2)\n    Write("x")\n  end\nend'), ['x', 'x', 'x', 'x']);
});

test('deep but finite recursion works', () => {
  const src = 'function sum(n)\n  claim n == 0\n    return 0\n  reason else\n    return n + sum(n - 1)\n  end\nend\nWrite(sum(300))';
  assert.deepEqual(output(src), ['45150']);
});

const syntaxErr = (src, re) => assert.throws(() => run(src, { out() {} }), (e) => e instanceof OrangeSyntaxError && re.test(e.message), src);
const runErr = (src, re) => assert.throws(() => run(src, { out() {} }), (e) => e instanceof OrangeRuntimeError && re.test(e.message), src);

test('syntax errors are clear', () => {
  syntaxErr('function f()\n  Write("x")\n', /missing `end` for the function `f` that started on line 1/);
  syntaxErr('end', /nothing to close/);
  syntaxErr('claim 1 < 2\n  Write(1)\nreason else\n  Write(2)\nreason 1 < 3\n  Write(3)\nend', /nothing can come after `reason else`/);
  syntaxErr('function end()\nend', /reserved word/);
  syntaxErr('Write("a") Write("b")', /own line/);
  syntaxErr('5 + 5', /does nothing/);
  syntaxErr('x = ', /expected a value/);
});

test('runtime errors are clear and have line numbers', () => {
  runErr('Write(nope)', /line 1: I don't know `nope`/);
  runErr('Write(1 / 0)', /divide by zero/);
  runErr('Write(5 - "a")', /needs two numbers/);
  runErr('claim 5\n  Write(1)\nend', /true\/false answer/);
  runErr('function f(a)\nend\nf(1, 2)', /needs 1 input, but got 2/);
  runErr('repeat(2.5)\nend', /whole number/);
  runErr('return 1', /inside a function/);
  runErr('x = 3\nx()', /not a function/);
  runErr('function f()\n  f()\nend\nf()', /calling itself forever/);
});

test('the command-line runner handles much deeper recursion and sets exit codes', () => {
  const dir = mkdtempSync(tmpdir() + '/orange-');
  const cli = new URL('../src/cli.js', import.meta.url).pathname;
  const deep = dir + '/deep.orange';
  writeFileSync(deep, 'function sum(n)\n  claim n == 0\n    return 0\n  reason else\n    return n + sum(n - 1)\n  end\nend\nWrite(sum(5000))\n');
  assert.equal(execFileSync('node', [cli, 'run', deep]).toString(), '12502500\n');
  const forever = dir + '/forever.orange';
  writeFileSync(forever, 'function f()\n  f()\nend\nf()\n');
  const r = spawnSync('node', [cli, 'run', forever]);
  assert.equal(r.status, 1);
  assert.match(r.stderr.toString(), /calling itself forever/);
});

test('true, false, and, or, not', () => {
  assert.deepEqual(output('Write(true and false, true or false, not true, not (1 > 2), false or false)'), ['false true false true false']);
  assert.deepEqual(output('Write(1 < 2 and 2 < 3, 1 > 2 or 5 == 5, not 1 > 2)'), ['true true true']);
  assert.deepEqual(output('ok = true\nok = not ok\nWrite(ok)'), ['false']);
});

test('and / or stop early, so the right side is not evaluated needlessly', () => {
  const src = 'function boom()\n  Write("boom")\n  return true\nend\nWrite(false and boom())\nWrite(true or boom())\nWrite(true and boom())';
  assert.deepEqual(output(src), ['false', 'true', 'boom', 'true']);
});

test('and / or / not only accept true or false', () => {
  runErr('Write(1 and true)', /true\/false on both sides/);
  runErr('Write(false or "x")', /true\/false on both sides/);
  runErr('Write(not 5)', /`not` needs a true\/false value/);
});

test('a step limit stops runaway programs', () => {
  assert.throws(() => run('repeat(1000000)\n  x = 1\nend', { out() {}, maxSteps: 1000 }), /ran for too long/);
});

// ---------- the second batch of keywords ----------

const outputWithLevels = (src, opts = {}) => {
  const lines = [];
  run(src, { out: (text, level) => lines.push([level, text]), ...opts });
  return lines;
};

test('// comments: whole lines, end of lines, and not inside text', () => {
  assert.deepEqual(output('// hi\nWrite(1) // one\n  // indented\nWrite("a//b")'), ['1', 'a//b']);
  assert.deepEqual(output('// only a comment'), []);
});

test('Write.label saves a message and show:Write.label prints it', () => {
  assert.deepEqual(output('Write.1("saved")\nWrite("now")\nshow:Write.1\nshow:Write.1'), ['now', 'saved', 'saved']);
  assert.deepEqual(output('Write.a("x", 2)\nshow:Write.a'), ['x 2']);
  runErr('show:Write.9', /no Write\.9 yet/);
  syntaxErr('show:Write', /expected `\.`/);
  syntaxErr('show Write.1', /expected `:`/);
});

test('warn prints with the warn level, Write with the log level', () => {
  assert.deepEqual(outputWithLevels('Write("a")\nwarn("b")'), [['log', 'a'], ['warn', 'b']]);
});

test('stop and skip work in repeat and each, and only there', () => {
  assert.deepEqual(output('n = 0\nrepeat(10)\n  n = n + 1\n  claim n == 3\n    stop\n  end\nend\nWrite(n)'), ['3']);
  assert.deepEqual(output('repeat(3)\n  claim true\n    skip\n  end\n  Write("never")\nend\nWrite("done")'), ['done']);
  syntaxErr('stop', /only be used inside a repeat or each/);
  syntaxErr('repeat(2)\n  function f()\n    stop\n  end\nend', /only be used inside a repeat or each/);
});

test('repeat with a true/false test works like a while loop', () => {
  assert.deepEqual(output('n = 0\nrepeat(n < 4)\n  n = n + 2\nend\nWrite(n)'), ['4']);
  runErr('repeat("x")\nend', /whole number/);
});

test('nil', () => {
  assert.deepEqual(output('x = nil\nWrite(x, x == nil, x != nil)'), ['nil true false']);
  assert.deepEqual(output('Write(userservice.get("missing"))'), ['nil']);
});

test('List;() with spots, methods, each and equality', () => {
  assert.deepEqual(output('a = List;(1, "two", true)\nWrite(a, a[1], a.length())'), ['List;(1, "two", true) two 3']);
  assert.deepEqual(output('a = List;()\nWrite(a, a.length())'), ['List;() 0']);
  assert.deepEqual(output('a = List;(1, 2, 3)\na[0] = 9\nWrite(a.remove(1), a, a.contains(3), a.contains(5))'), ['2 List;(9, 3) true false']);
  assert.deepEqual(output('each c in "abc"\n  Write(c)\nend'), ['a', 'b', 'c']);
  assert.deepEqual(output('Write(List;(1, 2) == List;(1, 2), List;(1) == List;(2), List;(1) + List;(2))'), ['true false List;(1, 2)']);
  assert.deepEqual(output('a = List;(\n  1,\n  2\n)\nWrite(a)'), ['List;(1, 2)']);
});

test('list errors are clear', () => {
  runErr('a = List;(1, 2)\nWrite(a[2])', /spot 2 doesn't exist: the list has 2 items, numbered 0 to 1/);
  runErr('a = List;()\nWrite(a[0])', /the list is empty/);
  runErr('a = List;(1)\nWrite(a["x"])', /whole numbers/);
  runErr('Write(5[0])', /doesn't have numbered spots/);
  runErr('each x in 5\nend', /list or text/);
  runErr('a = List;(1)\na.nope()', /a list has no `nope`/);
  syntaxErr('x = List(1)', /expected `;` after List/);
});

test('math', () => {
  assert.deepEqual(output('Write(math.random())', { random: () => 0.25 }), ['0.25']);
  assert.deepEqual(output('Write(math.randomInt(1, 10))', { random: () => 0.5 }), ['6']);
  assert.deepEqual(output('Write(math.floor(2.9), math.ceil(2.1), math.abs(-3), math.sqrt(16), math.min(2, 5), math.pi > 3)'), ['2 3 3 4 2 true']);
  runErr('math.sqrt(-1)', /negative/);
  runErr('math.nope()', /math has no `nope`/);
  runErr('math.random(1)', /needs 0 inputs, but got 1/);
  runErr('math.round("x")', /needs a number/);
});

test('services store information, textservice also has text tools', () => {
  const src = 'userservice.set("lives", 3)\nuserservice.set("lives", userservice.get("lives") - 1)\nWrite(userservice.get("lives"), userservice.has("lives"), userservice.keys())\nuserservice.remove("lives")\nWrite(userservice.has("lives"))';
  assert.deepEqual(output(src), ['2 true List;("lives")', 'false']);
  assert.deepEqual(output('userservice.set("a", 1)\nWrite(networkservice.has("a"))'), ['false']);
  assert.deepEqual(output('Write(textservice.lower("ABC"), textservice.trim("  x "), textservice.contains("hello", "ell"), textservice.replace("a-b", "-", "+"))'), ['abc x true a+b']);
  runErr('userservice.set(1, 2)', /needs a text name/);
  runErr('textservice.upper(5)', /needs text/);
  runErr('userservice.name = "x"', /can't change userservice directly/);
});

test('item with colors, material, texture and other properties', () => {
  const src = 'item Rock\n  colors: "grey"\n  material: "stone"\n  texture: "rough"\n  size: 4\nRock.size = Rock.size * 2\nRock.colors = List;("grey", "white")\nWrite(Rock.size, Rock.colors, Rock.material)';
  assert.deepEqual(output(src), ['8 List;("grey", "white") stone']);
  runErr('item A\n  colors: 5', /colors needs text/);
  runErr('item A\n  material: nil', /material needs text/);
  runErr('item A\n  colors: "red"\nA.texture = 3', /texture needs text/);
  runErr('item A\n  colors: "red"\nWrite(A.speed)', /the item A has no `speed` yet \(it has: colors\)/);
  syntaxErr('item A\n  colors: "red"\n  colors: "blue"', /already has `colors`/);
  assert.deepEqual(output('item A\n  x: 1\nWrite(A.x)'), ['1']); // an item ends by itself
  assert.deepEqual(output('item A\n  x: 1\n\nitem B\n  y: 2\nWrite(A.x, B.y)'), ['1 2']);
  assert.deepEqual(output('item Empty\nWrite(1)'), ['1']);
  assert.deepEqual(output('item A\n  x: 1\nWrite(2)\nx = 3\nWrite(x)'), ['2', '3']);
  syntaxErr('item A\n  x: 1\nend', /nothing to close/);
  syntaxErr('item A\n  colors "red"', /expected `:`/);
});

test('important;( ) runs first, on any line', () => {
  assert.deepEqual(output('important;(\n  x = 1\n  Write("setup")\n)\nWrite(x)'), ['setup', '1']);
  assert.deepEqual(output('// a comment can come before it\nimportant;(x = 5)\nWrite(x)'), ['5']);
  assert.deepEqual(output('Write(1)\nimportant;(\n  x = 2\n  Write("setup")\n)\nWrite(x)'), ['setup', '1', '2']);
  assert.deepEqual(output('Write(f())\nimportant;(\n  function f()\n    return 5\n  end\n  Wait(0)\n  Write("in")\n)'), ['in', '5']);
  assert.deepEqual(output('Write(g())\nfunction g()\n  return "late"\nend'), ['late']);
  assert.deepEqual(output('important;(\n  a = 1\n)\nWrite(a)\nimportant;(\n  Write("two")\n)'), ['two', '1']);
  syntaxErr('claim true\n  important;(\n    x = 1\n  )\nend', /has to be written in the main script/);
  syntaxErr('important;(\n  important;(\n  )\n)', /inside another/);
  syntaxErr('important;(\n  forever\n    Write(1)\n  end\n)', /forever/);
  syntaxErr('important;(\n  x = 1\n', /missing `\)`/);
  syntaxErr('important(x = 1)', /expected `;`/);
  const lines = [];
  assert.throws(() => run('important;(\n  Write(missing)\n)\nWrite("never")', { out: (l) => lines.push(l) }), /important;\( \) failed, so the script did not start: I don't know `missing`/);
  assert.deepEqual(lines, []);
});

test('a wrong-case keyword gets a helpful hint', () => {
  runErr('write("x")', /did you mean the keyword `Write`\?/);
  runErr('Write(Math.pi)', /did you mean the keyword `math`\?/);
});

test('misc: member assignment targets and statements that do nothing', () => {
  syntaxErr('5 = 3', /you can only put a value/);
  syntaxErr('Crate.colors', /does nothing/);
  syntaxErr('x.1', /expected a name after the dot/);
});

test('a variable can hold any value, and one bare word is text', () => {
  assert.deepEqual(output('bot_name = bob\nWrite(bot_name)\nWrite("Hi " + bot_name)'), ['bob', 'Hi bob']);
  assert.deepEqual(output('name = "Bob Smith"\nn = 5\nok = true\nnothing = nil\nWrite(name, n, ok, nothing)'), ['Bob Smith 5 true nil']);
  assert.deepEqual(output('a = 5\nb = a\nWrite(b)'), ['5']); // an existing variable is still used as a variable
  assert.deepEqual(output('mood = happy\nclaim mood == "happy"\n  Write("yay")\nend'), ['yay']);
  assert.deepEqual(output('item Bot\n  name: bob\nBot.mood = sleepy\nWrite(Bot.name, Bot.mood)'), ['bob sleepy']);
  assert.deepEqual(output('l = List;(1)\nl[0] = cat\nWrite(l)'), ['List;("cat")']);
  runErr('Write(bob)', /I don't know `bob` yet/); // outside of = a word must still exist
  runErr('x = bob + 1', /I don't know `bob` yet/); // only a single word on its own
});
