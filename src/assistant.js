import { run, OrangeSyntaxError, OrangeRuntimeError } from './index.js';
import { explain, closestNames } from './help.js';
import { KEYWORD_DOCS, MEMBER_DOCS, LIST_METHOD_DOCS } from './docs.js';
import { LESSONS } from './lessons.js';

// Orange's built-in helper. It follows rules (no outside AI): it looks at the question, at the code
// in the editor, and answers from Orange's own docs, lessons and error explanations.
//
//   answer(question, { code, problem, ideas, lastIntent })  ->  { text, intent }
//
// `text` is plain text; code is written inside ``` fences so the playground can show Insert buttons.

const fence = (code) => '```orange\n' + code.replace(/\n$/, '') + '\n```';

// ---------- ideas / starter programs (each one really runs) ----------
export const IDEAS = [
  { name: 'A dice roller', tip: 'Wait pauses for a second, and math.randomInt picks the number.',
    code: 'Write("Rolling the dice...")\nWait(1)\nroll = math.randomInt(1, 6)\nWrite("You rolled a", roll)\nclaim roll == 6\n  Write("A six! Lucky!")\nend' },
  { name: 'A click counter web page', tip: 'when runs its lines every time the button is clicked.',
    code: 'page("Counter")\nheading("Click counter")\nshown = text("Clicks: 0")\nplus = button("Click me")\ncount = 0\nwhen plus\n  count = count + 1\n  shown.text = "Clicks: " + count\nend' },
  { name: 'Move a square with the arrow keys', tip: 'forever runs once per frame. Click outside the editor, then hold an arrow key.',
    code: 'canvas(320, 200)\nx = 140\ny = 80\nforever\n  claim key.down("left")\n    x = x - 4\n  end\n  claim key.down("right")\n    x = x + 4\n  end\n  claim key.down("up")\n    y = y - 4\n  end\n  claim key.down("down")\n    y = y + 4\n  end\n  Draw.clear("black")\n  Draw.rect(x, y, 40, 40, "orange")\nend' },
  { name: 'Catch the coin (a small game)', tip: 'touching(a, b) is true when two items overlap, and score keeps the points.',
    code: 'canvas(400, 240)\nitem Player\n  x: 40\n  y: 100\n  width: 30\n  height: 30\n  colors: "orange"\n\nitem Coin\n  x: 300\n  y: 110\n  width: 16\n  height: 16\n  colors: "gold"\n\nforever\n  claim key.down("left")\n    Player.x = Player.x - 4\n  end\n  claim key.down("right")\n    Player.x = Player.x + 4\n  end\n  claim key.down("up")\n    Player.y = Player.y - 4\n  end\n  claim key.down("down")\n    Player.y = Player.y + 4\n  end\n  claim touching(Player, Coin)\n    score.add(1)\n    sound.play("coin")\n    Coin.x = math.randomInt(20, 360)\n    Coin.y = math.randomInt(20, 200)\n  end\n  Draw.clear("midnightblue")\n  Draw.item(Coin, Coin.x, Coin.y, Coin.width, Coin.height)\n  Draw.item(Player, Player.x, Player.y, Player.width, Player.height)\n  Draw.text("Score: " + score.value, 10, 22, "white")\nend' },
  { name: 'A bouncing ball', tip: 'The ball moves by dx and dy each frame, and flips direction at the walls.',
    code: 'canvas(300, 200)\nx = 150\ny = 100\ndx = 3\ndy = 2\nforever\n  x = x + dx\n  y = y + dy\n  claim x < 10 or x > 290\n    dx = 0 - dx\n    sound.play("hit")\n  end\n  claim y < 10 or y > 190\n    dy = 0 - dy\n    sound.play("hit")\n  end\n  Draw.clear("black")\n  Draw.circle(x, y, 10, "tomato")\nend' },
  { name: 'A countdown', tip: 'repeat with a test keeps going while the test is true.',
    code: 'n = 5\nrepeat(n > 0)\n  Write(n)\n  Wait(1)\n  n = n - 1\nend\nWrite("Liftoff!")' },
  { name: 'A times table', tip: 'each goes through a list one value at a time.',
    code: 'each n in List;(1, 2, 3, 4, 5)\n  Write(n, "x 7 =", n * 7)\nend' },
  { name: 'A colour changing page', tip: 'style changes how something looks. It works inside when too.',
    code: 'page("Colours")\ntitle = heading("Pick a colour")\nred = button("Red")\nblue = button("Blue")\nwhen red\n  style(title, "color", "crimson")\nend\nwhen blue\n  style(title, "color", "royalblue")\nend' },
];

// ---------- checking the person's code ----------
const noop = () => {};
const quietHost = {
  canvas: noop, draw: noop, sound: noop,
  keys: { down: () => false, pressed: () => false },
  mouse: () => ({ x: 0, y: 0, down: false, clicked: false }),
  page: { title: noop, add: noop, update: noop, style: noop },
};

// Runs the code quietly and returns an explanation of the first problem, or null if it ran fine.
export function diagnose(code) {
  if (!code || !code.trim()) return null;
  try {
    run(code, { out: noop, host: quietHost, maxDepth: 400, maxSteps: 300000, maxFrames: 40 });
    return null;
  } catch (e) {
    if (!(e instanceof OrangeSyntaxError || e instanceof OrangeRuntimeError)) return null;
    if (/without a `stop`/.test(e.message)) return null; // forever is meant to go on
    return explain(e, code);
  }
}

function formatProblem(x, code) {
  const where = x.line ? ` on line ${x.line}` : '';
  const out = [`I found a problem${where}: ${x.title.replace(/`/g, '')}.`, `Orange says: \`${x.message}\``];
  if (x.excerpts.length) out.push(x.excerpts.map((e) => `Line ${e.line}: \`${e.text.trim()}\`${e.note ? ' (' + e.note + ')' : ''}`).join('\n'));
  out.push('How to fix it:\n' + x.fixes.map((f) => '- ' + f).join('\n'));
  if (x.example) out.push('Here is a small example that works:\n' + fence(x.example));
  return out.join('\n\n');
}

// ---------- explaining code line by line ----------
const clip = (s, n = 46) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function describeLine(raw, stack, line, state) {
  const t = raw.trim();
  if (!t) return null;
  let m;
  if (t.startsWith('//')) return 'a comment. Orange ignores it; it is a note for people.';
  if (/^important;\(/.test(t)) { stack.push({ what: 'important;( )', line }); return 'important;( runs first, before the rest of the script. If something in it fails, the script does not start.'; }
  if (t === ')' && stack.length && stack[stack.length - 1].what === 'important;( )') { const o = stack.pop(); return `closes the important;( from line ${o.line}.`; }
  if ((m = /^Write\.(\w+)\((.*)\)$/.exec(t))) return `saves a message with the label ${m[1]} without showing it yet. show:Write.${m[1]} shows it later.`;
  if ((m = /^show:Write\.(\w+)/.exec(t))) return `shows the message that was saved as Write.${m[1]}.`;
  if ((m = /^Write\((.*)\)$/.exec(t))) return `shows ${m[1] ? clip(m[1]) : 'an empty line'} in the output.`;
  if ((m = /^warn\((.*)\)$/.exec(t))) return `shows a yellow warning: ${clip(m[1])}.`;
  if ((m = /^function\s+(\w+)\s*\(([^)]*)\)/.exec(t))) { stack.push({ what: 'function', line }); return `makes your own command called ${m[1]}` + (m[2].trim() ? `, which takes the inputs ${m[2].trim()}.` : ', which takes no inputs.') + ' The lines below are what it does, until its end.'; }
  if ((m = /^return\b\s*(.*)$/.exec(t))) return m[1] ? `gives ${clip(m[1])} back from the function, and leaves it.` : 'leaves the function.';
  if ((m = /^repeat\((.*)\)$/.exec(t))) { stack.push({ what: 'repeat', line }); return /^\d+$/.test(m[1].trim()) ? `repeats the lines below ${m[1].trim()} times.` : `keeps repeating the lines below while ${clip(m[1])} is true.`; }
  if (t === 'forever') { stack.push({ what: 'forever', line }); return 'repeats the lines below again and again, once per frame, until a stop.'; }
  if ((m = /^each\s+(\w+)\s+in\s+(.*)$/.exec(t))) { stack.push({ what: 'each', line }); return `goes through ${clip(m[2])} one value at a time; ${m[1]} is the current value.`; }
  if ((m = /^claim\s+(.*)$/.exec(t))) { stack.push({ what: 'claim', line }); return `checks if ${clip(m[1])}. If it is true, the lines below run.`; }
  if (/^reason\s+else$/.test(t)) return 'if none of the checks above were true, the lines below run.';
  if ((m = /^reason\s+(.*)$/.exec(t))) return `if the checks above were not true, checks if ${clip(m[1])}.`;
  if (t === 'end') { const o = stack.pop(); state.inItem = false; return o ? `closes the ${o.what} from line ${o.line}.` : 'an end with nothing to close (this is a mistake).'; }
  if (t === 'stop') return 'leaves the loop right now.';
  if (t === 'skip') return 'jumps to the next turn of the loop.';
  if ((m = /^item\s+(\w+)/.exec(t))) { state.inItem = true; return `makes an item called ${m[1]}. The lines right under it, written name: value, are its properties. It needs no end.`; }
  if ((m = /^(\w+)\s*:\s*(.*)$/.exec(t)) && state.inItem) return `gives the item a property ${m[1]} with the value ${clip(m[2])}.`;
  state.inItem = false;
  if ((m = /^when\s+(\w+)/.exec(t))) { stack.push({ what: 'when', line }); return `when ${m[1]} is clicked, the lines below run.`; }
  if ((m = /^Wait\((.*)\)$/.exec(t))) return `pauses the script for ${clip(m[1])} seconds.`;
  if ((m = /^canvas\((.*)\)$/.exec(t))) return `makes the drawing area (width, height) = ${m[1]}.`;
  if ((m = /^Draw\.(\w+)\((.*)\)$/.exec(t))) {
    const what = { clear: 'fills the whole canvas with a colour', rect: 'draws a rectangle (x, y, width, height, colour)', circle: 'draws a circle (x, y, radius, colour)', line: 'draws a line', text: 'writes text on the canvas', item: 'draws an item using its colours' }[m[1]];
    return what ? `${what}.` : `calls Draw.${m[1]}.`;
  }
  if ((m = /^score\.(\w+)\(/.exec(t))) return `${{ add: 'adds to', set: 'sets', reset: 'resets' }[m[1]] || 'changes'} the score.`;
  if (/^sound\./.test(t)) return 'plays a sound.';
  if ((m = /^style\((.*)\)$/.exec(t))) return `changes how something looks: ${clip(m[1])}.`;
  if ((m = /^(\w+)\[(.+)\]\s*=\s*(.*)$/.exec(t))) return `puts ${clip(m[3])} into spot ${m[2]} of the list ${m[1]}.`;
  if ((m = /^(\w+)\.(\w+)\s*=\s*(.*)$/.exec(t))) return `changes ${m[2]} of ${m[1]} to ${clip(m[3])}.`;
  if ((m = /^(\w+)\s*=\s*(.*)$/.exec(t))) {
    const v = m[2].trim();
    let what = `to ${clip(v)}`;
    let verb = 'sets';
    if (/^List;\(/.test(v)) what = `to a list ${clip(v)}`;
    else if ((/^(page|heading|text|button|link|image)\(/.exec(v))) { const k = /^(\w+)/.exec(v)[1]; what = `to a new ${k === 'page' ? 'web page' : k} on the page`; }
    else if (/^math\.random/.test(v)) what = `to a random number (${clip(v)})`;
    return `${verb} the variable ${m[1]} ${what}. (If ${m[1]} already exists it is changed.)`;
  }
  if ((m = /^(\w+)\((.*)\)$/.exec(t))) return `calls the function ${m[1]}${m[2].trim() ? ' with ' + clip(m[2]) : ''}.`;
  return null;
}

export function explainCode(code) {
  const lines = code.split('\n');
  const stack = [];
  const state = { inItem: false };
  const out = [];
  lines.forEach((raw, i) => {
    const d = describeLine(raw, stack, i + 1, state);
    if (d === null && raw.trim()) out.push(`Line ${i + 1}: \`${clip(raw.trim(), 60)}\` - I am not sure what this line does.`);
    else if (d) out.push(`Line ${i + 1}: \`${clip(raw.trim(), 60)}\` - ${d}`);
  });
  return out.join('\n');
}

// ---------- topics ----------
const lesson = (i) => `${LESSONS[i].text}\n\n${fence(LESSONS[i].code)}`;
const TOPICS = [
  { re: /\b(3\s?-?d|three d|realistic|graphics engine|photo ?realistic)\b/, intent: '3d', make: () => 'Orange cannot do 3D yet. Right now it draws flat 2D shapes, which is enough for real games (moving things, touching, score, sound). 3D needs a camera, lights and models, so it is better to add it later, after the basics feel easy.\n\nFor now try 2D: ask me for "a game idea".' },
  { re: /(==|=\s*vs|equal sign|double equals|difference between)/, intent: 'equals', make: () => 'One = puts a value into a variable: points = 5.\nTwo == asks a question: is points equal to 5? It is true or false, so you use it in a claim.\n\n' + fence('points = 5\nclaim points == 5\n  Write("five!")\nend') },
  { re: /\b(why|when|where|what)\b.*\bend\b|\bneed (an |the )?end\b|\bwhat is end\b|\bwhat does end\b|\bend\b.*\b(for|mean|do)\b/, intent: 'end', make: () => 'end closes a block of lines. These need one: function, repeat, each, claim, forever and when. A claim with reason and reason else needs only one end at the very bottom. An item does not need an end: it stops by itself.\n\n' + fence('repeat(2)\n  claim true\n    Write("hi")\n  end\nend') },
  { re: /\b(colou?r|hex|rgb|paint|shade)/, intent: 'colors', make: () => lesson(8) },
  { re: /\b(item|items|propert(y|ies)|object)\b/, intent: 'items', make: () => lesson(6) },
  { re: /\b(page|website|web site|webpage|button|click|heading|link|image|html)\b/, intent: 'web', make: () => lesson(10) },
  { re: /\b(game|move|moving|arrow|keyboard|key|draw|canvas|shape|circle|square|rectangle|animation|animate|frame|forever|touch|touching)/, intent: 'game', make: () => lesson(9) },
  { re: /\b(random|chance|dice|die|roll|wait|pause|delay|sleep|seconds)\b/, intent: 'chance', make: () => lesson(7) },
  { re: /\b(list|lists|array|each)\b/, intent: 'lists', make: () => lesson(4) },
  { re: /\b(function|functions|return|parameter|input|inputs|command)\b/, intent: 'functions', make: () => lesson(5) },
  { re: /\b(loop|loops|repeat|again|times|while|stop|skip)\b/, intent: 'loops', make: () => lesson(3) },
  { re: /\b(if|else|decision|decide|condition|claim|reason|compare|and|or|not)\b/, intent: 'claims', make: () => lesson(2) },
  { re: /\b(variable|variables|remember|store|keep a value|name)\b/, intent: 'variables', make: () => lesson(1) },
  { re: /\b(show|print|display|output|say|message|write|warn)\b/, intent: 'write', make: () => lesson(0) },
  { re: /\b(score|points)\b/, intent: 'score', make: () => 'score is a built-in counter: score.add(10), score.set(0), score.reset(), and score.value to read it.\n\n' + fence('score.add(10)\nscore.add(5)\nWrite("Score:", score.value)') },
  { re: /\b(sound|music|beep|noise)\b/, intent: 'sound', make: () => 'sound.beep(pitch, seconds) makes a tone, and sound.play("coin") plays a ready-made sound: coin, jump, hit, win or lose.\n\n' + fence('sound.play("coin")\nsound.beep(440, 0.3)') },
];

// Words that count as a keyword lookup when someone asks "what does X do".
const KW_SKIP = new Set(['in', 'and', 'or', 'not', 'else', 'true', 'false', 'colors']); // `colors` has its own lesson
function keywordsIn(q) {
  const found = [];
  for (const w of Object.keys(KEYWORD_DOCS)) {
    if (KW_SKIP.has(w)) continue;
    if (new RegExp(`(^|[^A-Za-z0-9_])${w}(?![A-Za-z0-9_])`, 'i').test(q)) found.push(w);
  }
  return found;
}
function memberIn(q) {
  const m = /\b(math|textservice|networkservice|userservice|Draw|key|mouse|sound|score)\.(\w+)/i.exec(q);
  if (!m) return null;
  const svc = Object.keys(MEMBER_DOCS).find((k) => k.toLowerCase() === m[1].toLowerCase());
  const d = svc && MEMBER_DOCS[svc][m[2]];
  return d ? { svc, name: m[2], d } : null;
}
function keywordAnswer(w) {
  const d = KEYWORD_DOCS[w];
  return `${w}: ${d.summary}\n\nExample:\n${fence(d.example)}`;
}

// A rough search through the docs when nothing else matched.
function searchDocs(q) {
  const STOP = new Set(['what', 'this', 'that', 'with', 'from', 'have', 'does', 'your', 'about', 'make', 'would', 'there', 'they', 'when', 'which', 'where', 'should', 'could', 'into', 'some', 'tell', 'like', 'know', 'then', 'than', 'also', 'much', 'many', 'the', 'capital']);
  const words = [...new Set(q.toLowerCase().match(/[a-z]{4,}/g) || [])].filter((w) => !STOP.has(w));
  if (!words.length) return [];
  const scored = Object.entries(KEYWORD_DOCS).map(([w, d]) => {
    const hay = (w + ' ' + d.summary).toLowerCase();
    return { w, score: words.filter((x) => hay.includes(x)).length };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, 2).map((x) => x.w);
}

const SUGGESTIONS = '- "Explain my code"\n- "Why is my code not working?"\n- "How do I make a list?"\n- "What does claim do?"\n- "Give me an idea"\n- "How do colors work?"';

export function answer(question, ctx = {}) {
  const q = String(question || '').trim();
  const low = q.toLowerCase();
  const code = ctx.code || '';
  const done = (text, intent) => ({ text, intent });

  if (!q) return done('Type a question, or press one of the buttons.', 'empty');
  if (/^(hi|hello|hey|yo|hola|sup)\b/.test(low) && q.length < 25) return done("Hi! I'm Orange. Ask me about your code, an error, a keyword, or for an idea to build.\n\nTry:\n" + SUGGESTIONS, 'greeting');
  if (/^(thanks|thank you|thx|ty|cool|nice|great|awesome)\b/.test(low)) return done("You're welcome! Keep going. Change a number, run it, and see what happens. That is the best way to learn.", 'thanks');
  if (/(what can you do|who are you|what are you|how do you work|are you (an )?ai|are you real)/.test(low) || /^help( me)?[.!?]*$/.test(low)) {
    return done("I'm Orange, the helper built into this playground. I follow Orange's own rules, so I know the language really well, but I am not a general chatbot and I do not connect to any other AI.\n\nI can:\n- explain your code line by line\n- find what is wrong and show how to fix it\n- explain any keyword with an example\n- give you ideas and starter programs\n- teach colours, lists, functions, games and pages\n\nTry:\n" + SUGGESTIONS, 'about');
  }

  // explain the person's code
  if (/(explain|walk me through|line by line|what does (my|this|the) (code|program|script)|understand (my|this) code|what is (my|this) code)/.test(low) && !/\b(error|message)\b/.test(low)) {
    if (!code.trim()) return done('The editor is empty, so there is nothing to explain yet. Type some code, or open Help > Learn and press Try it on a lesson. Then ask me again.', 'explain');
    const problem = diagnose(code);
    let text = 'Here is what your code does, line by line:\n\n' + explainCode(code);
    text += problem ? '\n\nBy the way, I ran it and found a problem' + (problem.line ? ' on line ' + problem.line : '') + ': ' + problem.title.replace(/`/g, '') + '. Ask me "why is it not working?" and I will help fix it.' : '\n\nI also ran it quietly and it works with no errors.';
    return done(text, 'explain');
  }

  // errors and fixing
  if (/(error|wrong|broken|\bbug\b|not working|doesn'?t work|does not work|\bfix\b|problem|crash|\bfail|mistake|doesn'?t run|won'?t run|nothing happens|stuck|help me with my code)/.test(low)) {
    if (!code.trim()) return done('The editor is empty, so I have nothing to check. Type some code (or press Try it on a lesson), then ask me again.', 'fix');
    const x = ctx.problem || diagnose(code);
    if (x) return done(formatProblem(x, code), 'fix');
    return done('I ran your code quietly and found no errors, so it runs. If it does something different from what you wanted, tell me what you expected. Common reasons:\n- = changes a variable, but == compares two values.\n- Lists start at spot 0, not 1.\n- A claim only runs its lines when the test is true.\n- Changes after a Wait or inside a forever happen later, one frame at a time.', 'fix');
  }

  // ideas
  if (/(\bidea|what (can|should) i (make|build|do)|\bproject\b|something (fun|cool)|inspire|bored|another one|\bmore\b|next one|surprise me)/.test(low)) {
    const n = ctx.ideas || 0;
    const it = IDEAS[n % IDEAS.length];
    return done(`Idea: ${it.name}.\n\n${it.tip}\n\n${fence(it.code)}\n\nPress Run it, then change numbers and colours to make it yours. Ask for "another idea" for more.`, 'idea');
  }
  const make = /\b(make|create|build|write|code|show me|give me)\b/.test(low);
  if (make) {
    const pick = (i) => { const it = IDEAS[i]; return done(`Here is ${it.name.toLowerCase()}.\n\n${it.tip}\n\n${fence(it.code)}`, 'template'); };
    if (/\b(bounce|bouncing|ball)\b/.test(low)) return pick(4);
    if (/\b(dice|die)\b/.test(low)) return pick(0);
    if (/\b(counter|click counter)\b/.test(low)) return pick(1);
    if (/\b(countdown|timer)\b/.test(low)) return pick(5);
    if (/\b(table|times table)\b/.test(low)) return pick(6);
    if (/\b(game|coin|catch)\b/.test(low)) return pick(3);
    if (/\b(move|square|arrow)\b/.test(low)) return pick(2);
    if (/\b(page|website|web ?site)\b/.test(low)) return pick(7);
  }

  // what does <keyword> do
  const asksWhat = /(what (is|does|are)|explain|meaning|tell me about|\bmean)/.test(low);
  const mem = memberIn(q);
  if (mem) return done(`${mem.d.sig}\n${mem.d.summary}\n\nExample:\n${fence(KEYWORD_DOCS[mem.svc] ? KEYWORD_DOCS[mem.svc].example : mem.d.sig)}`, 'keyword');
  const kws = keywordsIn(q);
  const exact = kws.filter((w) => w === q.replace(/[?.!]/g, '').trim() || new RegExp(`\\b${w}\\b`).test(q));
  if (exact.length && (asksWhat || exact.length === 1 && q.split(/\s+/).length <= 3)) {
    const w = exact.sort((a, b) => b.length - a.length)[0];
    return done(keywordAnswer(w), 'keyword');
  }

  // teaching topics
  for (const t of TOPICS) {
    if (t.re.test(low)) return done(t.make() + '\n\nOpen Help > Learn for all the lessons, or ask me anything else.', t.intent);
  }
  if (kws.length) return done(keywordAnswer(kws.sort((a, b) => b.length - a.length)[0]), 'keyword');

  // a rough search
  const near = searchDocs(low);
  if (near.length) return done("I'm not sure I understood, but these might help:\n\n" + near.map(keywordAnswer).join('\n\n') + '\n\nYou can also ask in a different way.', 'search');

  // a name that looks like a typo of a keyword
  const typo = (low.match(/[a-z]{3,}/g) || []).map((w) => closestNames(w, '').find((n) => KEYWORD_DOCS[n])).find(Boolean);
  if (typo) return done(`Did you mean ${typo}?\n\n${keywordAnswer(typo)}`, 'search');

  return done("I'm not sure about that one. I am Orange's built-in helper, so I know Orange well but not everything. Try asking something like:\n" + SUGGESTIONS, 'unknown');
}
