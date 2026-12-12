import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from '../src/index.js';

function setup() {
  const log = [], out = [], store = new Map();
  const host = {
    page: { title() {}, add: (e) => log.push(['add', e.tag, e.id]), update: (id, p, v) => log.push(['update', id, p, v]), style: (id, p, v) => log.push(['style', id, p, v]), group: (id, tag, kids) => log.push(['group', tag, kids]) },
    store: { get: (k) => store.get(k), set: (k, v) => store.set(k, v) },
  };
  const go = (code) => { const p = start(code, { out: (l) => out.push(l), host }); let r; do { r = p.next(); } while (!r.done); return p; };
  return { log, out, go, store };
}
const fails = (code, re) => { const { go } = setup(); assert.throws(() => go(code), re); };

test('input + enter + web + loaded work together', () => {
  const { go, out, log } = setup();
  const p = go('bar = input("Search")\nview = web("https://example.org")\nenter bar\n  view.go("https://example.com/" + bar.text)\nend\nloaded view\n  Write("loaded " + view.url)\nend\nWrite(view.url)');
  assert.deepEqual(out, ['https://example.org']);
  p.setProp(1, 'text', 'cats'); p.fire(1, 'enter');
  assert.deepEqual(log.at(-1), ['update', 2, 'href', 'https://example.com/cats']);
  p.fire(2, 'loaded');
  assert.equal(out.at(-1), 'loaded https://example.com/cats');
});

test('web views only open http and https', () => {
  fails('web("file:///etc/passwd")', /http:\/\/ or https:\/\//);
  fails('web("javascript:alert(1)")', /http:\/\/ or https:\/\//);
  fails('v = web("https://a.b")\nv.go("data:text/html,hi")', /http:\/\/ or https:\/\//);
  fails('v = web("https://a.b")\nv.url = "file:///x"', /http:\/\/ or https:\/\//);
});

test('back and forward move through the web view history', () => {
  const { go, log } = setup();
  go('v = web("https://a.example")\nv.go("https://b.example")\nv.go("https://c.example")\nv.back()\nv.back()\nv.forward()');
  assert.deepEqual(log.filter((l) => l[0] === 'update').map((l) => l[3]), ['https://b.example', 'https://c.example', 'https://b.example', 'https://a.example', 'https://b.example']);
});

test('row, column and box group elements and reject non-elements', () => {
  const { go, log } = setup();
  go('a = button("A")\nb = button("B")\nr = row(a, b)');
  assert.deepEqual(log.find((l) => l[0] === 'group'), ['group', 'row', [1, 2]]);
  fails('row(5)', /side by side/);
});

test('enter and loaded check what they are used on', () => {
  fails('b = button("x")\nenter b\n  Write(1)\nend', /typing box/);
  fails('b = input("x")\nloaded b\n  Write(1)\nend', /web view/);
  fails('enter 5\n  Write(1)\nend', /typing box/);
});

test('save and load keep text, numbers and lists', () => {
  const { go, out, store } = setup();
  go('save("n", 5)\nsave("l", List;(1, "a"))\nWrite(load("n"))\nWrite(load("missing", "none"))\nWrite(load("l").length())');
  assert.deepEqual(out, ['5', 'none', '2']);
  assert.equal(store.get('n'), '5');
  fails('save("x", web("https://a.b"))', /can keep text/);
  fails('save("", 1)', /between 1 and 60/);
});

test('index is a small search engine', () => {
  const { go, out } = setup();
  go('index.add("Cats", "https://cats.example/", "kittens purr")\nindex.add("Dogs", "https://dogs.example/", "puppies bark and cats chase")\nindex.add("Cats", "https://cats.example/", "kittens purr meow")\nr = index.find("cats")\neach x in r\n  Write(x.title + " " + x.url)\nend\nWrite(index.count())\nWrite(index.find("zzz").length())');
  assert.deepEqual(out, ['Cats https://cats.example/', 'Dogs https://dogs.example/', '2', '0']);
  fails('index.add("a", "ftp://x", "y")', /http:\/\/ or https:\/\//);
});

test('the new style words are checked', () => {
  const { go, log } = setup();
  go('p = page("x")\nt = text("t")\nstyle(t, "gradient", "orange hotpink")\nstyle(t, "shadow", "soft")\nstyle(t, "opacity", 0.5)\nstyle(t, "gap", 8)');
  const css = log.filter((l) => l[0] === 'style').map((l) => l[2]);
  assert.deepEqual(css, ['background', 'box-shadow', 'opacity', 'gap']);
  fails('t = text("t")\nstyle(t, "gradient", "orange")', /2 to 4 colours/);
  fails('t = text("t")\nstyle(t, "gradient", "orange url(x)")', /2 to 4 colours/);
  fails('t = text("t")\nstyle(t, "glass", "maybe")', /"on" or "off"/);
  fails('t = text("t")\nstyle(t, "opacity", 5)', /0 \(see-through\) to 1/);
});

test('the kit names are not reserved: a program can use them as its own', () => {
  const { go, out } = setup();
  go('index = 3\nbox = 4\nload = 5\nWrite(index + box + load)');
  assert.deepEqual(out, ['12']);
});
