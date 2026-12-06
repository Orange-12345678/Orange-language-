// Builds Orange Studio: takes the team's studio page (studio-base.html), puts in the latest Orange
// Playground, the Orange-Python translator and prelude, and the new layout.
//   node studio/build-studio.mjs   ->  studio/Orange_Studio.html
import { readFileSync, writeFileSync } from 'node:fs';

const here = (p) => new URL(p, import.meta.url);
let s = readFileSync(here('./studio-base.html'), 'utf8');

// Replaces exactly one piece of the page, and stops loudly if the page changed so it can't be found.
function rep(oldText, newText) {
  const i = s.indexOf(oldText);
  if (i < 0) throw new Error('could not find: ' + oldText.slice(0, 90));
  s = s.slice(0, i) + newText + s.slice(i + oldText.length);
}
function between(startText, endText, newText) {
  const a = s.indexOf(startText);
  const b = s.indexOf(endText, a + startText.length);
  if (a < 0 || b < 0) throw new Error('could not find block: ' + startText.slice(0, 60));
  s = s.slice(0, a) + newText + s.slice(b + endText.length);
}
const scriptSafe = (text) => JSON.stringify(text).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// ---------- 1. the latest Orange Playground ----------
const playground = readFileSync(here('../playground/index.html'), 'utf8');
{
  const lines = s.split('\n');
  const i = lines.findIndex((l) => l.startsWith('const ORANGE_PLAYGROUND_DOCUMENT='));
  if (i < 0) throw new Error('playground document not found');
  lines[i] = 'const ORANGE_PLAYGROUND_DOCUMENT=' + scriptSafe(playground) + ';';
  s = lines.join('\n');
}

// ---------- 2. title and header layout ----------
rep('<title>Orange Code — Coding Studio</title>', '<title>Orange Studio</title>');
between('<header>', '</header>', `<header>
<div class="brand"><span class="dot" aria-hidden="true"></span>Orange <span class="brandSub">Studio</span></div>
<div class="langSwitch" role="group" aria-label="Choose a language">
 <button type="button" id="playgroundBtn" aria-pressed="false" title="The Orange language (Java tab)">Orange</button>
 <button type="button" id="pythonBtn" aria-pressed="true" title="Python, with Orange keywords">Python</button>
</div>
<details class="menu pyOnly"><summary>File</summary><div class="menuPanel">
 <button type="button" id="newFileBtn">New file</button>
 <button type="button" id="openOneFileBtn">Open .py file</button>
 <button type="button" id="saveFileBtn">Save file</button>
 <hr>
 <button type="button" id="openFilesBtn">Import files</button>
 <button type="button" id="openFolderBtn">Import folder</button>
 <button type="button" id="openZipBtn">Import ZIP</button>
 <hr>
 <button type="button" id="saveProjectBtn">Export project</button>
</div></details>
<details class="menu pyOnly"><summary>Tools</summary><div class="menuPanel">
 <button type="button" id="spriteBtn">Sprite editor</button>
 <button type="button" id="builderBtn">Visual game builder</button>
 <button type="button" id="historyBtn">Version history</button>
 <hr>
 <button type="button" id="settingsBtn">AI settings</button>
</div></details>
<button class="ghost" id="teamBtn" type="button">Team</button>
<button class="ghost pyOnly" id="helpBtn" type="button">Help</button>
<div class="spacer"></div>
<span id="runtime" class="pyOnly">Starting…</span>
<button class="btn pyOnly" id="runBtn" type="button">Run <kbd>Ctrl+Enter</kbd></button>
<button class="ghost pyOnly" id="stopBtn" type="button">Stop</button>
</header>`);

rep('</style></head>', `
/* ---------- Orange Studio layout ---------- */
header{flex-wrap:nowrap;gap:8px;padding:8px 14px;min-height:56px;overflow-x:auto}
.brand{white-space:nowrap;margin-right:6px}.brandSub{font-weight:600;color:var(--muted)}
.langSwitch{display:inline-flex;padding:3px;border-radius:10px;background:var(--bg);border:1px solid var(--line);flex:none}
.langSwitch button{border:0;background:transparent;color:var(--muted);font:700 13px var(--display);padding:6px 14px;border-radius:7px;white-space:nowrap}
.langSwitch button[aria-pressed=true]{background:var(--panel);color:var(--ink);box-shadow:0 1px 3px #0002,inset 0 -2px 0 var(--accent)}
.menu{position:relative;flex:none}
.menu>summary{list-style:none;font:600 13px var(--display);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:7px 12px;cursor:pointer;white-space:nowrap}
.menu>summary::-webkit-details-marker{display:none}
.menu>summary::after{content:"▾";margin-left:6px;font-size:10px;color:var(--muted)}
.menu[open]>summary,.menu>summary:hover{background:var(--bg)}
.menuPanel{position:fixed;z-index:70;min-width:200px;margin-top:6px;padding:5px;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 34px #0815262e;display:flex;flex-direction:column}
.menuPanel button{border:0;background:transparent;color:var(--ink);text-align:left;font:500 13.5px var(--display);padding:8px 11px;border-radius:7px}
.menuPanel button:hover,.menuPanel button:focus-visible{background:color-mix(in srgb,var(--accent) 14%,transparent);outline:0}
.menuPanel hr{border:0;border-top:1px solid var(--line);margin:4px 2px}
header .btn,header .ghost{flex:none;white-space:nowrap}
#runtime{margin-right:4px}
#projectStrip{height:34px}
main{grid-template-columns:minmax(260px,var(--left,1fr)) 8px minmax(260px,1fr)}
.splitter{cursor:col-resize;background:var(--line);position:relative;touch-action:none}
.splitter::after{content:"";position:absolute;top:50%;left:2px;width:4px;height:36px;margin-top:-18px;border-radius:2px;background:var(--muted);opacity:.45}
.splitter:hover,.splitter.drag,.splitter:focus-visible{background:var(--accent);outline:0}
.splitter+.pane{border-left:0}
#playgroundWorkspace{position:static;inset:auto;z-index:auto;flex:1;min-height:0}
#playgroundTopbar{height:38px;font:600 12px var(--display);color:var(--muted)}
#playgroundTopbar strong{font-size:11px;letter-spacing:.08em}
#playgroundFrame{height:auto}
#backToPython{display:none}
#playgroundTopbar{display:none}
#fileTabs:empty{display:none}
body.orangeMode #projectStrip,body.orangeMode #fileTabs,body.orangeMode main{display:none!important}
body.orangeMode .pyOnly{display:none!important}
#console .warn{color:#ffd166}
.errCard{display:block;margin:6px 0;padding:10px 12px;border-left:3px solid #ff9b8f;background:#ff9b8f14;border-radius:0 8px 8px 0;font:13px/1.55 var(--display);color:var(--outink);white-space:normal}
.errCard b{color:#ff9b8f}.errCard code{font:12.5px var(--mono);background:#0000004d;padding:1px 5px;border-radius:4px;white-space:pre}
.errCard .tip{color:#ffd166}
@media(max-width:760px){main{grid-template-columns:1fr}.splitter{display:none}.splitter+.pane{border-top:1px solid var(--line)}header{flex-wrap:wrap}.brandSub{display:none}}
</style></head>`);

// the playground knows it is inside the studio by the frame's name
rep('<iframe id="playgroundFrame" title="Orange Playground"', '<iframe id="playgroundFrame" name="orange-studio" title="Orange Playground"');
rep('<strong>JAVA TAB · ORANGE PLAYGROUND</strong>', '<strong>ORANGE · JAVA TAB</strong>');
rep('Runs the Orange Playground language environment', 'The Orange language: games, web pages, lessons and Ask Orange');

rep('<span class="muted">Welcome to Orange. Run your Python code to see its output here.</span>', '<span class="muted">Welcome to Orange Studio. Run your code to see its output here.</span>\n');
// divider between code and output
rep('<div class="editorfoot"><span>ORANGE CODE EDITOR</span><span>Ctrl + Enter to run</span></div></section>',
  '<div class="editorfoot"><span>ORANGE PYTHON · Orange keywords + full Python</span><span>Ctrl + Enter to run</span></div></section><div class="splitter" id="studioSplitter" role="separator" aria-orientation="vertical" aria-label="Drag to resize the code and output" tabindex="0"></div>');
rep('<span>Your Orange code</span>', '<span>Your code</span>');

// ---------- 3. Python side: Orange keywords ----------
const translator = readFileSync(here('../src/pyorange.js'), 'utf8').replace(/^export /gm, '');
const prelude = readFileSync(here('./prelude.py'), 'utf8');

rep('  await runtime.runPythonAsync(shim);', '  await runtime.runPythonAsync(shim);\n  await runtime.runPythonAsync(ORANGE_PRELUDE);');

between(`  let code=translateOrangeWait(translateOrangeInput(translateOrangeSyntax(src.value)));`, `  await p.runPythonAsync(code);
  $("runStatus").textContent="READY";`, `  const translated=orangeToPython(src.value);
  if(translated.errors.length){showOrangeProblems(translated.errors);$("runStatus").textContent="ERROR";return;}
  const code=translated.code;
  window.__orangeStop=false;orangeStopWaiters.clear();orangePressed.clear();orangeClickPending=false;
  p.runPython("_orange_begin()");
  // Pyodide allows await at the top of the script, so the code runs as written (same line numbers).
  await p.runPythonAsync(code);
  $("runStatus").textContent="READY";`);
rep(`  log(e?.message||String(e),"error");$("runStatus").textContent="ERROR";`,
  `  if(/OrangeStopped/.test(String(e?.message||e))){log("Stopped.","muted");$("runStatus").textContent="STOPPED";}else{showPythonError(e);$("runStatus").textContent="ERROR";}`);

// stopping works for any long loop, not only game windows
rep('function requestGameStop(){\n if(gameCanvas){', 'function requestGameStop(){\n if(running){window.__orangeStop=true;for(const cancel of [...orangeStopWaiters]){orangeStopWaiters.delete(cancel);cancel();}}\n if(!gameCanvas&&running){log("Stopping…","muted");return;}\n if(gameCanvas&&stopRequested&&running){log("Still stopping… (the program is busy; it stops at the next loop turn)","muted");return;}\n if(gameCanvas){');
// Wait(…) can be cancelled by Stop
rep('runtime.globals.set("orangeWait", async seconds => { const delay = Math.max(0, Number(seconds) || 0); await new Promise(resolve => setTimeout(resolve, delay * 1000)); });',
  'runtime.globals.set("orangeWait", async seconds => { const delay = Math.max(0, Number(seconds) || 0); await new Promise((resolve, reject) => { const cancel = () => { clearTimeout(timer); reject(new Error("OrangeStopped")); }; const timer = setTimeout(() => { orangeStopWaiters.delete(cancel); resolve(); }, delay * 1000); orangeStopWaiters.add(cancel); }); });');
// input() can be cancelled by Stop
rep(' return new Promise(resolve=>{\n  if(promptText)writeOutput(promptText,"prompt");', ' return new Promise((resolve,reject)=>{\n  const cancel=()=>{const f=$("terminalAnswer"),b=$("terminalSubmit");f.disabled=true;b.disabled=true;f.placeholder="Type your answer when input() asks…";terminalInputResolver=null;reject(new Error("OrangeStopped"));};orangeStopWaiters.add(cancel);\n  if(promptText)writeOutput(promptText,"prompt");');
rep('writeOutput(value,"inputEcho");resolve(value);terminalInputResolver=null;}', 'writeOutput(value,"inputEcho");orangeStopWaiters.delete(cancel);resolve(value);terminalInputResolver=null;}');

// text drawing for Draw.text
rep(`if(op==="polygon"){`, `if(op==="text"){g.fillStyle=color;g.font='16px "DM Mono", ui-monospace, monospace';g.textBaseline="alphabetic";g.fillText(String(extra),x,y)}if(op==="polygon"){`);
rep(`throw new Error("Create a window first with pygame.display.set_mode((width, height)).")`, `throw new Error("Create a window first with canvas(width, height) or pygame.display.set_mode((width, height)).")`);
// the game window takes the keyboard as soon as it opens
rep(`gameCanvas.width=w;gameCanvas.height=h;tab("game")};`, `gameCanvas.width=w;gameCanvas.height=h;tab("game");try{gameCanvas.focus({preventScroll:true})}catch(e){}};`);

// syntax checks use the translator and allow top-level await
rep(`const translated=translateOrangeSyntax(src.value);pyodide.runPython("compile("+JSON.stringify(translated)+", '<orange-editor>', 'exec')");`,
  `const tr=orangeToPython(src.value);if(tr.errors.length)return;pyodide.runPython("import ast as _a\\ncompile("+JSON.stringify(tr.code)+", '<orange-editor>', 'exec', flags=_a.PyCF_ALLOW_TOP_LEVEL_AWAIT)");`);

// live diagnostics: Orange-style claim/reason have no colon; add the translator's checks
rep(`if(/^(if|elif|else|for|while|def|class|try|except|finally|with|claim|reason)\\b/.test(trimmed)`, `if(/^(if|elif|else|for|while|def|class|try|except|finally|with)\\b/.test(trimmed)`);
rep(` if(quote&&triple)issues.push({line:quoteLine,kind:"error",msg:"This multi-line string may be missing its closing triple quote."});`,
  ` if(quote&&triple)issues.push({line:quoteLine,kind:"error",msg:"This multi-line string may be missing its closing triple quote."});
 try{for(const x of orangeToPython(code).errors)issues.push({line:x.line,kind:"error",msg:x.msg.replace(/\`/g,"")});}catch(e){}
 issues.sort((a,b)=>a.line-b.line);`);

// highlighting: Orange keywords and // comments
rep(`const kws=new Set("False None True and as assert async await break class continue def del except finally for from global import in is lambda nonlocal not or pass raise return try while with yield claim reason".split(" "));`,
  `const kws=new Set("False None True and as assert async await break class continue def del except finally for from global import in is lambda nonlocal not or pass raise return try while with yield claim reason else end function repeat each stop skip forever item important true false nil Write warn show List Wait wait write canvas Draw key mouse touching sound score math textservice userservice networkservice".split(" "));`);
rep(`rx=/(#.*$)|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')`, `rx=/(#.*$|^[ \\t]*\\/\\/.*$)|("(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*')`);

// suggestions: Orange keywords first
rep(` ["print","Python built-in · display text"],["write","Orange · display text"],`, ` ["Write","Orange · show a message"],["warn","Orange · yellow warning"],["repeat","Orange · repeat(3) … end"],["each","Orange · each x in list … end"],["function","Orange · function name() … end"],["end","Orange · closes a block"],["forever","Orange · runs every frame … end"],["item","Orange · item Name, then name: value lines"],["List;()","Orange · a list: List;(1, 2, 3)"],["stop","Orange · leave a loop"],["skip","Orange · next turn of a loop"],["Wait","Orange · Wait(1) pauses 1 second"],["canvas","Orange · canvas(400, 300) game screen"],["Draw.rect","Orange · Draw.rect(x, y, w, h, color)"],["Draw.circle","Orange · Draw.circle(x, y, r, color)"],["Draw.clear","Orange · fill the screen"],["Draw.text","Orange · Draw.text(words, x, y, color)"],["key.down","Orange · key.down(\\"left\\") while held"],["key.pressed","Orange · the moment a key is pressed"],["mouse.x","Orange · mouse position"],["touching","Orange · touching(a, b)"],["sound.play","Orange · sound.play(\\"coin\\")"],["score.add","Orange · add to the score"],["math.randomInt","Orange · math.randomInt(1, 6)"],["true","Orange · same as True"],["false","Orange · same as False"],["nil","Orange · same as None"],
 ["print","Python built-in · display text"],["write","Orange · display text"],`);

// auto-indent after Orange openers too
rep(`   if(/:\\s*(#.*)?$/.test(trimmed))indent+="    ";`, `   if(/:\\s*(#.*)?$/.test(trimmed)||/^(claim\\b|reason\\b|repeat\\s*\\(|each\\b|function\\b|forever$|item\\s|important\\s*;\\s*\\(|when\\b)/.test(trimmed))indent+="    ";`);

// welcome code
rep(`src.value='# Welcome to ORANGE CODE!\\n# Use write() to show text.\\n\\nwrite("Hello from Orange!")\\n\\nname = "coder"\\nwrite("Happy coding,", name)\\n';`,
  `src.value='// Welcome to Orange Python!\\n// Orange keywords and normal Python both work here.\\n\\nWrite("Hello from Orange!")\\nname = coder\\nrepeat(2)\\n    Write("Happy coding,", name)\\nend\\n\\nfor i in range(3):\\n    print("Python loop", i)\\n';`);

// help pages
between('let pages={', '};$("helpBody").innerHTML=pages[which]}', `let pages={
start:\`<h2>Welcome to Orange Studio</h2><p>Two languages, one studio. Switch with <b>Orange | Python</b> at the top.</p><ul><li><b>Orange</b> is the simple language: lessons, games, web pages and Ask Orange.</li><li><b>Python</b> understands the <b>same Orange keywords</b> and everything Python can do: classes, dictionaries, f-strings, imports, pygame and more.</li></ul><h3>Your first program</h3><pre>Write("Hello, world!")
repeat(3)
    Write("Orange!")
end</pre><p>Press Run or <code>Ctrl + Enter</code>. The first run loads Python, so it takes a moment.</p>\`,
orange:\`<h2>Orange keywords in Python</h2><p>Blocks without a colon are Orange-style and close with <code>end</code>. Blocks with a colon are Python-style and close by indenting back. Both work, even mixed.</p><pre>// a comment (at the start of a line)
bot_name = bob            // one word: quotes optional
Write("Hi", bot_name)

claim score > 10
    Write("Great!")
reason score > 5
    Write("Good")
reason else
    Write("Keep going")
end

repeat(3)                 // or repeat(x < 10)
    Write("again")
end

fruits = List;("apple", "pear")
fruits.add("plum")
each f in fruits
    Write(f)
end

function double(n)
    return n * 2
end

item Crate
    colors: "brown"
    weight: 5
Crate.weight = Crate.weight + 1

Wait(1)
warn("careful!")</pre><h3>Games</h3><pre>canvas(400, 240)
x = 40
forever
    claim key.down("right")
        x = x + 4
    end
    Draw.clear("midnightblue")
    Draw.rect(x, 100, 30, 30, "orange")
    Draw.text("Score: " + str(score.value), 10, 22, "white")
end</pre><p>Also: <code>Draw.circle</code>, <code>Draw.line</code>, <code>Draw.item</code>, <code>key.pressed</code>, <code>mouse.x</code>, <code>mouse.clicked</code>, <code>touching(a, b)</code>, <code>sound.play("coin")</code>, <code>score.add(1)</code>, <code>math.randomInt(1, 6)</code>, <code>textservice</code>, <code>userservice</code>.</p><h3>Python rules still apply</h3><ul><li>Join text and numbers with <code>str()</code>: <code>"Score: " + str(n)</code>, or use commas in Write.</li><li>In the middle of a line, <code>//</code> is Python's whole-number division, so use <code>#</code> for comments there.</li><li><code>Wait</code> and <code>forever</code> work in the main script, not inside functions.</li><li>Web pages (<code>page</code>, <code>button</code>, <code>when</code>) are in the Orange tab.</li></ul>\`,
python:\`<h2>Python power</h2><p>Everything from Python works too. Use whichever style you like.</p><h3>Conditions</h3><pre>score = 10
if score >= 10:
    print("You win!")
elif score >= 5:
    print("Almost!")
else:
    print("Try again")</pre><h3>Loops, functions, classes</h3><pre>for number in range(5):
    print(number)

def greet(name):
    return f"Hello {name}!"

class Player:
    def __init__(self, name):
        self.name = name
        self.lives = 3

p = Player("Ada")
print(greet(p.name), p.lives)</pre><h3>Dictionaries and input</h3><pre>ages = {"Ada": 12, "Sam": 11}
for name, age in ages.items():
    print(name, age)
answer = input("Your name: ")
print("Hi", answer)</pre>\`,
pygame:\`<h2>2D games with pygame</h2><p>For bigger games, use pygame. Your program makes its own window with <code>pygame.display.set_mode()</code>.</p><pre>import pygame
pygame.init()
screen = pygame.display.set_mode((640, 480))
clock = pygame.time.Clock()
running = True
x = 300
while running:
    for event in pygame.event.get():
        if event.type == pygame.QUIT:
            running = False
    keys = pygame.key.get_pressed()
    if keys[pygame.K_RIGHT]: x += 3
    if keys[pygame.K_LEFT]: x -= 3
    screen.fill("midnightblue")
    pygame.draw.rect(screen, "orange", (x, 200, 50, 50))
    pygame.display.flip()
    clock.tick(60)
pygame.quit()</pre><p>Supported: display.set_mode/set_caption/flip, fill/blit/get_rect, draw.rect/circle/line/polygon, image.load for imported images, transform.scale, fonts, Rect collisions, keyboard and mouse events, Clock.tick. Audio, joysticks and native windows are not included. Import a PNG, then <code>pygame.image.load("player.png")</code>.</p>\`,
examples:\`<h2>Try these</h2><h3>Guessing game (Orange + Python)</h3><pre>import random
secret = random.randint(1, 10)
guess = int(input("Guess 1 to 10: "))
claim guess == secret
    Write("Correct!")
reason else
    Write("The number was", secret)
end</pre><h3>Times table</h3><pre>number = 7
each i in range(1, 11)
    Write(number, "x", i, "=", number * i)
end</pre><h3>Catch the coin</h3><pre>canvas(400, 240)
item Player
    x: 40
    y: 100
    width: 30
    height: 30
    colors: "orange"
item Coin
    x: 300
    y: 110
    width: 16
    height: 16
    colors: "gold"
forever
    claim key.down("left")
        Player.x = Player.x - 4
    end
    claim key.down("right")
        Player.x = Player.x + 4
    end
    claim key.down("up")
        Player.y = Player.y - 4
    end
    claim key.down("down")
        Player.y = Player.y + 4
    end
    claim touching(Player, Coin)
        score.add(1)
        sound.play("coin")
        Coin.x = math.randomInt(20, 360)
        Coin.y = math.randomInt(20, 200)
    end
    Draw.clear("midnightblue")
    Draw.item(Coin, Coin.x, Coin.y, Coin.width, Coin.height)
    Draw.item(Player, Player.x, Player.y, Player.width, Player.height)
    Draw.text("Score: " + str(score.value), 10, 22, "white")
end</pre><p>Click the game window, then use the arrow keys.</p>\`};$("helpBody").innerHTML=pages[which]}`);
rep(`<button class="active" data-help="start">Start here</button><button data-help="python">Python basics</button>`,
  `<button class="active" data-help="start">Start here</button><button data-help="orange">Orange keywords</button><button data-help="python">Python power</button>`);

// quick guide and AI instructions
between('<div id="quickGuide" hidden><h2>Orange Quick Guide</h2>', '</div><div class="terminalInput"', `<div id="quickGuide" hidden><h2>Quick guide</h2><p>Write code on the left and press <b>Run</b> (Ctrl + Enter). Suggestions pop up while you type: arrow keys to choose, Enter or Tab to insert.</p><p><b>Orange keywords work here:</b> <code>Write("hi")</code>, <code>claim</code> / <code>reason</code> / <code>reason else</code> … <code>end</code>, <code>repeat(3)</code> … <code>end</code>, <code>each x in list</code> … <code>end</code>, <code>function name()</code> … <code>end</code>, <code>List;(1, 2)</code>, <code>item</code>, <code>Wait(1)</code>, and games with <code>canvas</code>, <code>Draw</code>, <code>forever</code>, <code>key</code>, <code>score</code>.</p><p><b>All of Python works too:</b> <code>if x:</code>, <code>for</code>, <code>def</code>, classes, dictionaries, f-strings, imports and pygame. <code>input("Name: ")</code> asks in the Terminal.</p><p>Open <b>Help</b> for examples, or switch to <b>Orange</b> at the top for lessons and web pages.</p></div><div class="terminalInput"`);
rep('Orange condition syntax is claim (if), reason (elif), and reason else (else).',
  'Orange condition syntax is claim (if), reason (elif), and reason else (else). Orange Python also understands the Orange language keywords: Write(...) to show values (true/false/nil), warn(...), // comments at the start of a line, Orange-style blocks without a colon closed by `end` (claim/reason/reason else, repeat(n) or repeat(test), each x in list, function name(args), forever), stop (break), skip (continue), List;(a, b) lists with add/remove(spot)/length()/contains, item Name followed by `name: value` lines (no end), Wait(seconds), math.random()/math.randomInt(a, b), score.add/set/reset/value, and simple games with canvas(w, h), Draw.clear/rect/circle/line/text/item, key.down/pressed, mouse.x/y/down/clicked, touching(a, b) and sound.play with a name like coin. Python-style blocks with a colon and indentation also work, and both styles can be mixed. Web-page keywords (page, button, when) only work in the separate Orange tab. Prefer Orange keywords for beginners and full Python for advanced code.');

// ---------- 4. new script code ----------
rep('const shim=`', `const ORANGE_PRELUDE=${scriptSafe(prelude)};
const orangeToPython=(()=>{
${translator}
return orangeToPython;
})();
// ----- Orange keyword helpers the Python side calls (see ORANGE_PRELUDE) -----
const orangeStopWaiters=new Set();
const orangePressed=new Set();let orangeClickPending=false,orangeClickedNow=false;
const ORANGE_KEY_NAMES={arrowleft:"left",arrowright:"right",arrowup:"up",arrowdown:"down"," ":"space",enter:"enter",escape:"escape",shift:"shift",tab:"tab",backspace:"backspace"};
window.addEventListener("keydown",e=>{if(!gameCanvas||document.activeElement!==gameCanvas||e.repeat)return;const k=e.key.toLowerCase();orangePressed.add(ORANGE_KEY_NAMES[k]||k);});
window.addEventListener("pointerdown",e=>{if(gameCanvas&&e.target===gameCanvas)orangeClickPending=true;});
window.orangeStopFlag=()=>!!window.__orangeStop;
window.orangeKeyPressed=name=>orangePressed.has(String(name));
window.orangeClicked=()=>orangeClickedNow;
window.orangeEndFrame=()=>{orangePressed.clear();orangeClickedNow=orangeClickPending;orangeClickPending=false;};
window.orangeWarn=text=>writeOutput(text,"warn");
let orangeAudio=null;
function orangeTone(freq,at,dur,type="square",endFreq=freq,vol=0.07){const a=orangeAudio,o=a.createOscillator(),gn=a.createGain();o.type=type;o.frequency.setValueAtTime(freq,a.currentTime+at);if(endFreq!==freq)o.frequency.exponentialRampToValueAtTime(endFreq,a.currentTime+at+dur);gn.gain.setValueAtTime(vol,a.currentTime+at);gn.gain.exponentialRampToValueAtTime(0.0001,a.currentTime+at+dur);o.connect(gn).connect(a.destination);o.start(a.currentTime+at);o.stop(a.currentTime+at+dur+0.02);}
window.orangeSound=(name,a,b)=>{try{orangeAudio=orangeAudio||new (window.AudioContext||window.webkitAudioContext)();if(orangeAudio.state==="suspended")orangeAudio.resume();
 if(name==="beep"){const f=Math.min(20000,Math.max(20,Number(a)||440));orangeTone(f,0,Math.min(5,Math.max(0.02,Number(b)||0.2)));return;}
 if(name==="coin"){orangeTone(988,0,0.08);orangeTone(1319,0.08,0.22);}else if(name==="jump")orangeTone(300,0,0.18,"square",700);else if(name==="hit")orangeTone(220,0,0.18,"sawtooth",70,0.1);else if(name==="win")[523,659,784,1047].forEach((f,i)=>orangeTone(f,i*0.11,0.18));else if(name==="lose")[440,370,311,262].forEach((f,i)=>orangeTone(f,i*0.16,0.22,"triangle",f,0.1));}catch(e){}};
// ----- friendly errors -----
function showOrangeProblems(errors){
 for(const x of errors.slice(0,5)){const card=document.createElement("span");card.className="errCard";const line=src.value.split("\\n")[x.line-1]||"";
  const b=document.createElement("b");b.textContent="Line "+x.line+": ";card.append(b,document.createTextNode(x.msg.replace(/\`/g,"")));
  if(line.trim()){card.append(document.createElement("br"));const c=document.createElement("code");c.textContent=line.trim();card.append(c);}
  consoleEl.append(card);}
 consoleEl.scrollTop=consoleEl.scrollHeight;
}
function friendlyPythonTip(kind,msg,lineText){
 let m;
 if(kind==="NameError"&&(m=/name '(\\w+)' is not defined/.exec(msg)))return "\`"+m[1]+"\` has not been made yet. Create it above this line (like "+m[1]+" = 0), check the spelling and capital letters, or put quotes around it if it is text.";
 if(kind==="TypeError"&&/can only concatenate str|unsupported operand type\\(s\\) for \\+/.test(msg))return "In Python, + cannot join text and a number. Use str(): \\"Score: \\" + str(score), or commas: Write(\\"Score:\\", score).";
 if(kind==="IndentationError"||kind==="TabError")return "Check the spaces at the start of this line. Lines inside a block need to line up.";
 if(/'await' outside|outside async function/.test(msg))return "Wait, forever, input() and clock.tick only work in the main script, not inside a function.";
 if(kind==="SyntaxError"&&/expected ':'/.test(msg))return "Python-style blocks end with a colon. Or write it Orange-style without the colon and close it with end.";
 if(kind==="ZeroDivisionError")return "Check the number you divide by is not 0 first.";
 if(kind==="IndexError")return "That list spot does not exist. Spots start at 0, so a list of 3 has spots 0, 1 and 2.";
 if(kind==="AttributeError")return "That name has nothing called that after the dot. Check the spelling.";
 if(kind==="OrangeTooLong")return "Loops inside a function can't be stopped with the Stop button. Give the loop an end (a stop/break or a condition that becomes false), or move it into the main script.";
 if(kind==="NotImplementedError")return "Switch to the Orange tab at the top for web pages.";
 if(/^\\s*\\S.*\\s\\/\\/\\s/.test(lineText||""))return "In the middle of a line, // means whole-number division in Python. Use # for a comment there.";
 return "";
}
function showPythonError(e){
 const raw=String(e?.message||e);const lines=raw.trim().split("\\n");
 const nums=[...raw.matchAll(/File "<exec>", line (\\d+)/g)].map(x=>Number(x[1]));
 const last=lines[lines.length-1]||raw;const km=/^(\\w+(?:Error|Exception|Exit|Interrupt)?):\\s*([\\s\\S]*)$/.exec(last);
 const kind=km?km[1]:"Error",msg=km?km[2]:last;const lineNo=nums.length?nums[nums.length-1]:0;const lineText=lineNo?(src.value.split("\\n")[lineNo-1]||""):"";
 const card=document.createElement("span");card.className="errCard";const b=document.createElement("b");b.textContent=(lineNo?"Line "+lineNo+" · ":"")+kind;card.append(b,document.createTextNode(": "+msg));
 if(lineText.trim()){card.append(document.createElement("br"));const c=document.createElement("code");c.textContent=lineText.trim();card.append(c);}
 const tip=friendlyPythonTip(kind,msg,lineText);if(tip){card.append(document.createElement("br"));const t=document.createElement("span");t.className="tip";t.textContent="Tip: "+tip;card.append(t);}
 consoleEl.append(card);consoleEl.scrollTop=consoleEl.scrollHeight;publishSharedRunLog((lineNo?"Line "+lineNo+": ":"")+kind+": "+msg,"error");
}
const shim=\``);

// ---------- 5. language switch, menus, divider (end of script) ----------
rep('</script></body></html>', `
// ---------- Orange Studio: language switch, menus, divider ----------
(()=>{
 const STORE="orange-studio-mode";
 const setMode=orange=>{document.body.classList.toggle("orangeMode",orange);$("playgroundBtn").setAttribute("aria-pressed",String(orange));$("pythonBtn").setAttribute("aria-pressed",String(!orange));try{localStorage.setItem(STORE,orange?"orange":"python")}catch(e){}};
 const oldOpen=openPlaygroundTab,oldClose=closePlaygroundTab;
 openPlaygroundTab=function(){oldOpen();setMode(true);};
 closePlaygroundTab=function(){oldClose();setMode(false);setTimeout(()=>src.focus(),0);};
 $("playgroundBtn").replaceWith($("playgroundBtn").cloneNode(true));$("playgroundBtn").addEventListener("click",openPlaygroundTab);
 $("pythonBtn").addEventListener("click",closePlaygroundTab);
 try{if(localStorage.getItem(STORE)==="orange")openPlaygroundTab();}catch(e){}
 // menus: one open at a time, close after choosing, close on outside click / Esc
 const menus=[...document.querySelectorAll("header details.menu")];
 const place=d=>{const r=d.querySelector("summary").getBoundingClientRect(),p=d.querySelector(".menuPanel");p.style.top=(r.bottom)+"px";p.style.left=Math.min(r.left,window.innerWidth-220)+"px";};
 menus.forEach(d=>{d.addEventListener("toggle",()=>{if(d.open){menus.forEach(o=>{if(o!==d)o.open=false});place(d);}});d.querySelectorAll(".menuPanel button").forEach(b=>b.addEventListener("click",()=>{d.open=false;}));});
 document.addEventListener("click",e=>{menus.forEach(d=>{if(d.open&&!d.contains(e.target))d.open=false;});});
 document.addEventListener("keydown",e=>{if(e.key==="Escape")menus.forEach(d=>{if(d.open){d.open=false;d.querySelector("summary").focus();}});});
 window.addEventListener("resize",()=>menus.forEach(d=>{if(d.open)place(d);}));
 // divider between code and output
 const split=$("studioSplitter"),main=split.parentElement,KEY="orange-studio-split";
 const set=p=>{p=Math.min(80,Math.max(20,p));main.style.setProperty("--left",p+"%");return p;};
 let pct=50;try{const v=Number(localStorage.getItem(KEY));if(v)pct=set(v);}catch(e){}
 const save=()=>{try{localStorage.setItem(KEY,String(pct))}catch(e){}};
 split.addEventListener("pointerdown",e=>{e.preventDefault();split.setPointerCapture(e.pointerId);split.classList.add("drag");const r=main.getBoundingClientRect();const move=ev=>{pct=set((ev.clientX-r.left)/r.width*100);highlight();};const up=()=>{split.classList.remove("drag");split.removeEventListener("pointermove",move);split.removeEventListener("pointerup",up);save();};split.addEventListener("pointermove",move);split.addEventListener("pointerup",up);});
 split.addEventListener("keydown",e=>{if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;e.preventDefault();pct=set(pct+(e.key==="ArrowLeft"?-5:5));save();});
 split.addEventListener("dblclick",()=>{pct=set(50);save();});
 highlight();runLiveDiagnostics();
})();
</script></body></html>`);

writeFileSync(here('./Orange_Studio.html'), s);
console.log('wrote studio/Orange_Studio.html', s.length, 'bytes');
