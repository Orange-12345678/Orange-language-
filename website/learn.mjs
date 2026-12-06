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
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='17' r='13' fill='%23f26a1b'/%3E%3Cpath d='M16 4c2-3 6-3 7-2-1 3-4 4-7 2z' fill='%2316a34a'/%3E%3C/svg%3E">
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
<a class="logo" href="./"><svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="17" r="13" fill="#f26a1b"/><path d="M16 4c2-3 6-3 7-2-1 3-4 4-7 2z" fill="#16a34a"/></svg>Orange</a>
<nav aria-label="Main"><a href="./#start">Get started</a><a href="learn.html" aria-current="page">Learn</a><a href="./#languages">Languages</a></nav>
<a class="pill" href="./#top">Download Orange</a>
</div></header>
<div class="layout">
<aside aria-label="Lessons">
<h2>Lessons</h2>
<ol>${toc}</ol>
<h2>More</h2>
<ul><li><a href="#plus">Orange+ (Python)</a></li><li><a href="#words">Every Orange word</a></li></ul>
</aside>
<main>
<h1>Learn Orange</h1>
<p class="intro">Eleven short lessons. For each one, copy the code into a file (like <code>lesson1.orange</code>) in any text editor, then run it with <code>orange lesson1.orange</code>. Change things and run it again: that's how you learn.</p>
<p class="intro" style="font-size:16px">Using <b>VS Code</b>? Get the <a href="https://github.com/Orange-12345678/Orange-language-/releases/latest/download/orange.vsix">Orange extension</a> (in VS Code: Extensions → <b>⋯</b> → Install from VSIX…) for colours, help and a ▶ Run button.</p>
<p class="intro" style="font-size:16px">Haven't installed Orange yet? <a href="./#top">Download it here</a>, it's free. (Orange ${esc(version)})</p>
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
