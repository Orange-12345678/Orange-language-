import test from 'node:test';
import assert from 'node:assert/strict';
import { answer, diagnose, explainCode, IDEAS } from '../src/assistant.js';
import { start } from '../src/index.js';

const a = (q, ctx) => answer(q, ctx);

test('assistant: every idea really runs', () => {
  const noop = () => {};
  const host = { canvas: noop, draw: noop, sound: noop, keys: { down: () => false, pressed: () => false }, mouse: () => ({ x: 0, y: 0, down: false, clicked: false }), page: { title: noop, add: noop, update: noop, style: noop } };
  for (const it of IDEAS) {
    assert.doesNotThrow(() => { const p = start(it.code, { host, out: noop }); for (let i = 0; i < 40 && !p.next().done; i++); }, it.name);
    assert.equal(diagnose(it.code), null, it.name);
  }
});

test('assistant: greetings, thanks and about', () => {
  assert.equal(a('hi').intent, 'greeting');
  assert.equal(a('thanks!').intent, 'thanks');
  assert.equal(a('what can you do?').intent, 'about');
  assert.match(a('are you an AI?').text, /do not connect to any other AI/);
});

test('assistant: explains the code line by line', () => {
  const code = 'name = "Sam"\nrepeat(3)\n  Write("Hi " + name)\nend\nitem Crate\n  colors: "red"\nclaim 1 > 2\n  Write(1)\nreason else\n  Write(2)\nend';
  const r = a('explain my code', { code });
  assert.equal(r.intent, 'explain');
  for (const bit of ['Line 1:', 'sets the variable name', 'repeats the lines below 3 times', 'closes the repeat from line 2', 'makes an item called Crate', 'gives the item a property colors', 'checks if 1 > 2', 'if none of the checks above', 'closes the claim from line 7']) assert.ok(r.text.includes(bit), bit + '\n' + r.text);
  assert.match(r.text, /no errors/);
  assert.match(a('explain my code', { code: '' }).text, /editor is empty/);
  assert.match(explainCode('x = 5 +\n'), /Line 1/);
});

test('assistant: finds and explains problems in the code', () => {
  let r = a('why is my code not working', { code: 'total = 5\nWrite(totl)' });
  assert.equal(r.intent, 'fix');
  assert.match(r.text, /line 2/);
  assert.match(r.text, /totl/);
  assert.match(r.text, /Did you mean `total`/);
  assert.match(r.text, /How to fix it/);
  r = a('fix it', { code: 'repeat(3)\n  Write("x")\n' });
  assert.match(r.text, /missing/i);
  r = a("it doesn't work", { code: 'Write("fine")' });
  assert.match(r.text, /no errors/);
  assert.match(a('fix my code', { code: '' }).text, /editor is empty/);
  r = a('what is wrong', { code: 'x = 1', problem: { title: 'Made up', message: 'boom', line: 1, excerpts: [], fixes: ['do a thing'], example: null } });
  assert.match(r.text, /Made up/);
  assert.equal(diagnose('forever\nend'), null); // forever is meant to go on
  assert.match(diagnose('repeat(true)\nend').title, /too long/);
});

test('assistant: ideas rotate and starter programs come in code fences', () => {
  const r0 = a('give me an idea', { ideas: 0 });
  const r1 = a('another idea', { ideas: 1 });
  assert.equal(r0.intent, 'idea');
  assert.notEqual(r0.text, r1.text);
  assert.ok(r0.text.includes('```orange'));
  assert.match(a('make a game').text, /touching/);
  assert.match(a('make me a bouncing ball').text, /Draw\.circle/);
  assert.match(a('write a website').text, /page\(/);
});

test('assistant: keywords and topics', () => {
  assert.match(a('what does claim do?').text, /The "if"/);
  assert.match(a('what is math.randomInt').text, /math\.randomInt\(low, high\)/);
  assert.match(a('repeat').text, /Repeats lines/);
  assert.match(a('how do I make a list?').text, /List;\(/);
  assert.equal(a('how do colors work?').intent, 'colors');
  assert.match(a('what is a hex code like #ff8800').text, /two each for red, green and blue/);
  assert.equal(a('how do I make a function').intent, 'functions');
  assert.equal(a('how do I use an item').intent, 'items');
  assert.match(a('why do I need an end?').text, /item does not need an end/);
  assert.equal(a('difference between = and ==').intent, 'equals');
  assert.match(a('can you make 3D games').text, /cannot do 3D yet/);
  assert.equal(a('how do I play a sound').intent, 'sound');
});

test('assistant: unknown questions get honest help, never nonsense', () => {
  const r = a('what is the capital of France');
  assert.equal(r.intent, 'unknown');
  assert.match(r.text, /not sure/);
  assert.match(a('').text, /Type a question/);
  assert.equal(a('claymore').intent === 'unknown' || a('claymore').intent === 'search', true);
});
