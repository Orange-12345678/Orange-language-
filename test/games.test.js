import test from 'node:test';
import assert from 'node:assert/strict';
import { run, start, runAsync, OrangeSyntaxError, OrangeRuntimeError } from '../src/index.js';

// A stand-in for the playground: it records everything the program asks it to do.
function mockHost() {
  const log = { draws: [], sounds: [], page: [] };
  const state = { down: new Set(), pressed: new Set(), mouse: { x: 0, y: 0, down: false, clicked: false } };
  const host = {
    canvas: (w, h) => log.draws.push({ op: 'canvas', w, h }),
    draw: (c) => log.draws.push(c),
    keys: { down: (k) => state.down.has(k), pressed: (k) => state.pressed.has(k) },
    mouse: () => state.mouse,
    sound: (c) => log.sounds.push(c),
    page: {
      title: (t) => log.page.push(['title', t]),
      add: (e) => log.page.push(['add', e]),
      update: (id, p, v) => log.page.push(['update', id, p, v]),
      style: (id, p, v) => log.page.push(['style', id, p, v]),
    },
  };
  return { host, log, state };
}

const output = (src, host) => {
  const lines = [];
  run(src, { out: (l) => lines.push(l), host });
  return lines;
};
const runErr = (src, re, host) => assert.throws(() => run(src, { out() {}, host }), (e) => e instanceof OrangeRuntimeError && re.test(e.message), src);
const syntaxErr = (src, re) => assert.throws(() => run(src, { out() {} }), (e) => e instanceof OrangeSyntaxError && re.test(e.message), src);

test('canvas and Draw send drawing commands to the screen', () => {
  const { host, log } = mockHost();
  run('canvas(400, 300)\nDraw.clear("black")\nDraw.rect(10, 20, 30, 40, "#ff8800")\nDraw.circle(50, 60, 5, "red")\nDraw.line(0, 0, 9, 9, "white")\nDraw.text("Hi " + 3, 5, 6, "yellow")', { host, out() {} });
  assert.deepEqual(log.draws, [
    { op: 'canvas', w: 400, h: 300 },
    { op: 'clear', color: 'black' },
    { op: 'rect', x: 10, y: 20, w: 30, h: 40, color: '#ff8800' },
    { op: 'circle', x: 50, y: 60, r: 5, color: 'red' },
    { op: 'line', x1: 0, y1: 0, x2: 9, y2: 9, color: 'white' },
    { op: 'text', text: 'Hi 3', x: 5, y: 6, color: 'yellow' },
  ]);
});

test('Draw checks its inputs and explains a missing screen', () => {
  const { host } = mockHost();
  runErr('Draw.rect(1, 2, 3, 4, "red; evil")', /needs a colour/, host);
  runErr('Draw.rect("a", 2, 3, 4, "red")', /needs a number for x/, host);
  runErr('Draw.circle(1, 1, -5, "red")', /negative radius/, host);
  runErr('canvas(0, 100)', /whole numbers from 1 to 2000/, host);
  runErr('canvas(5000, 100)', /whole numbers from 1 to 2000/, host);
  runErr('Draw.rect(1, 2, 3, 4)', /needs 5 inputs, but got 4/, host);
  runErr('Draw.clear("red")', /needs a screen to show on/);
  runErr('Draw.nope()', /Draw has no `nope`/, host);
});

test('Draw.item uses the colors, material and texture of an item', () => {
  const { host, log } = mockHost();
  run('item Wall\n  colors: List;("red", "#222")\n  material: "stone"\n  texture: "bricks"\nitem Plain\nDraw.item(Wall, 1, 2, 3, 4)\nDraw.item(Plain, 0, 0, 9, 9)', { host, out() {} });
  assert.deepEqual(log.draws[0], { op: 'item', x: 1, y: 2, w: 3, h: 4, colors: ['red', '#222'], material: 'stone', texture: 'bricks' });
  assert.deepEqual(log.draws[1].colors, ['gray']);
  assert.equal(log.draws[1].texture, null);
  runErr('Draw.item(5, 0, 0, 1, 1)', /needs an item to draw/, host);
  runErr('item Bad\n  colors: "no way!"\nDraw.item(Bad, 0, 0, 1, 1)', /needs a colour/, host);
});

test('Wait pauses the program and the rest runs after it', () => {
  const lines = [];
  const p = start('Write("a")\nWait(2)\nWrite("b")\nWait(0.5)\nWrite("c")', { out: (l) => lines.push(l) });
  assert.deepEqual(p.next(), { done: false, value: { type: 'wait', seconds: 2 } });
  assert.deepEqual(lines, ['a']);
  assert.deepEqual(p.next(), { done: false, value: { type: 'wait', seconds: 0.5 } });
  assert.deepEqual(p.next(), { done: true });
  assert.deepEqual(lines, ['a', 'b', 'c']);
});

test('Wait works inside repeat, each and claim in the main script', () => {
  const p = start('repeat(2)\n  Wait(1)\nend\neach c in "ab"\n  claim c == "b"\n    Wait(3)\n  end\nend', { out() {} });
  const waits = [];
  for (let r = p.next(); !r.done; r = p.next()) waits.push(r.value.seconds);
  assert.deepEqual(waits, [1, 1, 3]);
});

test('run() does not really wait, so programs with Wait still finish', () => {
  assert.deepEqual(output('Write(1)\nWait(60)\nWrite(2)'), ['1', '2']);
});

test('runAsync waits for real, using the sleep it is given', async () => {
  const slept = [];
  const lines = [];
  await runAsync('Write("x")\nWait(2)\nforever\n  stop\nend\nWrite("y")', { out: (l) => lines.push(l), sleep: async (ms) => slept.push(ms) });
  assert.deepEqual(slept, [2000]);
  assert.deepEqual(lines, ['x', 'y']);
});

test('Wait is checked', () => {
  runErr('Wait(-1)', /from 0 to 3600/);
  runErr('Wait("x")', /from 0 to 3600/);
  syntaxErr('function f()\n  Wait(1)\nend', /can only be used in the main script/);
  assert.doesNotThrow(() => run('important;(\n  Wait(0)\n)', { out() {} }));
});

test('forever runs once per frame until stop', () => {
  const lines = [];
  const p = start('n = 0\nforever\n  n = n + 1\n  claim n == 3\n    stop\n  end\nend\nWrite(n)', { out: (l) => lines.push(l) });
  assert.deepEqual(p.next(), { done: false, value: { type: 'frame' } });
  assert.deepEqual(p.next(), { done: false, value: { type: 'frame' } });
  assert.deepEqual(p.next(), { done: true });
  assert.deepEqual(lines, ['3']);
});

test('skip in forever jumps to the next frame; forever without stop is capped in run()', () => {
  assert.deepEqual(output('n = 0\nforever\n  n = n + 1\n  claim n < 3\n    skip\n  end\n  Write(n)\n  stop\nend'), ['3']);
  assert.throws(() => run('forever\nend', { out() {}, maxFrames: 50 }), /ran 50 times without a `stop`/);
});

test('a forever body that never ends is stopped by the step limit', () => {
  assert.throws(() => run('forever\n  repeat(true)\n  end\nend', { out() {}, maxSteps: 1000 }), /ran for too long/);
});

test('forever is not allowed in a function', () => {
  syntaxErr('function f()\n  forever\n  end\nend', /can only be used in the main script/);
});

test('key, mouse, touching, score and sound', () => {
  const { host, log, state } = mockHost();
  state.down.add('left');
  state.pressed.add('space');
  state.mouse = { x: 12, y: 34, down: true, clicked: false };
  assert.deepEqual(output('Write(key.down("left"), key.down("right"), key.pressed("SPACE"), mouse.x, mouse.y, mouse.down, mouse.clicked)', host), ['true false true 12 34 true false']);
  assert.deepEqual(output('Write(key.down("left"), mouse.x)'), ['false 0']);

  const src = 'item A\n  x: 0\n  y: 0\n  width: 10\n  height: 10\nitem B\n  x: 5\n  y: 5\n  width: 10\n  height: 10\nitem C\n  x: 10\n  y: 3\n  width: 5\n  height: 5\nWrite(touching(A, B), touching(A, C), touching(B, C))';
  assert.deepEqual(output(src), ['true false true']);
  runErr('item A\n  x: 0\nWrite(touching(A, A))', /needs a number property `y`/);
  runErr('Write(touching(1, 2))', /needs two items/);

  assert.deepEqual(output('score.add(10)\nscore.add(5)\nWrite(score.value)\nscore.set(2)\nWrite(score.value)\nscore.reset()\nWrite(score.value)'), ['15', '2', '0']);

  run('sound.beep(440, 0.2)\nsound.play("coin")', { host, out() {} });
  assert.deepEqual(log.sounds, [{ op: 'beep', freq: 440, seconds: 0.2 }, { op: 'play', name: 'coin' }]);
  runErr('sound.play("boom")', /doesn't know "boom"/, host);
  runErr('sound.beep(5, 1)', /between 20 and 20000/, host);
  runErr('sound.beep(440, 99)', /between 0 and 5 seconds/, host);
});

test('a page: elements are created, changed and styled', () => {
  const { host, log } = mockHost();
  run('p = page("Shop")\nheading("Welcome")\nsub = heading("Deals", 2)\nt = text("Hello")\nb = button("Buy")\nl = link("Orange", "https://example.org")\ni = image("data:image/png;base64,AAAA", "a dot")\nstyle(t, "color", "orange")\nstyle(p, "background", "#eee")\nt.text = "Hello again"\nWrite(t.text, b, sub.level)', { host, out() {} });
  const adds = log.page.filter((x) => x[0] === 'add').map((x) => x[1]);
  assert.deepEqual(adds.map((a) => a.tag), ['heading', 'heading', 'text', 'button', 'link', 'image']);
  assert.deepEqual(adds[1], { id: adds[1].id, tag: 'heading', text: 'Deals', level: 2 });
  assert.equal(new Set(adds.map((a) => a.id)).size, 6);
  assert.deepEqual(log.page[0], ['title', 'Shop']);
  const textId = adds[2].id;
  assert.deepEqual(log.page.filter((x) => x[0] === 'style'), [['style', textId, 'color', 'orange'], ['style', 'page', 'background', '#eee']]);
  assert.deepEqual(log.page.filter((x) => x[0] === 'update'), [['update', textId, 'text', 'Hello again']]);
  assert.deepEqual(output('p = page("x")\nb = button("Go")\nWrite(b, b.text)', host), ['<button "Go"> Go']);
});

test('when runs code after a click, and the program stays alive for it', () => {
  const { host, log } = mockHost();
  const lines = [];
  const src = 'count = 0\nlabel = text("Count: 0")\nplus = button("Add")\nwhen plus\n  count = count + 1\n  label.text = "Count: " + count\n  Write("clicked", count)\nend\nWrite("ready")';
  const p = start(src, { host, out: (l) => lines.push(l) });
  assert.deepEqual(p.next(), { done: true });
  assert.deepEqual(lines, ['ready']);
  assert.equal(p.hasHandlers(), true);
  const buttonId = log.page.find((x) => x[0] === 'add' && x[1].tag === 'button')[1].id;
  const labelId = log.page.find((x) => x[0] === 'add' && x[1].tag === 'text')[1].id;
  p.fire(buttonId);
  p.fire(buttonId);
  p.fire(labelId); // nothing is attached to the label
  assert.deepEqual(lines, ['ready', 'clicked 1', 'clicked 2']);
  assert.deepEqual(log.page.filter((x) => x[0] === 'update').map((x) => x[3]), ['Count: 1', 'Count: 2']);
});

test('when is checked', () => {
  const { host } = mockHost();
  runErr('when 5\nend', /when needs a button/, host);
  syntaxErr('repeat(2)\n  when x\n    stop\n  end\nend', /only be used inside a repeat or each/);
  syntaxErr('when x\n  Wait(1)\nend', /can only be used in the main script/);
  syntaxErr('when x\n  Write(1)', /missing `end` for the when/);
});

test('page content is kept safe: links, images, styles and text', () => {
  const { host, log } = mockHost();
  runErr('link("x", "javascript:alert(1)")', /must start with http/, host);
  runErr('link("x", "ftp://example.org")', /must start with http/, host);
  runErr('image("javascript:alert(1)", "x")', /image source must start with http/, host);
  runErr('b = button("x")\nstyle(b, "color", "url(http://evil)")', /isn't allowed/, host);
  runErr('b = button("x")\nstyle(b, "color", "red; background: blue")', /isn't allowed/, host);
  runErr('b = button("x")\nstyle(b, "position", "fixed")', /can't change "position"/, host);
  runErr('style(5, "color", "red")', /needs a page element/, host);
  runErr('b = button("x")\nb.href = "https://example.org"', /has no `href`/, host);
  runErr('b = button("x")\nb.text = 5', /needs text/, host);
  runErr('b = button("x")\nb.color = "red"', /has no `color` to change/, host);
  runErr('heading("x", 9)', /levels are 1, 2 or 3/, host);
  runErr('text("x")', /needs a screen to show on/);
  // text that looks like HTML is just text for the page host to show as text
  const fresh = mockHost();
  run('t = text("<b>hi</b>")', { host: fresh.host, out() {} });
  assert.equal(fresh.log.page.find((x) => x[0] === 'add')[1].text, '<b>hi</b>');
  assert.deepEqual(output('Write(link("a", "#top").href)', host), ['#top']);
});

test('performance smoke test', () => {
  const t0 = Date.now();
  run('function fib(n)\n  claim n < 2\n    return n\n  reason else\n    return fib(n - 1) + fib(n - 2)\n  end\nend\nWrite(fib(22))', { out() {}, maxDepth: 500 });
  assert.ok(Date.now() - t0 < 3000, `fib(22) took ${Date.now() - t0} ms`);
});

import { KEYWORDS } from '../src/keywords.js';
import { KEYWORD_DOCS, MEMBER_DOCS } from '../src/docs.js';
import { makeServices } from '../src/natives.js';

test('every keyword and every service member is documented, and nothing extra', () => {
  assert.deepEqual(Object.keys(KEYWORD_DOCS).sort(), Object.keys(KEYWORDS).sort());
  const services = makeServices();
  for (const [name, svc] of Object.entries(services)) {
    if (!svc.members) continue;
    assert.deepEqual(Object.keys(MEMBER_DOCS[name] || {}).sort(), Object.keys(svc.members).sort(), name);
  }
  for (const [w, d] of Object.entries(KEYWORD_DOCS)) {
    assert.ok(d.summary && d.snippet && d.example, w);
    assert.ok(d.snippet.split('$0').length <= 2, `${w} snippet has more than one cursor`);
  }
});

test('every keyword example is valid Orange', () => {
  for (const [w, d] of Object.entries(KEYWORD_DOCS)) {
    const { host } = mockHost();
    try { run(d.example, { host, out() {}, maxFrames: 5 }); }
    catch (e) {
      // examples that need things defined elsewhere may fail at run time, but never with a syntax error
      assert.ok(!(e instanceof OrangeSyntaxError), `${w}: ${e.message}`);
    }
  }
});

import { explain, closestNames } from '../src/help.js';

function explainRun(src) {
  try { run(src, { out() {} }); } catch (e) { return explain(e, src); }
  throw new Error('expected an error');
}

test('explain: syntax errors get a title, the marked line and ways to fix it', () => {
  let x = explainRun('x = 1\nrepeat(3)\n  Write(x)\n');
  assert.equal(x.kind, 'syntax');
  assert.match(x.title, /missing its `end`/);
  assert.equal(x.excerpts[0].line, 2);
  assert.match(x.excerpts[0].note, /starts here/);
  assert.ok(x.fixes.length >= 2);

  x = explainRun('Write("hi")\nend');
  assert.match(x.title, /extra `end`/);
  assert.equal(x.line, 2);
  assert.equal(x.excerpts[0].text, 'end');

  assert.match(explainRun('Write("oops)').title, /not closed/);
  assert.match(explainRun('score = 5 @').title, /character Orange does not know/);
  assert.match(explainRun('function claim()\nend').title, /already an Orange keyword/);
  assert.match(explainRun('Write("a") Write("b")').title, /Two commands/);
  assert.match(explainRun('x = ').title, /value is missing/);
  assert.match(explainRun('stop').title, /outside a loop/);
  assert.match(explainRun('function f()\n  Wait(1)\nend').title, /can not pause/);
  assert.match(explainRun('Write("a"').title, /`\)` is missing|is missing/);
  assert.match(explainRun('claim true\n  important;(\n    y = 2\n  )\nend').title, /wrong place/);
});

test('explain: runtime errors suggest names and show function shapes', () => {
  let x = explainRun('total = 5\nWrite(totl)');
  assert.equal(x.kind, 'runtime');
  assert.equal(x.line, 2);
  assert.match(x.title, /has not been created/);
  assert.ok(x.fixes[0].includes('`total`'), x.fixes[0]);

  x = explainRun('function add(a, b)\n  return a + b\nend\nWrite(add(1))');
  assert.match(x.title, /wrong number of inputs/);
  assert.ok(x.fixes[0].includes('function add(a, b)'), x.fixes[0]);

  assert.match(explainRun('Write(1 / 0)').title, /Dividing by zero/);
  assert.match(explainRun('x = 5\nclaim x\n  Write(1)\nend').title, /true\/false/);
  assert.match(explainRun('l = List;(1)\nWrite(l[3])').title, /list spot/);
  assert.match(explainRun('function f()\n  return f()\nend\nf()').title, /calling itself/);
  assert.match(explainRun('Writ("x")').title, /No function called/);
  assert.ok(explainRun('Writ("x")').fixes[0].includes('`Write`'));
  assert.match(explainRun('Write(1 - "a")').title, /number is needed/);
});

test('explain: unknown errors still give a useful fallback', () => {
  const x = explain(new Error('weird'), 'x');
  assert.equal(x.kind, 'runtime');
  assert.ok(x.fixes.length > 0);
});

import { completions, expandSnippet, nextIndent } from '../playground/pure.js';

const comp = (code, caret = code.length) => completions(code, caret);
const labels = (r) => (r ? r.items.map((i) => i.label) : null);

test('autocomplete: keywords pop up while typing a word', () => {
  assert.deepEqual(labels(comp('Wr')).slice(0, 1), ['Write']);
  assert.ok(labels(comp('re')).includes('repeat') && labels(comp('re')).includes('return') && labels(comp('re')).includes('reason'));
  assert.ok(labels(comp('fo')).includes('forever'));
  assert.equal(comp('Write'), null); // already typed in full
  assert.equal(comp('x = 5 '), null);
  assert.equal(comp(''), null);
  assert.equal(comp('x = 5x'.slice(0, 5)), null);
  assert.equal(comp('zzzz'), null);
  const r = comp('a\nclaim x\n  Wa');
  assert.deepEqual(labels(r), ['Wait', 'warn']);
});

test('autocomplete: stays quiet inside text and comments', () => {
  assert.equal(comp('Write("Wr'), null);
  assert.equal(comp('x = 1 // Wr'), null);
  assert.ok(comp('Write("a") Wr'));
  assert.ok(comp('Write("a \\" b") Wr'));
});

test('autocomplete: your own names are suggested after keywords', () => {
  const r = comp('playerSpeed = 3\nplaySound = 1\npla');
  assert.ok(labels(r).includes('playerSpeed') && labels(r).includes('playSound'));
  assert.equal(comp('total = 1\nWrite(tot').items.find((i) => i.label === 'total').kind, 'name');
  // names that only appear in text or comments are not suggested
  assert.equal(comp('x = "hello"\n// helper\nhel'), null);
});

test('autocomplete: members after a dot', () => {
  assert.ok(labels(comp('math.')).includes('randomInt'));
  assert.deepEqual(labels(comp('math.ra')), ['random', 'randomInt']);
  assert.deepEqual(labels(comp('key.')), ['down', 'pressed']);
  assert.ok(labels(comp('Draw.')).includes('rect'));
  assert.equal(comp('math.round'), null);
  assert.deepEqual(labels(comp('names = List;(1)\nnames.')), ['add', 'remove', 'length', 'contains']);
  assert.deepEqual(labels(comp('names = List;(1)\nnames.co')), ['contains']);
  assert.deepEqual(labels(comp('item Crate\n  weight: 5\n  colors: "red"\nCrate.')), ['colors', 'material', 'texture', 'weight']);
  assert.deepEqual(labels(comp('b = button("x")\nb.')), ['text', 'href', 'src', 'alt', 'placeholder']);
  assert.equal(comp('unknown.'), null);
  const r = comp('Draw.re');
  assert.equal(r.from, 5);
  assert.equal(r.items[0].insert, 'rect($0)');
  assert.equal(comp('math.').items.find((i) => i.label === 'random').insert, 'random()');
  assert.equal(comp('math.').items.find((i) => i.label === 'pi').insert, 'pi');
});

test('autocomplete: show: suggests Write', () => {
  assert.deepEqual(labels(comp('show:W')), ['Write']);
  assert.equal(comp('show:W').items[0].insert, 'Write.');
});

test('autocomplete: works in the middle of the text', () => {
  const code = 'Wr\nWrite(1)';
  assert.deepEqual(labels(completions(code, 2)), ['Write']);
});

test('expandSnippet keeps the indent and puts the cursor in the right place', () => {
  assert.deepEqual(expandSnippet('Write($0)'), { text: 'Write()', cursor: 6 });
  assert.deepEqual(expandSnippet('repeat($0)\n  \nend', '  '), { text: 'repeat()\n    \n  end', cursor: 7 });
  assert.deepEqual(expandSnippet('end'), { text: 'end', cursor: 3 });
  assert.deepEqual(expandSnippet('function $0()\n  \nend'), { text: 'function ()\n  \nend', cursor: 9 });
});

test('nextIndent indents after forever and when too', () => {
  assert.equal(nextIndent('forever'), '  ');
  assert.equal(nextIndent('  when go'), '    ');
  assert.equal(nextIndent('  Write(1)'), '  ');
});

import { readFileSync } from 'node:fs';

test('the game and page examples run on a screen', () => {
  const { host, log, state } = mockHost();
  state.down.add('right');
  const lines = [];
  const p = start(readFileSync(new URL('../examples/game.orange', import.meta.url), 'utf8'), { host, out: (l) => lines.push(l) });
  for (let i = 0; i < 20; i++) assert.equal(p.next().done, false);
  assert.ok(log.draws.some((d) => d.op === 'text' && /Score: 0/.test(d.text)));
  assert.ok(log.draws.filter((d) => d.op === 'item').length >= 40);

  const page = mockHost();
  const q = start(readFileSync(new URL('../examples/page.orange', import.meta.url), 'utf8'), { host: page.host, out() {} });
  assert.deepEqual(q.next(), { done: true });
  const btn = page.log.page.find((x) => x[0] === 'add' && x[1].tag === 'button')[1].id;
  q.fire(btn); q.fire(btn);
  assert.deepEqual(page.log.page.filter((x) => x[0] === 'update').pop().slice(2), ['text', 'Clicked 2 times']);
});

test('did-you-mean does not suggest unrelated short keywords', () => {
  assert.deepEqual(closestNames('totl', 'total = 5\nWrite(totl)'), ['total']);
  assert.equal(closestNames('Writ', 'x = 1')[0], 'Write');
});

import { LESSONS } from '../src/lessons.js';

test('every lesson is real, runnable Orange', () => {
  assert.ok(LESSONS.length >= 10);
  for (const l of LESSONS) {
    assert.ok(l.title && l.text && l.code, l.title);
    const { host } = mockHost();
    assert.doesNotThrow(() => { const p = start(l.code, { host, out() {} }); for (let i = 0; i < 20 && !p.next().done; i++); }, l.title);
  }
});

test('autocomplete: an item stops at the first line that is not name: value', () => {
  const code = 'item A\n  speed: 1\nx = 5\nhidden: 3\nA.';
  assert.deepEqual(labels(comp(code)), ['colors', 'material', 'texture', 'speed']);
});

test('colours: names, hex codes and rgb work; mistakes are explained', () => {
  const { host, log } = mockHost();
  run('Draw.clear("Orange")\nDraw.clear("#16222f")\nDraw.clear("#fff")\nDraw.clear("rgb(1, 2, 3)")', { host, out() {} });
  assert.equal(log.draws.length, 4);
  runErr('Draw.clear("bluee")', /needs a colour/, host);
  runErr('Draw.clear("#12345")', /needs a colour/, host);
  runErr('Draw.clear("#gggggg")', /needs a colour/, host);
  runErr('Draw.clear(5)', /needs a colour/, host);
  const x = explainRun2('canvas(10, 10)\nDraw.clear("bluee")');
  assert.match(x.fixes[0], /Did you mean/);
  assert.ok(x.fixes[0].includes('"blue"'), x.fixes[0]);
});

function explainRun2(src) {
  const { host } = mockHost();
  try { run(src, { out() {}, host }); } catch (e) { return explain(e, src); }
  throw new Error('expected an error');
}

test('numbers are shown the way people expect', () => {
  assert.deepEqual(output('Write(0.1 + 0.2, 1 / 3, 0 * -1, 10 / 4, 1000000 * 1000000)'), ['0.3 0.333333333333 0 2.5 1000000000000']);
});

test('pasting from a phone or web page: invisible spaces and curly quotes are fine', () => {
  assert.deepEqual(output('﻿Write(1) \nWrite​(2)'), ['1', '2']);
  assert.deepEqual(output('Write(“hi”)'), ['hi']); // curly quotes just work now
  const y = explainRun('REPEAT(2)\n  Write(1)\nend');
  assert.match(y.title, /wrong capital letters/);
  assert.match(y.fixes[0], /Line 1 starts with `REPEAT`.*`repeat`/);
});
