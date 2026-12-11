// Makes the "Learn Orange" page (docs/learn.html) from the lessons and help that come with the
// language (src/lessons.js, src/docs.js). The output shown under each lesson comes from really
// running its code, so the page can never be out of date.
import { LESSONS } from '../src/lessons.js';
import { KEYWORD_DOCS } from '../src/docs.js';
import { KEYWORDS } from '../src/keywords.js';
import { runAsync } from '../src/index.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const WORDS = new Set(Object.keys(KEYWORDS));
const PY = new Set(['import', 'from', 'for', 'while', 'if', 'elif', 'def', 'class', 'True', 'False', 'None', 'range', 'print', 'input', 'as']);

// colours keywords, text in quotes and comments
function highlight(code, plus) {
  const out = [];
  const re = /(\/\/[^\n]*|#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|([A-Za-z_][A-Za-z0-9_]*)|([\s\S])/g;
  for (const [, comment, str, word, other] of code.matchAll(re)) {
    if (comment !== undefined) out.push(comment.startsWith('#') && !plus ? esc(comment) : `<span class="cmt">${esc(comment)}</span>`);
    else if (str !== undefined) out.push(`<span class="str">${esc(str)}</span>`);
    else if (word !== undefined) out.push(WORDS.has(word) || (plus && PY.has(word)) ? `<span class="kw">${word}</span>` : word);
    else out.push(esc(other));
  }
  return out.join('');
}

async function outputOf(code) {
  const lines = [];
  let screen = false;
  const needsScreen = () => { screen = true; throw new Error('needs a window'); };
  const host = { get canvas() { return needsScreen(); }, get draw() { return needsScreen(); }, get page() { return needsScreen(); } };
  try {
    await runAsync(code, { out: (t, level) => lines.push((level === 'warn' ? 'warning: ' : '') + t), host, input: async () => 'Sam', maxDepth: 2000 });
  } catch (e) {
    if (!screen) throw new Error(`a lesson has an error: ${e.message}\n${code}`);
  }
  return { lines, screen };
}

const PLUS_EXAMPLES = [
  { title: 'Orange words in Python', text: 'Everything from Orange works in Orange+: Write, claim and reason, bare words as text, and end to close a block. You can mix them with Python.', code: 'name = Ada\nWrite("Hi", name)\nclaim len(name) > 2\n    Write("That is a long name")\nend\nfor n in range(1, 4):\n    print("Python counts", n)\n' },
  { title: 'Dictionaries and loops', text: 'A dictionary stores pairs of names and values. This is plain Python, which Orange+ includes.', code: 'ages = {"Ada": 12, "Sam": 11, "Kai": 13}\nfor name, age in ages.items():\n    Write(name, "is", age)\noldest = max(ages, key=ages.get)\nWrite("Oldest:", oldest)\n', output: ['Ada is 12', 'Sam is 11', 'Kai is 13', 'Oldest: Kai'] },
];
PLUS_EXAMPLES[0].output = ['Hi Ada', 'That is a long name', 'Python counts 1', 'Python counts 2', 'Python counts 3'];

export async function learnPage(version) {
  const lessons = [];
  for (const [n, l] of LESSONS.entries()) {
    const { lines, screen } = await outputOf(l.code);
    const random = /math\.random|chance|randomInt/i.test(l.code);
    const id = 'lesson-' + (n + 1);
    lessons.push(`<article class="lesson" id="${id}">
<h2>${esc(l.title)}</h2>
<p>${esc(l.text)}</p>
<div class="code"><div class="bar"><span>lesson${n + 1}.orange</span><button type="button" class="copy" aria-label="Copy the code of ${esc(l.title)}">Copy</button></div><pre>${highlight(l.code)}</pre></div>
${screen
    ? `<p class="outnote">This one opens a window: save it as <code>lesson${n + 1}.orange</code> and run <code>orange lesson${n + 1}.orange</code> to see it.</p>`
    : `<div class="out" aria-label="What it shows"><span class="outlabel">It shows${random ? ' (your numbers may be different)' : ''}</span><pre>${esc(lines.join('\n'))}</pre></div>`}
</article>`);
  }
  const toc = LESSONS.map((l, n) => `<li><a href="#lesson-${n + 1}">${esc(l.title.replace(/^\d+\.\s*/, ''))}</a></li>`).join('');
  const words = Object.entries(KEYWORD_DOCS).map(([w, d]) => `<tr><th scope="row"><code>${esc(w)}</code></th><td>${esc(d.summary)}</td><td><pre>${highlight(d.example || '')}</pre></td></tr>`).join('\n');
  const plus = PLUS_EXAMPLES.map((e, i) => `<article class="lesson plus">
<h3>${esc(e.title)}</h3>
<p>${esc(e.text)}</p>
<div class="code"><div class="bar"><span>example${i + 1}.orangeplus</span><button type="button" class="copy" aria-label="Copy the code of ${esc(e.title)}">Copy</button></div><pre>${highlight(e.code, true)}</pre></div>
<div class="out"><span class="outlabel">It shows</span><pre>${esc(e.output.join('\n'))}</pre></div>
</article>`).join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Learn Orange: free lessons</title>
<meta name="description" content="Free lessons for Orange, a simple programming language for beginners, and Orange+, which adds Python.">
<link rel="icon" type="image/png" href="data:image/png;base64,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">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@500;600;700;800&family=DM+Mono:wght@400;500&display=swap">
<style>
*{box-sizing:border-box}
body{margin:0;font-family:'Bricolage Grotesque',system-ui,sans-serif;color:#14202e;background:#f7f8fa;line-height:1.55}
a{color:#c84a05}
code{font-family:'DM Mono',ui-monospace,monospace;font-size:.92em;background:#eef1f5;border-radius:6px;padding:1px 6px}
pre{margin:0;font:14.5px/1.7 'DM Mono',ui-monospace,monospace;overflow-x:auto;white-space:pre}
header{background:#fff;border-bottom:1px solid #e2e7ee;position:sticky;top:0;z-index:5}
.top{max-width:1120px;margin:0 auto;padding:14px 24px;display:flex;align-items:center;gap:20px}
.logo{display:flex;align-items:center;gap:10px;text-decoration:none;color:#14202e;font-weight:800;font-size:22px}
.top nav{display:flex;gap:20px;font-weight:600;font-size:15px;flex:1}
.top nav a{color:#3c4b5c;text-decoration:none}.top nav a:hover{color:#c84a05}
.pill{background:#c84a05;color:#fff!important;text-decoration:none;font-weight:700;font-size:15px;padding:10px 18px;border-radius:999px}
.layout{max-width:1120px;margin:0 auto;padding:40px 24px 80px;display:grid;grid-template-columns:230px minmax(0,1fr);gap:48px}
aside{position:sticky;top:90px;align-self:start}
aside h2{font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#6a7a8b;margin:0 0 10px}
aside ol,aside ul{margin:0 0 24px;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:15px}
aside a{color:#3c4b5c;text-decoration:none}aside a:hover{color:#c84a05}
h1{font-size:48px;line-height:1.05;margin:0 0 12px;letter-spacing:-.02em}
.intro{font-size:18px;color:#4a5a6b;max-width:640px;margin:0 0 12px}
.lesson{background:#fff;border:1px solid #e2e7ee;border-radius:16px;padding:24px 26px;margin:24px 0;scroll-margin-top:90px}
.lesson h2{margin:0 0 6px;font-size:26px}.lesson h3{margin:0 0 6px;font-size:22px}
.lesson>p{margin:0 0 16px;color:#3c4b5c;font-size:16px;max-width:680px}
.code{background:#142130;border-radius:12px;overflow:hidden;color:#e6edf4}
.bar{display:flex;align-items:center;justify-content:space-between;padding:8px 10px 8px 16px;border-bottom:1px solid #22344a;font:13px 'DM Mono',monospace;color:#8a9bad}
.code pre{padding:16px 18px}
.copy{border:1px solid #2c4058;background:transparent;color:#cfd9e3;border-radius:8px;padding:4px 10px;font:600 13px inherit;font-family:inherit;cursor:pointer}
.copy:hover{background:#22344a}
.kw{color:#ff9a55}.str{color:#8bd49c}.cmt{color:#8a9bad}
.out{margin-top:12px;border:1px solid #e2e7ee;border-radius:12px;padding:10px 16px;background:#f7f8fa}
.outlabel{display:block;font:600 12px 'DM Mono',monospace;letter-spacing:.06em;text-transform:uppercase;color:#6a7a8b;margin-bottom:4px}
.editors{display:flex;flex-direction:column;gap:10px}
.editor{background:#fff;border:1px solid #e2e7ee;border-radius:14px;padding:14px 20px}
.editor summary{cursor:pointer;font-size:18px}
.editor ol{margin:12px 0 4px;padding-left:22px;display:flex;flex-direction:column;gap:8px;font-size:16px}
.tip{font-size:15px;color:#4a5a6b;margin:10px 0 0}
kbd{font:600 13px 'DM Mono',monospace;background:#eef1f5;border:1px solid #d5dce5;border-bottom-width:2px;border-radius:6px;padding:1px 6px}
.outnote{margin:12px 0 0;font-size:15px;color:#3c4b5c}
.section{margin-top:56px;scroll-margin-top:90px}
.section>h2{font-size:34px;margin:0 0 8px}
.plus .code{background:#13213d}.plus .kw{color:#8db3ff}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e2e7ee;border-radius:14px;overflow:hidden;font-size:15px}
th,td{text-align:left;vertical-align:top;padding:12px 14px;border-top:1px solid #e2e7ee}
thead th{border-top:0;background:#f2f4f7;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#6a7a8b}
td pre{font-size:13px;line-height:1.55;background:#142130;color:#e6edf4;border-radius:8px;padding:8px 10px}
.tablebox{overflow-x:auto;border-radius:14px}
footer{background:#0f1822;color:#8a9bad;padding:28px 24px;text-align:center;font-size:14px}
footer a{color:#ff9a55}
@media (max-width:860px){.layout{grid-template-columns:minmax(0,1fr);gap:12px;padding-top:28px}aside{position:static}aside ol{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}.top nav{display:none}h1{font-size:36px}.lesson{padding:18px}}
</style>
</head>
<body>
<header><div class="top">
<a class="logo" href="./"><img src="data:image/png;base64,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" width="28" height="28" alt="" style="display:block">Orange</a>
<nav aria-label="Main"><a href="./#start">Get started</a><a href="learn.html" aria-current="page">Learn</a><a href="./#languages">Languages</a></nav>
<a class="pill" href="./#top">Download Orange</a>
</div></header>
<div class="layout">
<aside aria-label="Lessons">
<h2>Lessons</h2>
<ol>${toc}</ol>
<h2>More</h2>
<ul><li><a href="#editors">Where to write code</a></li><li><a href="#plus">Orange+ (Python)</a></li><li><a href="#words">Every Orange word</a></li></ul>
</aside>
<main>
<h1>Learn Orange</h1>
<p class="intro">Eleven short lessons. For each one, copy the code into a file (like <code>lesson1.orange</code>) in a text editor (<a href="#editors">how</a>), then run it with <code>orange lesson1.orange</code>. Change things and run it again: that's how you learn.</p>
<p class="intro" style="font-size:16px">Haven't installed Orange yet? <a href="./#top">Download it here</a>, it's free. (Orange ${esc(version)})</p>
<section class="section" id="editors" style="margin-top:28px">
<h2>Where to write your code</h2>
<p class="intro">An Orange program is a plain text file whose name ends in <code>.orange</code> (or <code>.orangeplus</code>). You can write it in the text editor your computer already has. Pick yours:</p>
<div class="editors">
<details class="editor" open><summary><b>Mac: TextEdit</b></summary>
<p class="tip">TextEdit changes things as you type, so set it up once first.</p>
<ol>
<li>Open <b>TextEdit</b> (press <kbd>⌘</kbd> + <kbd>Space</kbd>, type TextEdit, press Return). A window for choosing files opens first: click <b>New Document</b> in its bottom-left corner.</li>
<li>Find the <b>menu bar</b> across the very top of your screen (next to the  Apple logo; move the mouse to the top edge if it's hidden). Click <b>TextEdit → Settings…</b> (or press <kbd>⌘</kbd> + <kbd>,</kbd>).</li>
<li>On the <b>New Document</b> tab: choose <b>Plain text</b>, and turn <b>off</b> Smart quotes, Smart dashes, Correct spelling automatically and Capitalize words automatically.</li>
<li>On the <b>Open and Save</b> tab: turn <b>off</b> “Add .txt extension to plain text files”. Close Settings.</li>
<li>Make a new page (<kbd>⌘</kbd> + <kbd>N</kbd>), type your code, then <b>File → Save</b> as <code>hello.orange</code> in a folder like <b>Documents/Orange-Code</b>. If it asks, click <b>Use .orange</b>.</li>
<li>Open <b>Terminal</b> and type <code>cd Documents/Orange-Code</code>, then <code>orange hello.orange</code>.</li>
</ol>
<p class="tip">Page looks like a word processor (fonts, a ruler)? Press <kbd>⌘</kbd> + <kbd>Shift</kbd> + <kbd>T</kbd> to make it plain text.</p>
</details>
<details class="editor"><summary><b>Windows: Notepad</b></summary>
<ol>
<li>Open <b>Notepad</b> (press the <kbd>Windows</kbd> key, type Notepad, press Enter) and type your code.</li>
<li>Choose <b>File → Save as</b>. Make a folder in <b>Documents</b> called <b>Orange-Code</b> and open it.</li>
<li>Set <b>Save as type</b> to <b>All files (*.*)</b>, type the name <code>hello.orange</code>, and click <b>Save</b>. (With “Text documents”, Notepad would call it hello.orange.txt.)</li>
<li>In File Explorer, open the Orange-Code folder, click the address bar at the top, type <code>cmd</code> and press Enter. A Command Prompt opens right in that folder.</li>
<li>Type <code>orange hello.orange</code> and press Enter.</li>
</ol>
<p class="tip">To see file endings like .orange in File Explorer: <b>View → Show → File name extensions</b>.</p>
</details>
<details class="editor"><summary><b>Linux: Text Editor</b></summary>
<ol>
<li>Open your <b>Text Editor</b> (also called gedit or Kate) and type your code.</li>
<li>Save it as <code>hello.orange</code> in a folder like <b>Documents/Orange-Code</b>.</li>
<li>Open a terminal and type <code>cd ~/Documents/Orange-Code</code>, then <code>orange hello.orange</code>.</li>
</ol>
</details>
<details class="editor"><summary><b>Any computer: VS Code</b> (free, made for coding)</summary>
<ol>
<li>Get VS Code free from <a href="https://code.visualstudio.com">code.visualstudio.com</a>.</li>
<li>Download the <a href="orange.vsix" download>Orange extension</a>. In VS Code, click the <b>Extensions</b> icon (four squares) on the left, then <b>⋯ → Install from VSIX…</b> and pick <code>orange.vsix</code>.</li>
<li><b>File → Open Folder</b> and choose your Orange-Code folder. Make a new file called <code>hello.orange</code>.</li>
<li>Press the <b>▶</b> button at the top right (or <kbd>⌘</kbd>/<kbd>Ctrl</kbd> + <kbd>Enter</kbd>) to run it. Orange words get colours, and hovering over one explains it.</li>
</ol>
</details>
</div>
<p class="tip" style="margin-top:14px">Every time you change your program: save it, then run <code>orange hello.orange</code> again. In the terminal, the <kbd>↑</kbd> key brings back your last command.</p>
</section>
${lessons.join('\n')}
<section class="section" id="plus">
<h2>Orange+: Orange with Python</h2>
<p class="intro">Save files as <code>.orangeplus</code> and you can use every Orange word together with the whole Python language. Run them the same way: <code>orange example1.orangeplus</code> (Orange+ uses Python 3 on your computer when it has it).</p>
${plus}
</section>
<section class="section" id="words">
<h2>Every Orange word</h2>
<p class="intro">All the words Orange knows, what they do, and a tiny example.</p>
<div class="tablebox"><table>
<thead><tr><th scope="col">Word</th><th scope="col">What it does</th><th scope="col">Example</th></tr></thead>
<tbody>
${words}
</tbody></table></div>
</section>
</main>
</div>
<footer>Orange ${esc(version)} · Free for everyone · <a href="./">Back to the Orange website</a></footer>
<script>
for (const b of document.querySelectorAll('.copy')) b.addEventListener('click', async () => {
  const code = b.closest('.code').querySelector('pre').textContent;
  try { await navigator.clipboard.writeText(code); b.textContent = 'Copied!'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents(b.closest('.code').querySelector('pre')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Press Ctrl+C'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 1600);
});
</script>
</body>
</html>
`;
}
