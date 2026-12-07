// The `orange` command (src/orange-cli.js): running files, making new ones, and opening games in a window.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../src/orange-cli.js', import.meta.url));
const PLUS = fileURLToPath(new URL('../src/orangeplus-cli.js', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'orange-cli-'));
const run = (args, cli = CLI) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8', env: { ...process.env, ORANGE_NO_BROWSER: '1', NO_COLOR: '1' } });
const hasStudio = existsSync(fileURLToPath(new URL('../app/dist/index.html', import.meta.url))) || 'run npm run build first';
const hasPython = ['python3', 'python'].some((p) => !spawnSync(p, ['--version']).error);

test('orange --version', () => {
  const r = run(['--version']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^Orange \d+\.\d+\.\d+/);
});

test('orange new makes a starter file that runs', () => {
  assert.equal(run(['new', 'hello']).status, 0);
  assert.ok(existsSync(join(dir, 'hello.orange')));
  const r = run(['hello.orange']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Hello from Orange!\n(Orange is fun\n){3}/);
  assert.equal(run(['new', 'hello']).status, 73, 'never overwrites a file');
});

test('orangeplus new makes an Orange+ file', () => {
  assert.equal(run(['new', 'plushello'], PLUS).status, 0);
  assert.ok(existsSync(join(dir, 'plushello.orangeplus')));
});

test('orange run, errors and missing files', () => {
  writeFileSync(join(dir, 'bad.orange'), 'x = \n');
  const bad = run(['run', 'bad.orange']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /syntax error in bad\.orange: line 1/);
  assert.equal(run(['nope.orange']).status, 66);
  assert.equal(run(['notes.txt']).status, 64);
});

test('deep recursion works (programs get a big stack)', () => {
  writeFileSync(join(dir, 'deep.orange'), 'function f(n)\n  claim n == 0\n    return 0\n  end\n  return f(n - 1)\nend\nWrite(f(5000))\n');
  const r = run(['deep.orange']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), '0');
});

test('games open in a window with the program and its folder built in', { skip: hasStudio !== true && hasStudio }, () => {
  writeFileSync(join(dir, 'game.orange'), 'Write("starting")\ncanvas(200, 100)\nDraw.rect(1, 1, 5, 5, "red")\n');
  const r = run(['game.orange']);
  assert.equal(r.status, 0, r.stderr);
  const page = /window: (.+)/.exec(r.stdout)[1].trim();
  const html = readFileSync(page, 'utf8');
  const launch = JSON.parse(/window\.orangeLaunch = (.*?);<\/script>/.exec(html)[1]);
  assert.equal(launch.main, 'game.orange');
  assert.ok(launch.files.some((f) => f.name === 'hello.orange'), 'other .orange files come along');
  assert.ok(!launch.files.some((f) => f.name.endsWith('.orangeplus')), 'only files of the same language');
  assert.equal(run(['game.orange', '--terminal']).status, 1);
});

test('Orange+ runs with Python, and games open in a window', { skip: (!hasPython && 'no Python here') || (hasStudio !== true && hasStudio) }, () => {
  writeFileSync(join(dir, 'hi.orangeplus'), 'name = Ada\nWrite("Hi " + name)\nfor i in range(2):\n    print(i)\n');
  const r = run(['hi.orangeplus']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'Hi Ada\n0\n1\n');
  writeFileSync(join(dir, 'pg.orangeplus'), 'import pygame\nscreen = pygame.display.set_mode((100, 100))\n');
  assert.match(run(['pg.orangeplus']).stdout, /window: .*pg\.orangeplus\.html/);
});

test('friendly messages for common beginner mistakes', () => {
  const msg = (code) => { writeFileSync(join(dir, 'oops.orange'), code); return run(['oops.orange']).stderr; };
  assert.match(msg('score = 100\n'), /`score` is already an Orange word, so it can't be a variable name/);
  assert.match(msg('points = 1\nclaim points = 100\n  Write("yes")\nend\n'), /use == \(two equals signs\)/);
  assert.match(msg('x = 1\nrepeat(x = 3)\n  Write(x)\nend\n'), /use == \(two equals signs\)/);
  assert.match(msg('write("hi")\n'), /did you mean the keyword `Write`/);
  assert.match(msg('points = 1\nclaim points == 1\n  Write("yes")\n'), /missing `end` for the claim/);
});

test('files from Notepad and TextEdit: Windows line endings, BOM, curly quotes', () => {
  const out = (name, bytes) => { writeFileSync(join(dir, name), bytes); const r = run([name]); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  assert.equal(out('crlf.orange', 'x = 2\r\nclaim x == 2\r\n  Write("yes")\r\nend\r\n'), 'yes\n');
  assert.equal(out('bom.orange', '﻿Write("bom")\n'), 'bom\n');
  assert.equal(out('curly.orange', 'Write(“hello”)\n'), 'hello\n');
  assert.equal(out('inside.orange', 'Write("say “hi”")\n'), 'say “hi”\n');
});
