// Orange Browser: tabs, searching, navigation, bookmarks and history.
// Built-in pages use orange:// addresses (orange://home, orange://studio, ...). Web pages open in a frame.
'use strict';

// ---------- data: Orange keywords and lessons for searching (filled in by `npm run build`) ----------
// <orange-docs>  (made by `npm run build` from src/docs.js and src/lessons.js)
const ORANGE_DOCS = [
 {
  "word": "Write",
  "summary": "Shows a message. Write.1(\"x\") saves a message to show later.",
  "example": "Write(\"Hello\", 5)"
 },
 {
  "word": "show",
  "summary": "Shows a message you saved with Write.1(...).",
  "example": "Write.1(\"Hi\")\nshow:Write.1"
 },
 {
  "word": "warn",
  "summary": "Shows a yellow warning message.",
  "example": "warn(\"careful!\")"
 },
 {
  "word": "function",
  "summary": "Makes your own command. Close it with end.",
  "example": "function double(n)\n  return n * 2\nend\nWrite(double(4))"
 },
 {
  "word": "return",
  "summary": "Gives a value back from a function.",
  "example": "return 5"
 },
 {
  "word": "repeat",
  "summary": "Repeats lines: a number of times, or while a test is true. Close with end.",
  "example": "repeat(3)\n  Write(\"hi\")\nend"
 },
 {
  "word": "each",
  "summary": "Goes through every item of a list (or letter of text). Close with end.",
  "example": "each n in List;(1, 2, 3)\n  Write(n)\nend"
 },
 {
  "word": "in",
  "summary": "Used by each: each x in list.",
  "example": "each n in List;(1, 2)\n  Write(n)\nend"
 },
 {
  "word": "stop",
  "summary": "Leaves the repeat/each/forever you are in.",
  "example": "repeat(true)\n  stop\nend"
 },
 {
  "word": "skip",
  "summary": "Jumps to the next turn of the repeat/each/forever.",
  "example": "each n in List;(1, 2, 3)\n  claim n == 2\n    skip\n  end\n  Write(n)\nend"
 },
 {
  "word": "end",
  "summary": "Closes a function, repeat, each, claim, forever or when. (An item does not need one.)",
  "example": "repeat(2)\n  Write(\"x\")\nend"
 },
 {
  "word": "claim",
  "summary": "The \"if\": runs its lines only when the test is true. Use reason / reason else for other cases.",
  "example": "claim 5 > 3\n  Write(\"yes\")\nreason else\n  Write(\"no\")\nend"
 },
 {
  "word": "reason",
  "summary": "Another test after a claim (reason test), or the fallback (reason else).",
  "example": "claim 1 > 2\n  Write(\"a\")\nreason 2 > 1\n  Write(\"b\")\nend"
 },
 {
  "word": "else",
  "summary": "Only used right after reason: reason else.",
  "example": "claim false\n  Write(\"a\")\nreason else\n  Write(\"b\")\nend"
 },
 {
  "word": "and",
  "summary": "True when both sides are true.",
  "example": "Write(1 < 2 and 2 < 3)"
 },
 {
  "word": "or",
  "summary": "True when at least one side is true.",
  "example": "Write(1 > 2 or 2 < 3)"
 },
 {
  "word": "not",
  "summary": "Flips true to false and false to true.",
  "example": "Write(not false)"
 },
 {
  "word": "true",
  "summary": "The value for correct.",
  "example": "ok = true"
 },
 {
  "word": "false",
  "summary": "The value for wrong.",
  "example": "ok = false"
 },
 {
  "word": "nil",
  "summary": "Means no value / nothing.",
  "example": "thing = nil"
 },
 {
  "word": "List",
  "summary": "Makes a list: List;(1, 2, 3). Spots start at 0. Has add, remove, length, contains.",
  "example": "names = List;(\"a\", \"b\")\nnames.add(\"c\")\nWrite(names[0], names.length())"
 },
 {
  "word": "item",
  "summary": "Makes a thing with properties written as name: value on the lines under it. No end needed: it stops at the first line that is not name: value.",
  "example": "item Crate\n  colors: \"brown\"\n  material: \"wood\"\n\nWrite(Crate.material)"
 },
 {
  "word": "colors",
  "summary": "Item property: the colour, or a List of colours. Colours are names like \"red\", hex codes like \"#ff8800\", or \"rgb(255, 136, 0)\".",
  "example": "item A\n  colors: List;(\"red\", \"blue\")"
 },
 {
  "word": "material",
  "summary": "Item property: what the item is made of, as text.",
  "example": "item A\n  material: \"stone\""
 },
 {
  "word": "texture",
  "summary": "Item property: how the surface looks, as text.",
  "example": "item A\n  texture: \"bricks\""
 },
 {
  "word": "important",
  "summary": "important;( ... ) runs before everything else. If it fails, the script does not start. It must be first.",
  "example": "important;(\n  name = \"Orange\"\n)\nWrite(name)"
 },
 {
  "word": "math",
  "summary": "Number tools: math.random(), math.randomInt(1, 6), math.round(x), math.pi ...",
  "example": "Write(math.randomInt(1, 6))"
 },
 {
  "word": "textservice",
  "summary": "Text tools (upper, lower, split ...) and a store for text information.",
  "example": "Write(textservice.upper(\"hi\"))"
 },
 {
  "word": "networkservice",
  "summary": "A store for network information: set, get, has, remove, keys.",
  "example": "networkservice.set(\"host\", \"orange.example\")"
 },
 {
  "word": "userservice",
  "summary": "A store for information about the user: set, get, has, remove, keys.",
  "example": "userservice.set(\"name\", \"Sam\")\nWrite(userservice.get(\"name\"))"
 },
 {
  "word": "Wait",
  "summary": "Pauses the main script for some seconds.",
  "example": "Write(\"a\")\nWait(1)\nWrite(\"b\")"
 },
 {
  "word": "forever",
  "summary": "Runs its lines again and again, once per frame, until stop. Close with end.",
  "example": "n = 0\nforever\n  n = n + 1\n  claim n == 3\n    stop\n  end\nend"
 },
 {
  "word": "canvas",
  "summary": "Makes the drawing area: canvas(width, height).",
  "example": "canvas(400, 300)"
 },
 {
  "word": "Draw",
  "summary": "Draws on the canvas: clear, rect, circle, line, text, item.",
  "example": "canvas(200, 100)\nDraw.rect(10, 10, 50, 30, \"orange\")"
 },
 {
  "word": "key",
  "summary": "Keyboard: key.down(\"left\") while held, key.pressed(\"space\") the moment it is pressed.",
  "example": "claim key.down(\"left\")\n  Write(\"left\")\nend"
 },
 {
  "word": "mouse",
  "summary": "Mouse: mouse.x, mouse.y, mouse.down, mouse.clicked.",
  "example": "Write(mouse.x, mouse.y)"
 },
 {
  "word": "touching",
  "summary": "touching(a, b) is true when two items overlap. Items need x, y, width and height.",
  "example": "Write(touching(Player, Coin))"
 },
 {
  "word": "sound",
  "summary": "Sound: sound.beep(pitch, seconds) or sound.play(\"coin\").",
  "example": "sound.play(\"coin\")"
 },
 {
  "word": "score",
  "summary": "A built-in score: score.add(n), score.set(n), score.reset(), score.value.",
  "example": "score.add(10)\nWrite(score.value)"
 },
 {
  "word": "page",
  "summary": "Starts a web page with a title: page(\"My site\").",
  "example": "page(\"My site\")"
 },
 {
  "word": "heading",
  "summary": "Adds a big title: heading(\"Hi\") or heading(\"Hi\", 2) for a smaller one.",
  "example": "heading(\"Welcome\")"
 },
 {
  "word": "text",
  "summary": "Adds a paragraph: text(\"Hello\").",
  "example": "note = text(\"Hello\")"
 },
 {
  "word": "button",
  "summary": "Adds a button. Use when to react to clicks.",
  "example": "go = button(\"Go\")"
 },
 {
  "word": "link",
  "summary": "Adds a link: link(\"Words\", \"https://...\").",
  "example": "link(\"Orange\", \"https://example.org\")"
 },
 {
  "word": "image",
  "summary": "Adds a picture: image(source, \"description\"). Source must be http(s) or a data:image.",
  "example": "image(\"https://example.org/a.png\", \"a picture\")"
 },
 {
  "word": "style",
  "summary": "Changes how something looks: style(thing, \"color\", \"orange\").",
  "example": "t = text(\"Hi\")\nstyle(t, \"color\", \"orange\")"
 },
 {
  "word": "when",
  "summary": "Runs its lines each time a button or link is clicked. Close with end.",
  "example": "b = button(\"Hi\")\nwhen b\n  Write(\"clicked\")\nend"
 }
];
const ORANGE_LESSONS = [
 {
  "title": "1. Say something",
  "text": "Write shows a message in the output. Text goes inside quotes. You can show several things at once by separating them with commas.",
  "code": "Write(\"Hello, Orange!\")\nWrite(\"2 + 3 is\", 2 + 3)"
 },
 {
  "title": "2. Remember things",
  "text": "A name, an equals sign, and a value makes a variable: a box with a name that remembers something. The value can be anything: a number (12), text (\"Sam the bot\"), or true / false. One word of text can even skip the quotes: bot_name = bob. Use quotes when the text has spaces. Change a variable any time, and use + to join text.",
  "code": "bot_name = bob\ngreeting = \"Hello there\"\nage = 12\nready = true\nWrite(greeting + \", I am \" + bot_name)\nage = age + 1\nWrite(bot_name, \"is now\", age, ready)"
 },
 {
  "title": "3. Make decisions",
  "text": "claim checks something. If it is true, the lines inside run. reason checks another thing, and reason else is what happens when nothing matched. One end closes the whole group.",
  "code": "points = 85\nclaim points > 90\n  Write(\"Amazing!\")\nreason points > 70\n  Write(\"Good job\")\nreason else\n  Write(\"Keep trying\")\nend"
 },
 {
  "title": "4. Repeat things",
  "text": "repeat(3) runs the lines inside 3 times. repeat with a test, like repeat(n < 5), keeps going while the test is true. stop leaves early, skip jumps to the next turn.",
  "code": "repeat(3)\n  Write(\"hip hip hooray\")\nend\n\nn = 0\nrepeat(n < 3)\n  n = n + 1\n  Write(\"n is\", n)\nend"
 },
 {
  "title": "5. Lists",
  "text": "A list holds many values: List;(a, b, c). The first spot is 0, not 1. each goes through every value.",
  "code": "fruits = List;(\"apple\", \"pear\")\nfruits.add(\"plum\")\nWrite(fruits[0], fruits.length())\neach f in fruits\n  Write(\"I like\", f)\nend"
 },
 {
  "title": "6. Your own functions",
  "text": "A function is a command you invent. Give it inputs inside ( ), and use return to give an answer back. Always close it with end.",
  "code": "function double(n)\n  return n * 2\nend\n\nWrite(double(4))\nWrite(double(double(4)))"
 },
 {
  "title": "7. Items",
  "text": "An item is a thing with properties, written as name: value on the lines under it. It needs no end: it stops by itself at the first line that is not name: value. Read or change properties with a dot. colors, material and texture are built in, and you can add your own.",
  "code": "item Crate\n  colors: \"brown\"\n  material: \"wood\"\n  weight: 5\n\nWrite(Crate.material)\nCrate.weight = Crate.weight + 1\nWrite(Crate.weight)"
 },
 {
  "title": "8. Chance and Wait",
  "text": "math.randomInt(1, 6) rolls a die. Wait(1) pauses the script for 1 second, so things happen one after another.",
  "code": "Write(\"Rolling...\")\nWait(1)\nWrite(\"You rolled\", math.randomInt(1, 6))"
 },
 {
  "title": "9. Colors",
  "text": "A colour is text in quotes. There are three ways to write one. A name: \"orange\" (about 140 names work, see Help > Colors). A hex code: # and six characters, two each for red, green and blue, from 00 (none) to ff (full). So \"#ff8800\" is full red, some green, no blue = orange, and \"#16222f\" is a very dark blue. Or rgb(red, green, blue) with numbers 0 to 255 inside the quotes.",
  "code": "canvas(300, 100)\nDraw.clear(\"black\")\nDraw.rect(10, 10, 60, 60, \"orange\")\nDraw.rect(80, 10, 60, 60, \"#ff8800\")\nDraw.rect(150, 10, 60, 60, \"rgb(30, 144, 255)\")\nDraw.rect(220, 10, 60, 60, \"#16222f\")"
 },
 {
  "title": "10. Draw and move",
  "text": "canvas makes a drawing area. forever runs its lines again and again, once per frame, so you can move things. Hold the arrow keys (click away from the editor first).",
  "code": "canvas(300, 160)\nx = 20\nforever\n  claim key.down(\"right\")\n    x = x + 3\n  end\n  claim key.down(\"left\")\n    x = x - 3\n  end\n  Draw.clear(\"midnightblue\")\n  Draw.rect(x, 60, 40, 40, \"orange\")\nend"
 },
 {
  "title": "11. A web page",
  "text": "page, heading, text and button build a web page. when runs its lines each time a button is clicked. style changes how something looks.",
  "code": "page(\"Hello page\")\nheading(\"My page\")\nnote = text(\"Nothing yet\")\ngo = button(\"Press me\")\nstyle(note, \"color\", \"#c84a05\")\nwhen go\n  note.text = \"You pressed it!\"\nend"
 }
];
// </orange-docs>

// ---------- built-in pages ----------
const PAGES = {
  home: { title: 'New Tab' },
  studio: { title: 'Orange Studio', file: 'studio.html', about: 'Code in Orange and Python: games, files, teams.' },
  playground: { title: 'Orange Playground', file: 'playground.html', about: 'The Orange language: lessons, games, web pages.' },
  bookmarks: { title: 'Bookmarks' },
  history: { title: 'History' },
  search: { title: 'Search' },
  help: { title: 'Browser help' },
};
const HOME = 'orange://home';
const DEFAULT_BOOKMARKS = [
  { title: 'Orange Studio', url: 'orange://studio' },
  { title: 'Orange Playground', url: 'orange://playground' },
];
const STORE = { session: 'orange-browser-session', bookmarks: 'orange-browser-bookmarks', history: 'orange-browser-history' };
const MAX_HISTORY = 500;

// ---------- small helpers ----------
const $ = (id) => document.getElementById(id);
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k !== null && k !== undefined) e.append(k);
  return e;
}
function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch (e) { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full or blocked: keep working */ }
}
let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}
const isOrange = (url) => url.startsWith('orange://');
function pageOf(url) {
  const name = url.slice('orange://'.length).split(/[?#/]/)[0];
  return Object.hasOwn(PAGES, name) ? name : 'notfound';
}
function queryOf(url) {
  const i = url.indexOf('?q=');
  return i < 0 ? '' : decodeURIComponent(url.slice(i + 3));
}
function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
}

// Turns what was typed into an address: a built-in page, a website, or a search.
function resolve(text) {
  const t = text.trim();
  if (!t) return HOME;
  if (/^orange:\/\//i.test(t)) return 'orange://' + t.slice(9);
  if (/^https?:\/\//i.test(t)) {
    try { return new URL(t).href; } catch (e) { return searchUrl(t); }
  }
  if (!/\s/.test(t) && (/^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t) || /^localhost(:\d+)?([/?#].*)?$/i.test(t))) {
    try { return new URL((/^localhost/i.test(t) ? 'http://' : 'https://') + t).href; } catch (e) { /* fall through */ }
  }
  return searchUrl(t);
}
const searchUrl = (q) => 'orange://search?q=' + encodeURIComponent(q);

// ---------- bookmarks and history ----------
let bookmarks = load(STORE.bookmarks, null);
if (!Array.isArray(bookmarks)) bookmarks = DEFAULT_BOOKMARKS.slice();
let history = load(STORE.history, []);
if (!Array.isArray(history)) history = [];

const isBookmarked = (url) => bookmarks.some((b) => b.url === url);
function toggleBookmark(url, title) {
  if (isBookmarked(url)) {
    bookmarks = bookmarks.filter((b) => b.url !== url);
    toast('Bookmark removed');
  } else {
    bookmarks.push({ title: title || url, url });
    toast('Bookmarked');
  }
  save(STORE.bookmarks, bookmarks);
  renderBookmarkBar();
  updateToolbar();
  refreshPages('bookmarks');
}
function addHistory(url, title) {
  if (url === HOME) return;
  const last = history[0];
  if (last && last.url === url && Date.now() - last.time < 60000) { last.title = title; last.time = Date.now(); }
  else history.unshift({ url, title, time: Date.now() });
  if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
  save(STORE.history, history);
}
function renameHistory(url, title) {
  const h = history.find((x) => x.url === url);
  if (h && h.title !== title) { h.title = title; save(STORE.history, history); }
}

// ---------- tabs ----------
// A tab keeps its own back/forward list: { id, stack: [url], index, title, loading, view }
let tabs = [];
let active = null;
let nextId = 1;

function newTab(url = HOME, { activate = true } = {}) {
  const tab = { id: nextId++, stack: [], index: -1, title: 'New Tab', loading: false, view: el('div', { class: 'view', role: 'tabpanel' }) };
  $('views').append(tab.view);
  const at = active ? tabs.indexOf(active) + 1 : tabs.length;
  tabs.splice(at, 0, tab);
  navigate(tab, url);
  if (activate) activateTab(tab);
  else renderTabs();
  return tab;
}
function closeTab(tab) {
  const i = tabs.indexOf(tab);
  if (i < 0) return;
  tab.view.remove();
  tabs.splice(i, 1);
  if (!tabs.length) { active = null; newTab(HOME); return; }
  if (active === tab) activateTab(tabs[Math.min(i, tabs.length - 1)]);
  else { renderTabs(); saveSession(); }
}
function activateTab(tab) {
  active = tab;
  if (tab.pending) { tab.pending = false; show(tab); }
  for (const t of tabs) t.view.classList.toggle('active', t === tab);
  renderTabs();
  updateToolbar();
  saveSession();
  document.title = tab.title + ' · Orange Browser';
}
const currentUrl = (tab) => tab.stack[tab.index] || HOME;

function navigate(tab, url, { replace = false } = {}) {
  if (replace && tab.index >= 0) tab.stack[tab.index] = url;
  else { tab.stack = tab.stack.slice(0, tab.index + 1); tab.stack.push(url); tab.index = tab.stack.length - 1; }
  showOrWait(tab);
}
function go(tab, step) {
  const i = tab.index + step;
  if (i < 0 || i >= tab.stack.length) return;
  tab.index = i;
  showOrWait(tab);
}
// Background tabs load when you first look at them, so they don't slow the browser down.
function showOrWait(tab) {
  if (tab === active) { show(tab); return; }
  tab.pending = true;
  tab.title = guessTitle(currentUrl(tab));
  renderTabs();
  saveSession();
}
function guessTitle(url) {
  if (!isOrange(url)) return hostOf(url);
  const name = pageOf(url);
  return name === 'search' ? `${queryOf(url)} - Search` : (PAGES[name] ? PAGES[name].title : 'Page not found');
}

// Draws the tab's current address into its view.
function show(tab) {
  const url = currentUrl(tab);
  tab.view.textContent = '';
  if (isOrange(url)) {
    const name = pageOf(url);
    const page = PAGES[name];
    if (page && page.file) {
      tab.title = page.title;
      tab.view.append(frame(tab, page.file, false));
    } else {
      tab.title = name === 'search' ? `${queryOf(url)} - Search` : (page ? page.title : 'Page not found');
      tab.loading = false;
      tab.view.append(el('div', { class: 'page' }, renderPage(name, url, tab)));
    }
  } else {
    tab.title = hostOf(url);
    const note = el('div', { class: 'framenote' },
      'Some websites refuse to be shown inside another page. If this one stays blank, ',
      el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text: 'open it in a new browser tab' }), '.');
    tab.view.append(note, frame(tab, url, true));
  }
  if (tab === active) document.title = tab.title + ' · Orange Browser';
  if (tab.restored) tab.restored = false; else addHistory(url, tab.title);
  renderTabs();
  if (tab === active) updateToolbar();
  saveSession();
}
function frame(tab, src, web) {
  const f = el('iframe', { title: tab.title, referrerpolicy: 'no-referrer', allow: 'fullscreen; clipboard-write' });
  // websites run in a sandbox: they can't take over the browser window
  if (web) f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals');
  tab.loading = true;
  f.addEventListener('load', () => {
    tab.loading = false;
    try { // our own pages can tell us their title
      const t = f.contentDocument && f.contentDocument.title;
      if (t) { tab.title = t; renameHistory(currentUrl(tab), t); }
    } catch (e) { /* another website: its title is private */ }
    if (tab === active) document.title = tab.title + ' · Orange Browser';
    renderTabs();
  });
  f.src = src;
  return f;
}

function renderTabs() {
  const box = $('tabs');
  box.textContent = '';
  for (const t of tabs) {
    const url = currentUrl(t);
    const b = el('div', {
      class: 'tab', role: 'tab', tabindex: t === active ? '0' : '-1', 'aria-selected': String(t === active), title: t.title + '\n' + url,
      onclick: () => activateTab(t),
      onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); closeTab(t); } },
      onkeydown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activateTab(t); }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const n = tabs[(tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
          activateTab(n);
          box.querySelector('[aria-selected="true"]')?.focus();
        }
      },
    },
    el('span', { class: 'fav' + (t.loading ? ' loading' : isOrange(url) ? '' : ' web'), 'aria-hidden': 'true' }),
    el('span', { class: 'title', text: t.title }),
    el('button', { class: 'close', type: 'button', 'aria-label': 'Close tab ' + t.title, title: 'Close tab (Alt+W)', text: '×', onclick: (e) => { e.stopPropagation(); closeTab(t); } }));
    box.append(b);
  }
  box.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function updateToolbar() {
  if (!active) return;
  const url = currentUrl(active);
  const addr = $('address');
  if (document.activeElement !== addr) addr.value = url === HOME ? '' : url;
  $('back').disabled = active.index <= 0;
  $('forward').disabled = active.index >= active.stack.length - 1;
  const star = $('star');
  const marked = isBookmarked(url);
  star.setAttribute('aria-pressed', String(marked));
  star.title = marked ? 'Remove bookmark (Ctrl+D)' : 'Bookmark this page (Ctrl+D)';
  $('siteIcon').className = 'lock' + (isOrange(url) ? '' : ' web');
}

function saveSession() {
  save(STORE.session, { tabs: tabs.map((t) => ({ stack: t.stack.slice(-30), index: Math.min(t.index, 29) })), active: tabs.indexOf(active) });
}

// Re-draws open built-in pages of one kind (e.g. History after it changes).
function refreshPages(name) {
  for (const t of tabs) if (isOrange(currentUrl(t)) && pageOf(currentUrl(t)) === name) {
    const keep = t.view.querySelector('.page')?.scrollTop || 0;
    t.view.textContent = '';
    const p = el('div', { class: 'page' }, renderPage(name, currentUrl(t), t));
    t.view.append(p);
    p.scrollTop = keep;
  }
}

// ---------- links inside built-in pages ----------
function link(url, text, cls) {
  return el('a', {
    href: '#', class: cls || '', text,
    onclick: (e) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) newTab(url, { activate: false }); else navigate(active, url); },
    onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); newTab(url, { activate: false }); } },
  });
}

// ---------- built-in pages ----------
function renderPage(name, url, tab) {
  switch (name) {
    case 'home': return homePage();
    case 'bookmarks': return bookmarksPage();
    case 'history': return historyPage();
    case 'search': return searchPage(queryOf(url));
    case 'help': return helpPage();
    default: return el('div', { class: 'inner' }, el('h1', { text: 'Page not found' }),
      el('p', { class: 'lead', text: `There is no built-in page called ${url}.` }), link(HOME, 'Go to the home page'));
  }
}

function searchBox(value = '', autofocus = false) {
  const input = el('input', { type: 'search', value, 'aria-label': 'Search Orange or type a web address', placeholder: 'Search Orange or type a web address' });
  const form = el('form', { class: 'bigsearch', role: 'search', onsubmit: (e) => { e.preventDefault(); navigate(active, resolve(input.value)); } },
    input, el('button', { class: 'btn', type: 'submit', text: 'Search' }));
  if (autofocus) setTimeout(() => { if (active && active.view.contains(input)) input.focus(); }, 0);
  return form;
}

function homePage() {
  const tiles = el('div', { class: 'tiles' });
  for (const b of bookmarks.slice(0, 12)) {
    tiles.append(Object.assign(link(b.url, ''), { className: 'tile' }));
    const t = tiles.lastChild;
    t.append(el('span', { class: 'ic', 'aria-hidden': 'true', text: (isOrange(b.url) ? pageOf(b.url) : hostOf(b.url) || b.title || '?').trim()[0].toUpperCase() }), el('b', { text: b.title }),
      el('small', { text: isOrange(b.url) && PAGES[pageOf(b.url)]?.about ? PAGES[pageOf(b.url)].about : hostOf(b.url) }));
  }
  return el('div', { class: 'inner' },
    el('div', { class: 'logo' }, el('span', { class: 'ball', 'aria-hidden': 'true' }), 'Orange'),
    searchBox('', true),
    tiles,
    el('p', { class: 'lead', style: 'margin-top:28px;text-align:center;font-size:13px' },
      'Tip: search for an Orange keyword like ', el('b', { text: 'repeat' }), ' or ', el('b', { text: 'Draw' }), '. ', link('orange://help', 'Browser help')));
}

function bookmarksPage() {
  const list = el('ul', { class: 'list' });
  if (!bookmarks.length) list.append(el('li', { class: 'empty', text: 'No bookmarks yet. Press the star in the address bar to add one.' }));
  bookmarks.forEach((b, i) => {
    list.append(el('li', {},
      link(b.url, b.title),
      el('span', { class: 'url', text: b.url }),
      el('span', { class: 'time' },
        el('button', { class: 'x', type: 'button', title: 'Move up', 'aria-label': 'Move ' + b.title + ' up', text: '↑', onclick: () => {
          if (i === 0) return;
          [bookmarks[i - 1], bookmarks[i]] = [bookmarks[i], bookmarks[i - 1]];
          save(STORE.bookmarks, bookmarks); renderBookmarkBar(); refreshPages('bookmarks');
        } }),
        el('button', { class: 'x', type: 'button', title: 'Rename', 'aria-label': 'Rename ' + b.title, text: '✎', onclick: () => {
          const name = prompt('Bookmark name:', b.title);
          if (name && name.trim()) { b.title = name.trim().slice(0, 80); save(STORE.bookmarks, bookmarks); renderBookmarkBar(); refreshPages('bookmarks'); }
        } }),
        el('button', { class: 'x', type: 'button', title: 'Remove', 'aria-label': 'Remove ' + b.title, text: '×', onclick: () => toggleBookmark(b.url) }))));
  });
  return el('div', { class: 'inner' }, el('h1', { text: 'Bookmarks' }),
    el('p', { class: 'lead', text: 'Pages you starred. They also show on the bookmarks bar and the home page.' }), list);
}

function dayLabel(time) {
  const d = new Date(time), today = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(today) - start(d)) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}
function historyPage(filter = '') {
  const wrap = el('div', { class: 'inner' });
  const input = el('input', { type: 'search', value: filter, placeholder: 'Search history', 'aria-label': 'Search history' });
  const body = el('div');
  const draw = () => {
    body.textContent = '';
    const q = input.value.trim().toLowerCase();
    const items = history.filter((h) => !q || (h.title || '').toLowerCase().includes(q) || h.url.toLowerCase().includes(q));
    if (!items.length) { body.append(el('p', { class: 'empty', text: q ? 'Nothing in your history matches that.' : 'Your history is empty.' })); return; }
    let day = '', list = null;
    for (const h of items.slice(0, 300)) {
      const label = dayLabel(h.time);
      if (label !== day) { day = label; body.append(el('h2', { text: label })); list = el('ul', { class: 'list' }); body.append(list); }
      list.append(el('li', {},
        link(h.url, h.title || h.url),
        el('span', { class: 'url', text: h.url }),
        el('span', { class: 'time', text: new Date(h.time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) }),
        el('button', { class: 'x', type: 'button', title: 'Remove from history', 'aria-label': 'Remove ' + (h.title || h.url) + ' from history', text: '×', onclick: () => {
          history = history.filter((x) => x !== h); save(STORE.history, history); draw();
        } })));
    }
  };
  input.addEventListener('input', draw);
  draw();
  wrap.append(el('h1', { text: 'History' }),
    el('div', { class: 'row' }, el('div', { class: 'bigsearch', style: 'flex:1' }, input),
      el('button', { class: 'ghost', type: 'button', text: 'Clear all history', onclick: () => {
        if (!confirm('Clear all of your browsing history? This cannot be undone.')) return;
        history = []; save(STORE.history, history); draw(); toast('History cleared');
      } })),
    body);
  return wrap;
}

// Search: finds Orange keywords, lessons, built-in pages, bookmarks and history. Web searches open
// in a new browser tab, because search engines don't allow being shown inside another page.
function score(text, words) {
  const t = text.toLowerCase();
  let s = 0;
  for (const w of words) { if (!t.includes(w)) return 0; s += t.startsWith(w) ? 3 : 1; }
  return s;
}
function searchPage(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const results = [];
  for (const [name, p] of Object.entries(PAGES)) {
    if (!p.about) continue;
    const s = score(p.title + ' ' + p.about + ' ' + name, words);
    if (s) results.push({ s: s + 5, url: 'orange://' + name, title: p.title, text: p.about });
  }
  for (const d of ORANGE_DOCS) {
    let s = score(d.word + ' ' + d.summary, words);
    if (words.length === 1 && d.word.toLowerCase() === words[0]) s += 20;
    if (s) results.push({ s, url: 'orange://playground', title: `${d.word}  ·  Orange keyword`, text: d.summary, code: d.example });
  }
  for (const l of ORANGE_LESSONS) {
    const s = score(l.title + ' ' + l.text, words);
    if (s) results.push({ s, url: 'orange://playground', title: `Lesson ${l.title}`, text: l.text, code: l.code });
  }
  const seen = new Set();
  for (const h of [...bookmarks, ...history]) {
    if (seen.has(h.url) || h.url.startsWith('orange://search')) continue;
    seen.add(h.url);
    const s = score((h.title || '') + ' ' + h.url, words);
    if (s) results.push({ s: s - 0.5, url: h.url, title: h.title || h.url, text: h.url });
  }
  results.sort((a, b) => b.s - a.s);

  const enc = encodeURIComponent(q);
  const web = el('div', { class: 'weblinks' },
    ...[['DuckDuckGo', `https://duckduckgo.com/?q=${enc}`], ['Google', `https://www.google.com/search?q=${enc}`], ['Wikipedia', `https://en.wikipedia.org/w/index.php?search=${enc}`]]
      .map(([n, href]) => el('a', { class: 'ghost', href, target: '_blank', rel: 'noopener noreferrer', text: `Search ${n} ↗` })));
  const list = el('div');
  if (!results.length) list.append(el('p', { class: 'empty', text: 'No Orange pages, keywords or lessons match. Try the web search buttons above.' }));
  for (const r of results.slice(0, 30)) {
    list.append(el('div', { class: 'result' }, link(r.url, r.title), el('p', { text: r.text }), r.code ? el('pre', { text: r.code }) : null));
  }
  return el('div', { class: 'inner' }, searchBox(q), el('h2', { text: 'Search the web (opens a new browser tab)' }), web,
    el('h2', { text: `Orange results for “${q}”` }), list);
}

function helpPage() {
  const rows = [
    ['Alt+T', 'New tab'], ['Alt+W', 'Close tab'], ['Ctrl+L or Alt+D', 'Go to the address bar'], ['Alt+← / Alt+→', 'Back / forward'],
    ['F5', 'Reload'], ['Ctrl+D', 'Bookmark this page'], ['Ctrl+H', 'History'], ['Middle-click', 'Close a tab, or open a link in a new tab'],
  ];
  const list = el('ul', { class: 'list' });
  for (const [k, v] of rows) list.append(el('li', {}, el('span', { class: 'kbd', text: k }), el('span', { text: v })));
  return el('div', { class: 'inner' }, el('h1', { text: 'Orange Browser help' }),
    el('p', { class: 'lead', text: 'Type a web address (like wikipedia.org) or words to search. Orange pages start with orange://, like orange://studio.' }),
    el('h2', { text: 'Keyboard shortcuts' }), list,
    el('h2', { text: 'Good to know' }),
    el('p', { class: 'lead', text: 'Many big websites (Google, YouTube, banks) refuse to be shown inside another page, so they stay blank here. Use the "open it in a new browser tab" link above the page. Web searches open in a new tab for the same reason. Your bookmarks, history and open tabs are saved in this browser only.' }));
}

// ---------- bookmarks bar ----------
function renderBookmarkBar() {
  const bar = $('bookmarkBar');
  bar.textContent = '';
  for (const b of bookmarks) bar.append(Object.assign(link(b.url, b.title), { title: b.url }));
}

// ---------- address bar with suggestions ----------
const addr = $('address'), sugBox = $('suggest');
let sugItems = [], sugIndex = -1;
function suggestions(text) {
  const q = text.trim().toLowerCase();
  if (!q) return [];
  const out = [];
  const target = resolve(text);
  out.push(isOrange(target) && target.startsWith('orange://search')
    ? { kind: 'Search', text: `${text.trim()}`, sub: 'Orange search', url: target }
    : { kind: 'Go to', text: target, sub: '', url: target });
  const seen = new Set([target]);
  const add = (kind, title, url) => { if (!seen.has(url) && out.length < 8) { seen.add(url); out.push({ kind, text: title, sub: url, url }); } };
  for (const [name, p] of Object.entries(PAGES)) if (p.about && (name.includes(q) || p.title.toLowerCase().includes(q))) add('Orange', p.title, 'orange://' + name);
  for (const b of bookmarks) if (b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q)) add('Bookmark', b.title, b.url);
  for (const h of history) if (!h.url.startsWith('orange://search') && ((h.title || '').toLowerCase().includes(q) || h.url.toLowerCase().includes(q))) add('History', h.title || h.url, h.url);
  for (const d of ORANGE_DOCS) if (d.word.toLowerCase().startsWith(q)) add('Keyword', `${d.word}: ${d.summary}`, searchUrl(d.word));
  return out;
}
function drawSuggest() {
  sugBox.textContent = '';
  sugItems.forEach((s, i) => {
    sugBox.append(el('li', { role: 'option', id: 'sug' + i, 'aria-selected': String(i === sugIndex),
      onmousedown: (e) => { e.preventDefault(); openSuggestion(i); } },
    el('span', { class: 'kind', text: s.kind }), el('span', { class: 'text', text: s.text }), s.sub ? el('span', { class: 'sub', text: s.sub }) : null));
  });
  sugBox.hidden = !sugItems.length;
  if (sugIndex >= 0) addr.setAttribute('aria-activedescendant', 'sug' + sugIndex); else addr.removeAttribute('aria-activedescendant');
}
function closeSuggest() { sugItems = []; sugIndex = -1; drawSuggest(); }
function openSuggestion(i) {
  const s = sugItems[i];
  closeSuggest();
  addr.blur();
  navigate(active, s.url);
}
addr.addEventListener('input', () => { sugItems = suggestions(addr.value); sugIndex = -1; drawSuggest(); });
addr.addEventListener('focus', () => addr.select());
addr.addEventListener('blur', () => setTimeout(() => { closeSuggest(); updateToolbar(); }, 100));
addr.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!sugItems.length) return;
    e.preventDefault();
    sugIndex = (sugIndex + (e.key === 'ArrowDown' ? 1 : -1) + sugItems.length + 1) % (sugItems.length + 1);
    if (sugIndex === sugItems.length) sugIndex = -1;
    drawSuggest();
  } else if (e.key === 'Escape') {
    closeSuggest();
    addr.value = currentUrl(active) === HOME ? '' : currentUrl(active);
    addr.select();
  }
});
$('addressForm').addEventListener('submit', (e) => {
  e.preventDefault();
  if (sugIndex >= 0) { openSuggestion(sugIndex); return; }
  const url = resolve(addr.value);
  closeSuggest();
  addr.blur();
  navigate(active, url);
});

// ---------- toolbar buttons ----------
$('back').addEventListener('click', () => go(active, -1));
$('forward').addEventListener('click', () => go(active, 1));
$('reload').addEventListener('click', () => reload());
$('home').addEventListener('click', () => navigate(active, HOME));
$('newTab').addEventListener('click', () => { newTab(HOME); });
$('star').addEventListener('click', () => toggleBookmark(currentUrl(active), active.title));
$('bookmarksBtn').addEventListener('click', () => navigate(active, 'orange://bookmarks'));
$('historyBtn').addEventListener('click', () => navigate(active, 'orange://history'));
function reload() {
  const f = active.view.querySelector('iframe');
  if (f) { active.loading = true; renderTabs(); f.src = f.src; } // eslint-disable-line no-self-assign
  else show(active);
}

// ---------- keyboard shortcuts (Ctrl+T / Ctrl+W belong to your real browser, so Orange uses Alt) ----------
document.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  if (e.altKey && !ctrl && k === 't') { e.preventDefault(); newTab(HOME); }
  else if (e.altKey && !ctrl && k === 'w') { e.preventDefault(); closeTab(active); }
  else if ((ctrl && k === 'l') || (e.altKey && k === 'd')) { e.preventDefault(); addr.focus(); }
  else if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); go(active, -1); }
  else if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); go(active, 1); }
  else if (ctrl && k === 'd') { e.preventDefault(); toggleBookmark(currentUrl(active), active.title); }
  else if (ctrl && k === 'h') { e.preventDefault(); navigate(active, 'orange://history'); }
  else if (e.key === 'F5' && !ctrl) { e.preventDefault(); reload(); }
});

// ---------- start: restore the last session, or open the home page ----------
(function start() {
  renderBookmarkBar();
  const s = load(STORE.session, null);
  const saved = s && Array.isArray(s.tabs) ? s.tabs.filter((t) => Array.isArray(t.stack) && t.stack.length && t.stack.every((u) => typeof u === 'string')) : [];
  // an address in the page link (index.html#orange://studio or #https://...) opens in a tab
  const fromLink = decodeURIComponent(location.hash.slice(1));
  if (saved.length) {
    for (const t of saved) {
      const tab = newTab(HOME, { activate: false });
      tab.stack = t.stack.filter((u) => /^(orange|https?):\/\//.test(u));
      if (!tab.stack.length) tab.stack = [HOME];
      tab.index = Math.max(0, Math.min(t.index, tab.stack.length - 1));
      tab.title = guessTitle(currentUrl(tab));
      tab.restored = true;
    }
    activateTab(tabs[Math.max(0, Math.min(s.active, tabs.length - 1))] || tabs[0]);
  }
  if (fromLink) newTab(resolve(fromLink));
  if (!tabs.length) newTab(HOME);
})();
