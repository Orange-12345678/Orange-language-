import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { orangeToPython } from '../src/pyorange.js';

const studio = new URL('../app/python', import.meta.url).pathname;
const harness = new URL('./py_harness.py', import.meta.url).pathname;

// Translate, then run with real Python the way the studio does (wait() -> await orangeWait()).
function py(src, keys = '', stopAfter = 0, frozenLimit = null) {
  const t = orangeToPython(src);
  assert.deepEqual(t.errors, [], JSON.stringify(t.errors));
  const code = t.code;
  const args = [harness, studio, keys, String(stopAfter)];
  if (frozenLimit !== null) args.push(String(frozenLimit));
  const r = spawnSync('python3', args, { input: code, encoding: 'utf8', timeout: 20000 });
  const lines = r.stdout.trim().split('\n');
  const calls = JSON.parse(lines.pop().slice(6));
  const err = lines.find((l) => l.startsWith('ERROR:'));
  return { out: lines.filter((l) => !l.startsWith('ERROR:')), calls, err, code, stderr: r.stderr };
}

test('Orange keywords run as Python', () => {
  const r = py(`// a comment
bot_name = bob
Write("Hi", bot_name, 3, 2.5, true, nil)
repeat(2)
  Write("loop")
end
n = 0
repeat(n < 3)
  n = n + 1
end
Write(n)
claim n > 5
  Write("big")
reason n == 3
  Write("three")
reason else
  Write("other")
end
function double(x)
  return x * 2
end
Write(double(21))
fruits = List;("apple", "pear")
fruits.add("plum")
each f in fruits
  claim f == "pear"
    skip
  end
  Write(f)
end
Write(fruits, fruits.length(), fruits.contains("plum"))
item Crate
  colors: "brown"
  weight: 5
Crate.weight = Crate.weight + 1
Write(Crate.colors, Crate.weight)
Write.1("saved")
show:Write.1
warn("careful")
score.add(10)
Write(score.value, math.randomInt(4, 4), 0.1 + 0.2)`);
  assert.equal(r.err, undefined, r.err + '\n' + r.code + r.stderr);
  assert.deepEqual(r.out, ['Hi bob 3 2.5 true nil', 'loop', 'loop', '3', 'three', '42', 'apple', 'plum',
    'List;("apple", "pear", "plum") 3 true', 'brown 6', 'saved', 'WARN:careful', '10 4 0.3']);
});

test('normal Python still works, and mixes with Orange', () => {
  const r = py(`import random
class Dog:
    def __init__(self, name):
        self.name = name
    def speak(self):
        return f"{self.name} says woof // not a comment"
d = Dog("Rex")
print(d.speak())
total = 0
for i in range(5):
    claim i % 2 == 0
        total += i
    end
print(total, 7 // 2)
data = {"a": [1, 2,
              3]}
claim len(data["a"]) == 3:
    print("python-style claim")
reason else:
    print("no")
x = 0
while x < 3:
    x += 1
print(x)
repeat(2)
    if x > 1:
        print("nested python if")
end
s = """claim inside
end
text"""
print(s.count("end"))`);
  assert.equal(r.err, undefined, r.err + '\n' + r.code);
  assert.deepEqual(r.out, ['Rex says woof // not a comment', '6 3', 'python-style claim', '3', 'nested python if', 'nested python if', '1']);
});

test('Wait, canvas, Draw, key and forever', () => {
  const r = py(`canvas(200, 100)
x = 0
Wait(0.5)
forever
  claim key.down("right")
    x = x + 5
  end
  Draw.clear("black")
  Draw.rect(x, 10, 20, 20, "orange")
  Draw.text("Score " + str(x), 5, 5, "white")
end`, 'right');
  assert.equal(r.err, 'ERROR:OrangeStopped:Stopped.', r.code);
  assert.deepEqual(r.calls[0], ['canvas', 200, 100]);
  assert.deepEqual(r.calls[1], ['wait', 0.5]);
  const rects = r.calls.filter((c) => c[0] === 'draw' && c[1] === 'rect');
  assert.ok(rects.length >= 4 && rects[1][2] > rects[0][2], JSON.stringify(rects));
  assert.ok(r.calls.some((c) => c[1] === 'text' && c[8] === 'Score 5'));
});

test('touching works with items and sound is sent to the page', () => {
  const r = py(`item A
  x: 0
  y: 0
  width: 10
  height: 10
item B
  x: 5
  y: 5
  width: 10
  height: 10
Write(touching(A, B))
sound.play("coin")`);
  assert.equal(r.err, undefined, r.code);
  assert.deepEqual(r.out, ['true']);
  assert.ok(r.calls.some((c) => c[0] === 'sound' && c[1] === 'coin'));
});

test('one line in = one line out, so error line numbers match', () => {
  const src = 'repeat(2)\n  Write(1)\nend\nitem A\n  x: 1\nforever\n  stop\nend\nx = undefined_thing + 1';
  const t = orangeToPython(src);
  assert.equal(t.code.split('\n').length, src.split('\n').length);
  const r = py(src);
  assert.match(r.err, /NameError/);
});

test('translation errors are explained', () => {
  assert.match(orangeToPython('repeat(3)\n  Write(1)').errors[0].msg, /repeat has no `end`/);
  assert.equal(orangeToPython('repeat(3)\n  Write(1)').errors[0].line, 1);
  assert.match(orangeToPython('Write(1)\nend').errors[0].msg, /nothing to close/);
  assert.match(orangeToPython('reason else').errors[0].msg, /must come after a `claim`/);
  assert.match(orangeToPython('function f()\n  forever\n  end\nend').errors[0].msg, /main script/);
  assert.match(orangeToPython('go = 1\nwhen go\nend').errors[0].msg, /Orange tab/);
});

test('repeat inside a function uses a normal loop', () => {
  const r = py('function count(n)\n  total = 0\n  repeat(n)\n    total = total + 1\n  end\n  return total\nend\nWrite(count(4))');
  assert.equal(r.err, undefined, r.code);
  assert.deepEqual(r.out, ['4']);
});

test('Stop works in every kind of main-script loop', () => {
  for (const src of ['while True:\n    x = 1', 'for i in range(10**12):\n    x = i', 'repeat(true)\n  x = 1\nend', 'each i in range(10**12)\n  x = i\nend', 'import pygame\nclock = pygame.time.Clock()\nwhile True:\n    clock.tick(1000)']) {
    const r = py(src, '', 50);
    assert.equal(r.err, 'ERROR:OrangeStopped:Stopped.', src + '\n' + r.code);
  }
});

test('a frozen loop inside a function is stopped by the time limit', () => {
  const r = py('def spin():\n    while True:\n        pass\nspin()', '', 0, 0.3);
  assert.match(r.err, /OrangeTooLong:a loop inside a function ran/);
  const r2 = py('function spin()\n  repeat(true)\n  end\nend\nspin()', '', 0, 0.3);
  assert.match(r2.err, /OrangeTooLong/);
});

test('input() and Wait: awaited in the main script, pop-up inside functions', () => {
  const r = py('name = input("Name? ")\nWrite("Hi", name)\ndef ask():\n    return input("Again? ")\nWrite(ask())\nwait(1)');
  assert.equal(r.err, undefined, r.code);
  assert.deepEqual(r.out, ['Hi Ada', 'Bo']);
  assert.deepEqual(r.calls.filter((c) => c[0] !== 'draw').map((c) => c[0]), ['input', 'prompt', 'wait']);
  assert.match(orangeToPython('def f():\n    Wait(1)').errors[0].msg, /main script/);
  assert.equal(orangeToPython('x = (input("a") +\n     input("b"))').code, 'x = (await orangeInput("a") +\n     await orangeInput("b"))');
});

test('class bodies keep normal Python rules', () => {
  const r = py('class A:\n    x = 5\n    y = x\n    for k in range(2):\n        pass\nprint(A.y)\nprint([i * 2 for i in range(3)])');
  assert.equal(r.err, undefined, r.code);
  assert.deepEqual(r.out, ['5', '[0, 2, 4]']);
});

test('the orangeplus command runs a program and its imports with Python', async () => {
  const { mkdtempSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(tmpdir() + '/op-');
  writeFileSync(dir + '/main.orangeplus', 'from helper import twice\nname = input("Name? ")\neach i in range(2)\n    Write("Hi", name, twice(i))\nend\n');
  writeFileSync(dir + '/helper.orangeplus', 'function twice(n)\n    return n * 2\nend\n');
  const r = spawnSync('node', [new URL('../src/cli-plus.js', import.meta.url).pathname, 'run', dir + '/main.orangeplus'], { input: 'Ada\n', encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'Name? Hi Ada 0\nHi Ada 2\n');
  const bad = spawnSync('node', [new URL('../src/cli-plus.js', import.meta.url).pathname, 'run', dir + '/helper.orangeplus'], { encoding: 'utf8' });
  assert.equal(bad.status, 0);
  writeFileSync(dir + '/broken.orangeplus', 'repeat(2)\n    Write(1)\n');
  const broken = spawnSync('node', [new URL('../src/cli-plus.js', import.meta.url).pathname, 'run', dir + '/broken.orangeplus'], { encoding: 'utf8' });
  assert.equal(broken.status, 2);
  assert.match(broken.stderr, /line 1: This repeat has no end/);
});

test('important and functions work wherever they are written (Orange+)', () => {
  const t = orangeToPython('import math\nWrite(greet("Sam"))\nimportant;(\n  x = double(4)\n  Write(x)\n)\nfunction greet(n)\n  return "Hi " + n\nend\nfunction double(n)\n  return n * 2\nend');
  assert.deepEqual(t.errors, []);
  const py = t.code.split('\n');
  assert.ok(py.indexOf(py.find((l) => l.startsWith('def double'))) < py.findIndex((l) => l.includes('important;(')));
  assert.ok(py.findIndex((l) => l.includes('important;(')) < py.findIndex((l) => l.startsWith('Write(greet')));
  assert.equal(t.lineMap.length, py.length);
  assert.equal(t.lineMap[py.findIndex((l) => l.startsWith('Write(greet'))], 2);
});
