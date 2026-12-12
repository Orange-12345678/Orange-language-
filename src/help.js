import { OrangeSyntaxError } from './lexer.js';
import { KEYWORDS } from './keywords.js';
import { COLOR_NAMES } from './colors.js';

// Turns an Orange error into a friendly explanation:
// { kind, title, message, line, col, excerpts: [{ line, text, caret?, note? }], fixes: [text], example }

const KEYWORD_LIST = Object.keys(KEYWORDS);

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
}

// Names in the source (variables, functions, items) that are close to `word`.
export function closestNames(word, src) {
  const names = new Set(src.replace(/\/\/.*|"(?:[^"\\\n]|\\.)*"/g, ' ').match(/[A-Za-z_][A-Za-z0-9_]*/g) || []);
  const pool = [...names, ...KEYWORD_LIST].filter((n) => n !== word);
  const limit = word.length <= 4 ? 1 : 2;
  return pool
    .map((n) => ({ n, d: n.toLowerCase() === word.toLowerCase() ? 0 : distance(n.toLowerCase(), word.toLowerCase()) }))
    .filter((x) => x.d <= limit)
    .sort((a, b) => a.d - b.d)
    .map((x) => x.n)
    .slice(0, 3);
}

function findFunction(name, src) {
  const m = new RegExp(`^\\s*function\\s+${name}\\s*\\(([^)]*)\\)`, 'm').exec(src);
  return m ? `function ${name}(${m[1].trim()})` : null;
}

const q = (s) => `\`${s}\``;

// Each rule: [pattern, (match, ctx) => { title, fixes, example?, related? }]
const SYNTAX_RULES = [
  [/^missing `end` for the (.+?) that started on line (\d+)/, (m) => ({
    title: 'A block is missing its `end`',
    related: { line: Number(m[2]), note: `this ${m[1]} starts here and never ends` },
    fixes: [
      `Add a line with just ${q('end')} where the ${m[1]} should finish (after its last line).`,
      'Every function, repeat, each, claim, forever and when needs exactly one `end`. A claim with reason / reason else still needs only one. (An item does not need an end.)',
      'If you already have an `end`, check that an inner block is not using it up.',
    ],
    example: 'repeat(3)\n  Write("hi")\nend',
  })],
  [/^missing `\)` for the important/, () => ({
    title: 'important;( is not closed',
    fixes: ['Add a `)` on its own line after the last line inside important;( ... ).'],
    example: 'important;(\n  name = "Orange"\n)',
  })],
  [/^this `end` has nothing to close/, (m, ctx) => {
    // a keyword typed with the wrong capital letters (like REPEAT) is not seen as a block start
    const wrong = [];
    ctx.src.split('\n').forEach((ln, i) => {
      const w = /^\s*([A-Za-z]+)/.exec(ln);
      const k = w && ['function', 'repeat', 'each', 'claim', 'forever', 'when'].find((o) => o === w[1].toLowerCase());
      if (k && w[1] !== k) wrong.push(`Line ${i + 1} starts with \`${w[1]}\`, but keywords must be typed exactly as \`${k}\` (all small letters).`);
    });
    return {
    title: wrong.length ? 'A keyword has the wrong capital letters' : 'An extra `end`',
    fixes: [
      ...wrong,
      'Delete this `end`, or add the opener it should close (function, repeat, each, claim, forever or when).',
      'An item does not need an end: it stops by itself, so an end written under an item is extra.',
      'Remember a claim / reason / reason else group has just one `end` at the very bottom, not one per branch.',
    ],
    example: 'claim 1 > 2\n  Write("a")\nreason else\n  Write("b")\nend',
    };
  }],
  [/^this text is missing its closing "/, () => ({
    title: 'Text is not closed',
    fixes: ['Put a closing " at the end of the text, on the same line.', 'Text can not run over two lines; use "\\n" inside it for a new line.'],
    example: 'Write("Hello")',
  })],
  [/^unknown escape/, () => ({
    title: 'Unknown backslash code in text',
    fixes: ['Only \\n (new line), \\t (tab), \\" (a quote) and \\\\ (a backslash) work after a backslash in text.'],
    example: 'Write("She said \\"hi\\"")',
  })],
  [/^I don't know what `(.+?)` means here/, (m) => ({
    title: /[\u201c\u201d\u2018\u2019]/.test(m[1]) ? 'Curly quotes instead of straight quotes' : 'A character Orange does not know',
    fixes: /[\u201c\u201d\u2018\u2019]/.test(m[1])
      ? ['Orange needs straight quotes: " (not “ or ”). Curly quotes come from phones and word processors.', 'Delete the curly quote and type a straight " with your keyboard.']
      : [
        `Remove ${q(m[1])}, or put it inside text like "${m[1]}" if you wanted to show it.`,
        m[1] === '!' ? 'For "not equal" write != ; to flip true/false use the word not.' : m[1] === '&' || m[1] === '|' ? 'Use the words and / or instead of & and |.' : 'Check for a typo, or a strange character pasted from another program.',
      ],
  })],
  [/^`(.+?)` is a reserved word, so it can't be used as (.+)/, (m) => ({
    title: `${q(m[1])} is already an Orange keyword`,
    fixes: [`Pick another name, like ${q(m[1] + 'Value')} or ${q('my' + m[1][0].toUpperCase() + m[1].slice(1))}.`, 'Keywords have special jobs, so they can not be used as names of variables, functions or inputs.'],
  })],
  [/^expected `\(` (.+?), but found/, (m) => ({
    title: 'A `(` is missing',
    fixes: [`Put ${q('(')} ${m[1]}, like Write("hi") or repeat(3).`],
    example: 'Write("hi")',
  })],
  [/^expected `\)` (.+?), but found/, (m) => ({
    title: 'A `)` is missing',
    fixes: [`Put ${q(')')} ${m[1]}. Every ( needs a matching ).`, 'Count your brackets on this line: they must come in pairs.'],
  })],
  [/^expected `(.)` (.+?), but found/, (m) => ({
    title: `A ${q(m[1])} is missing`,
    fixes: [`Put ${q(m[1])} ${m[2]}.`],
  })],
  [/^expected the end of the line, but found/, () => ({
    title: 'Two commands on one line',
    fixes: [
      'Put each command on its own line.',
      'If you meant to join text, use + (like "Hi " + name); if you wanted a list, use List;(1, 2, 3) with commas.',
      'A missing comma between inputs can cause this too: Draw.rect(1, 2, 3, 4, "red").',
    ],
  })],
  [/^expected a value, but found/, () => ({
    title: 'A value is missing',
    fixes: [
      'Put a number, text, true/false, nil, a variable name or a List;(...) here.',
      'Check the line does not end in the middle, like x = or 5 +.',
      'A keyword (like end or claim) can not be used as a value.',
    ],
    example: 'x = 5\nname = "Sam"',
  })],
  [/^`reason` must come after a `claim`/, () => ({
    title: '`reason` without a `claim`',
    fixes: ['Start with a claim line, then use reason / reason else below it.'],
    example: 'claim x > 5\n  Write("big")\nreason else\n  Write("small")\nend',
  })],
  [/^`else` can only be used as `reason else`/, () => ({
    title: '`else` on its own',
    fixes: ['Orange has no plain else: write reason else.'],
    example: 'claim x > 5\n  Write("big")\nreason else\n  Write("small")\nend',
  })],
  [/^nothing can come after `reason else`/, () => ({
    title: '`reason else` must be last',
    fixes: ['Move any other reason lines above `reason else`.'],
  })],
  [/^`important;\(` has to be written in the main script/, () => ({
    title: 'important;( is in the wrong place',
    fixes: ['Move the whole important;( ... ) block out of the function, repeat, claim or other block, and put it in the main script. It can be on any line there.'],
    example: 'important;(\n  name = "Orange"\n)\nWrite(name)',
  })],
  [/^`(stop|skip)` can only be used inside a repeat or each/, (m) => ({
    title: `${q(m[1])} is outside a loop`,
    fixes: [`Use ${q(m[1])} only inside repeat, each or forever.`, 'A function can not stop or skip a loop outside of itself; return a value and decide outside.'],
    example: 'repeat(5)\n  stop\nend',
  })],
  [/^`(Wait|forever)` can only be used in the main script/, (m) => ({
    title: `${q(m[1])} can not pause here`,
    fixes: [`Move ${q(m[1])} out of the function / when and put it in the main script (it may be inside repeat, each or claim).`, 'Tip: let a function do one quick job and keep the timing in the main script.'],
    example: 'function jump()\n  Write("jump!")\nend\njump()\nWait(1)\njump()',
  })],
  [/^expected `:` after `(colors|material|texture)`/, (m) => ({
    title: 'An item line needs a colon',
    fixes: [`Write it as ${m[1]}: "value" (a name, a colon, a value).`],
    example: 'item Crate\n  colors: "brown"\n  material: "wood"',
  })],
  [/^the item `(.+?)` already has `(.+?)`/, (m) => ({
    title: `${q(m[2])} was given twice`,
    fixes: [`Delete one of the ${q(m[2])} lines inside ${m[1]}.`],
  })],
  [/^expected `in` after/, () => ({
    title: '`each` needs `in`',
    fixes: ['Write each name in list.'],
    example: 'each n in List;(1, 2, 3)\n  Write(n)\nend',
  })],
  [/^after `show:`/, () => ({
    title: '`show:` needs a saved Write',
    fixes: ['Save with Write.1("hi") first, then write show:Write.1'],
    example: 'Write.1("Hi")\nshow:Write.1',
  })],
  [/^expected a label after the dot/, () => ({
    title: 'Write needs a label after the dot',
    fixes: ['Use a number or a name: Write.1("x") or Write.intro("x").'],
  })],
  [/^this line does nothing/, () => ({
    title: 'This line does nothing',
    fixes: ['Start the line with a command (Write, claim, repeat ...) or a name followed by = to make a variable.'],
    example: 'score = 0',
  })],
  [/^you can only put a value into/, () => ({
    title: 'Can not put a value there',
    fixes: ['Use a plain name (x = 5), a list spot (list[0] = 5) or an item property (Crate.colors = "red") on the left of the =.'],
  })],
  [/^the input `(.+?)` is used twice/, (m) => ({
    title: 'Same input name twice',
    fixes: [`Give each input of the function its own name; ${q(m[1])} appears two times.`],
  })],
];

const RUNTIME_RULES = [
  [/^I don't know `(.+?)` yet/, (m, ctx) => {
    const close = closestNames(m[1], ctx.src);
    return {
      title: `${q(m[1])} has not been created`,
      fixes: [
        ...(close.length ? [`Did you mean ${close.map(q).join(' or ')}? Names must match exactly, including capital letters.`] : []),
        `Create it first, above this line. A variable can hold anything: ${m[1]} = 0 (a number), ${m[1]} = "hello there" (text), or ${m[1]} = true.`,
        'A variable made inside a function only exists inside that function.',
      ],
      example: `${m[1]} = "hello"\nWrite(${m[1]})`,
    };
  }],
  [/^I don't know a function called `(.+?)`/, (m, ctx) => {
    const close = closestNames(m[1], ctx.src);
    return {
      title: `No function called ${q(m[1])}`,
      fixes: [
        ...(close.length ? [`Did you mean ${close.map(q).join(' or ')}?`] : []),
        `Make it first with: function ${m[1]}() ... end (it must come before the line that uses it).`,
      ],
    };
  }],
  [/^`(.+?)` needs (.+?), but got (\d+)/, (m, ctx) => {
    const sig = findFunction(m[1], ctx.src);
    return {
      title: `${q(m[1])} got the wrong number of inputs`,
      fixes: [
        sig ? `It was made as ${q(sig)}, so give it ${m[2]}.` : `Give it ${m[2]} (you gave ${m[3]}).`,
        'Separate inputs with commas.',
      ],
    };
  }],
  [/^can't divide by zero/, () => ({
    title: 'Dividing by zero',
    fixes: ['Check the number you divide (or % ) by is not 0 first.'],
    example: 'claim count != 0\n  Write(total / count)\nreason else\n  Write("nothing to divide")\nend',
  })],
  [/needs true\/false|needs a true\/false answer/, () => ({
    title: 'A true/false answer is needed',
    fixes: [
      'claim, reason, and, or, not need true or false, for example x > 3 or done == true.',
      'To test a value, compare it: write claim x == 5, not claim x.',
      'Remember: = makes a variable, == compares two values.',
    ],
    example: 'x = 5\nclaim x == 5\n  Write("five")\nend',
  })],
  [/^spot (-?\d+) doesn't exist|doesn't exist \(the list has/, () => ({
    title: 'That list spot does not exist',
    fixes: ['Spots start at 0: a list with 3 values has spots 0, 1 and 2.', 'Use list.length() to check how many values there are before using a spot.'],
    example: 'names = List;("a", "b")\nWrite(names[0], names[1])',
  })],
  [/^list spots are whole numbers/, () => ({
    title: 'A list spot must be a whole number',
    fixes: ['Use a whole number like list[0]. Use math.floor(x) to turn 2.7 into 2.'],
  })],
  [/^too many calls inside calls/, () => ({
    title: 'A function keeps calling itself',
    fixes: ['Add a claim at the top of the function that returns when it is done (a "base case").', 'Make sure each call gets closer to that end, like n - 1.'],
    example: 'function countdown(n)\n  claim n == 0\n    return 0\n  end\n  return countdown(n - 1)\nend',
  })],
  [/^this program ran for too long/, () => ({
    title: 'The program ran for too long',
    fixes: [
      'A repeat(true) or a repeat(test) may never become false: change something that the test looks at inside the loop.',
      'Use stop to leave a loop when you are done.',
      'In games, use forever (it runs once per frame) instead of repeat(true).',
    ],
    example: 'n = 0\nrepeat(n < 5)\n  n = n + 1\nend',
  })],
  [/^`return` can only be used inside a function/, () => ({
    title: '`return` is outside a function',
    fixes: ['Put return inside function ... end, or use Write to show a value.'],
  })],
  [/^can't (add|compare)/, () => ({
    title: 'Mixed-up kinds of values',
    fixes: ['Numbers add with numbers; text joins with anything using +.', 'Compare number with number, or text with text.', 'Check the value is what you think it is: Write(x).'],
  })],
  [/needs (two )?numbers?|needs a number/, () => ({
    title: 'A number is needed',
    fixes: ['Check each input is a number, not text like "5" (text is in quotes).', 'Show a value with Write(x) to see what it really is.'],
  })],
  [/^there is no Write\.(.+?) yet/, (m) => ({
    title: 'Nothing saved with that label',
    fixes: [`Save it first: Write.${m[1]}("...") must come before show:Write.${m[1]}.`],
  })],
  [/^important;\( \) failed/, () => ({
    title: 'important;( ) failed, so nothing ran',
    fixes: ['Fix the problem named in the message; the rest of the script waits until important;( ) works.'],
  })],
  [/^when needs a button/, () => ({
    title: '`when` needs something to click',
    fixes: ['Make the button first: go = button("Go"), then write when go.'],
    example: 'go = button("Go")\nwhen go\n  Write("clicked")\nend',
  })],
  [/needs a screen to show on/, () => ({
    title: 'No screen to show this on',
    fixes: ['Drawing, sound and pages need the playground screen. Run the code there.'],
  })],
  [/colour/, (m, ctx) => {
    const got = /but got "([^"]*)"/.exec(ctx.raw);
    const close = got ? COLOR_NAMES.filter((n) => distance(n, got[1].toLowerCase()) <= 2).slice(0, 3) : [];
    return {
      title: 'That is not a colour',
      fixes: [
        ...(close.length ? [`Did you mean ${close.map((n) => '`"' + n + '"`').join(' or ')}?`] : []),
        'Use a colour name in quotes like "red" or "orange", a hex code like "#ff8800", or rgb(red, green, blue) as text: "rgb(255, 136, 0)".',
        'Open Help, then the Colors tab, to see colours and pick one.',
      ],
      example: 'Draw.clear("black")\nDraw.rect(10, 10, 50, 50, "orange")',
    };
  }],
];

export function explain(err, src = '') {
  const syntax = err instanceof OrangeSyntaxError;
  const raw = syntax ? err.message.replace(/^line \d+, column \d+: /, '') : (err.detail ?? String(err.message).replace(/^line \d+: /, ''));
  const lines = src.split('\n');
  const line = err.line || 0;
  const col = syntax ? err.col : 0;
  const rules = syntax ? SYNTAX_RULES : RUNTIME_RULES;

  let info = null;
  for (const [re, fn] of rules) {
    const m = re.exec(raw);
    if (m) { info = fn(m, { src, line, raw }); break; }
  }
  if (!info) {
    info = {
      title: syntax ? 'Orange could not read this' : 'Something went wrong while running',
      fixes: [
        'Read the message above and look at the marked line.',
        'Check spelling, brackets ( ) and that every opener has its `end`.',
        'Use Write(x) before the line to see what a value really is.',
      ],
    };
  }

  const excerpts = [];
  if (line && lines[line - 1] !== undefined) {
    excerpts.push({ line, text: lines[line - 1], caret: col || undefined, main: true });
  }
  if (info.related && lines[info.related.line - 1] !== undefined && info.related.line !== line) {
    excerpts.unshift({ line: info.related.line, text: lines[info.related.line - 1], note: info.related.note });
  }
  return { kind: syntax ? 'syntax' : 'runtime', title: info.title, message: raw, line, col, excerpts, fixes: info.fixes, example: info.example || null };
}
