import { KEYWORDS } from './keywords.js';

export class OrangeSyntaxError extends Error {
  constructor(message, line, col) {
    super(`line ${line}, column ${col}: ${message}`);
    this.line = line;
    this.col = col;
  }
}

const TWO_CHAR = ['==', '!=', '<=', '>='];
const ONE_CHAR = '+-*/%=<>(),.[];:';
const ESCAPES = { n: '\n', t: '\t', '"': '"', '\\': '\\' };
const isDigit = (c) => c !== undefined && c >= '0' && c <= '9';
const isStart = (c) => c !== undefined && /[A-Za-z_]/.test(c);
const isPart = (c) => c !== undefined && /[A-Za-z0-9_]/.test(c);

// Turns source text into a list of tokens: { type, value, line, col }
export function lex(src) {
  const tokens = [];
  let i = 0, line = 1, col = 1;
  const push = (type, value, l, c) => tokens.push({ type, value, line: l, col: c });
  const next = () => {
    const ch = src[i++];
    if (ch === '\n') { line++; col = 1; } else { col++; }
    return ch;
  };

  while (i < src.length) {
    const ch = src[i], l = line, c = col;

    // spaces, tabs, and the invisible spaces that sneak in when pasting from a phone or a web page
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\u00a0' || ch === '\ufeff' || ch === '\u200b' || ch === '\u2009' || ch === '\u202f') { next(); continue; }
    if (ch === '\n') { next(); push('NEWLINE', '\n', l, c); continue; }

    if (isDigit(ch)) {
      let s = '';
      while (isDigit(src[i])) s += next();
      if (src[i] === '.' && isDigit(src[i + 1])) {
        s += next();
        while (isDigit(src[i])) s += next();
      }
      push('NUMBER', Number(s), l, c);
      continue;
    }

    if (isStart(ch)) {
      let s = '';
      while (isPart(src[i])) s += next();
      push(Object.hasOwn(KEYWORDS, s) ? KEYWORDS[s] : 'IDENT', s, l, c);
      continue;
    }

    // text in quotes; curly quotes (“like this”, which TextEdit and phones type) work too
    if (ch === '"' || ch === '\u201c' || ch === '\u201d') {
      const curly = ch !== '"';
      next();
      let s = '';
      for (;;) {
        if (i >= src.length || src[i] === '\n') {
          throw new OrangeSyntaxError('this text is missing its closing "', l, c);
        }
        const d = next();
        if (d === '"' || (curly && (d === '\u201c' || d === '\u201d'))) break;
        if (d === '\\') {
          const e = next();
          if (!Object.hasOwn(ESCAPES, e ?? '')) {
            throw new OrangeSyntaxError(`unknown escape \\${e ?? ''}`, line, col - 1);
          }
          s += ESCAPES[e];
        } else {
          s += d;
        }
      }
      push('STRING', s, l, c);
      continue;
    }

    // `//` starts a comment that runs to the end of the line
    if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') next();
      continue;
    }

    const two = ch + (src[i + 1] ?? '');
    if (TWO_CHAR.includes(two)) { next(); next(); push('SYMBOL', two, l, c); continue; }
    if (ONE_CHAR.includes(ch)) { next(); push('SYMBOL', ch, l, c); continue; }

    throw new OrangeSyntaxError(`I don't know what \`${ch}\` means here`, l, c);
  }

  push('EOF', null, line, col);
  return tokens;
}
