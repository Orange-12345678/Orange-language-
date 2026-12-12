import { isObj, typeName, show } from './values.js';
import { COLOR_NAMES } from './colors.js';

// Built-in functions and services. Each native gets (args, ctx) where ctx = { fail, random, host, newId }.
// `host` is whatever is running the program (the playground, or a test) and does the drawing,
// sound, keyboard and page work. Without a host, those commands explain what is missing.

export const native = (name, arity, fn) => ({ kind: 'native', name, arity, fn });
const getter = (get) => ({ kind: 'getter', get });

export function needType(c, who, v, type, what) {
  if (typeof v !== type) c.fail(`${who} needs ${what}, but got ${typeName(v)}`);
}
const num = (c, who, v, what = 'a number') => {
  needType(c, who, v, 'number', what);
  if (!Number.isFinite(v)) c.fail(`${who} needs ${what}, but got a number that is not finite`);
};
const txt = (c, who, v, what = 'text') => needType(c, who, v, 'string', what);

const needHost = (c, part, what) => {
  const h = c.host && c.host[part];
  if (!h) c.fail(`${what} needs a screen to show on, so run this in the Orange Playground`);
  return h;
};

// ----- safety checks: colours, links, images, styles -----
const COLOR_RE = /^(#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})|(rgb|hsl)a?\([0-9.,%\s]+\))$/;
const colorOk = (v) => typeof v === 'string' && (COLOR_RE.test(v) || COLOR_NAMES.includes(v.toLowerCase()));
const needColor = (c, who, v) => {
  if (!colorOk(v)) c.fail(`${who} needs a colour like "red", "#ff8800" or "rgb(255, 136, 0)", but got ${show(v, true)}`);
};
const linkOk = (v) => typeof v === 'string' && /^(https?:\/\/[^\s]+|#[A-Za-z0-9_-]*)$/.test(v);
const imageOk = (v) => typeof v === 'string' && (/^https?:\/\/[^\s]+$/.test(v) || /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(v));
export const STYLE_PROPS = ['color', 'background', 'font-size', 'font-weight', 'padding', 'margin', 'border', 'border-radius', 'width', 'height', 'text-align',
  'glass', 'shadow', 'opacity', 'gap', 'gradient', 'align', 'grow'];
// the new styles are words, not raw CSS, so they stay safe: glass, shadow, opacity, gap, gradient, align, grow
function styleParts(c, prop, value) {
  const bad = (what) => c.fail(`style "${prop}" ${what}`);
  switch (prop) {
    case 'glass':
      if (!['on', 'off', true, false].includes(value)) bad('needs "on" or "off"');
      return value === 'off' || value === false
        ? [['backdrop-filter', ''], ['background', ''], ['border', '']]
        : [['background', 'rgba(255,255,255,.14)'], ['backdrop-filter', 'blur(16px) saturate(1.5)'], ['border', '1px solid rgba(255,255,255,.28)']];
    case 'shadow': {
      const map = { none: 'none', soft: '0 4px 14px rgba(0,0,0,.18)', strong: '0 10px 30px rgba(0,0,0,.35)' };
      if (!Object.hasOwn(map, value)) bad('needs "none", "soft" or "strong"');
      return [['box-shadow', map[value]]];
    }
    case 'opacity': {
      const n = typeof value === 'number' ? value : Number(value);
      if (!(n >= 0 && n <= 1)) bad('needs a number from 0 (see-through) to 1 (solid)');
      return [['opacity', String(n)]];
    }
    case 'gap': {
      const n = typeof value === 'number' ? value : Number.parseFloat(value);
      if (!(n >= 0 && n <= 200)) bad('needs a number of pixels from 0 to 200');
      return [['gap', `${n}px`]];
    }
    case 'gradient': {
      const cols = String(value).trim().split(/\s+/);
      if (cols.length < 2 || cols.length > 4 || !cols.every((x) => colorOk(x))) bad('needs 2 to 4 colours separated by spaces, like "orange hotpink"');
      return [['background', `linear-gradient(135deg, ${cols.join(', ')})`]];
    }
    case 'align': {
      const map = { left: 'flex-start', center: 'center', right: 'flex-end', spread: 'space-between' };
      if (!Object.hasOwn(map, value)) bad('needs "left", "center", "right" or "spread"');
      return [['justify-content', map[value]]];
    }
    case 'grow': {
      if (!(value === 'on' || value === 'off')) bad('needs "on" or "off" (on = take the free space)');
      return [['flex', value === 'on' ? '1 1 auto' : '']];
    }
    default:
      if (!styleValueOk(value)) c.fail(`style value ${show(value, true)} isn't allowed; use plain values like "orange", "20px" or "center"`);
      return [[prop, value]];
  }
}
const styleValueOk = (v) => typeof v === 'string' && v.length <= 60 && /^[#a-zA-Z0-9 .,%()-]+$/.test(v) && !/url|expression|import/i.test(v);
const SOUND_NAMES = ['coin', 'jump', 'hit', 'win', 'lose'];
export const ELEMENT_PROPS = ['text', 'href', 'src', 'alt', 'placeholder'];

function checkElementProp(c, name, v) {
  if (!ELEMENT_PROPS.includes(name)) c.fail(`a page element has no \`${name}\` to change (you can change: ${ELEMENT_PROPS.join(', ')})`);
  txt(c, name, v);
  if (name === 'href' && !linkOk(v)) c.fail('a link must start with http:// or https:// (or # for a spot on the same page)');
  if (name === 'src' && !imageOk(v)) c.fail('an image source must start with http:// or https:// (or be a data:image/... picture)');
}

// Used by the interpreter for `label.text = "..."`
export function setElementProp(c, el, name, v) {
  if (el.tag === 'web' && (name === 'url' || name === 'href') && typeof v === 'string') return el.methods.go.fn([v], c);
  checkElementProp(c, name, v);
  if (!el.props.has(name)) c.fail(`this ${el.tag} has no \`${name}\` (it has: ${[...el.props.keys()].join(', ')})`);
  el.props.set(name, v);
  needHost(c, 'page', 'A web page').update(el.id, name, v);
}

// A service that remembers named values: set / get / has / remove / keys.
function makeService(name, extra = {}) {
  const data = new Map();
  const key = (c, k, fn) => needType(c, `${name}.${fn}`, k, 'string', 'a text name like "score"');
  return {
    kind: 'service',
    name,
    members: {
      set: native('set', 2, ([k, v], c) => { key(c, k, 'set'); data.set(k, v); return null; }),
      get: native('get', 1, ([k], c) => { key(c, k, 'get'); return data.has(k) ? data.get(k) : null; }),
      has: native('has', 1, ([k], c) => { key(c, k, 'has'); return data.has(k); }),
      remove: native('remove', 1, ([k], c) => { key(c, k, 'remove'); data.delete(k); return null; }),
      keys: native('keys', 0, () => [...data.keys()]),
      ...extra,
    },
  };
}

function rectOf(c, it, who) {
  if (!isObj(it) || it.kind !== 'item') c.fail(`${who} needs two items, but got ${typeName(it)}`);
  const g = (k) => {
    const v = it.props.get(k);
    if (typeof v !== 'number') c.fail(`${who}: the item ${it.name} needs a number property \`${k}\` (like ${k}: 10) to be tested`);
    return v;
  };
  return { x: g('x'), y: g('y'), w: g('width'), h: g('height') };
}

export function makeServices() {
  const math = {
    kind: 'service',
    name: 'math',
    members: {
      pi: Math.PI,
      random: native('random', 0, (_a, c) => c.random()),
      randomInt: native('randomInt', 2, ([lo, hi], c) => {
        num(c, 'math.randomInt', lo); num(c, 'math.randomInt', hi);
        if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo) {
          c.fail('math.randomInt(low, high) needs two whole numbers with low <= high');
        }
        return lo + Math.floor(c.random() * (hi - lo + 1));
      }),
      round: native('round', 1, ([n], c) => { num(c, 'math.round', n); return Math.round(n); }),
      floor: native('floor', 1, ([n], c) => { num(c, 'math.floor', n); return Math.floor(n); }),
      ceil: native('ceil', 1, ([n], c) => { num(c, 'math.ceil', n); return Math.ceil(n); }),
      abs: native('abs', 1, ([n], c) => { num(c, 'math.abs', n); return Math.abs(n); }),
      sqrt: native('sqrt', 1, ([n], c) => {
        num(c, 'math.sqrt', n);
        if (n < 0) c.fail("math.sqrt can't take a negative number");
        return Math.sqrt(n);
      }),
      min: native('min', 2, ([a, b], c) => { num(c, 'math.min', a); num(c, 'math.min', b); return Math.min(a, b); }),
      max: native('max', 2, ([a, b], c) => { num(c, 'math.max', a); num(c, 'math.max', b); return Math.max(a, b); }),
    },
  };

  const textservice = makeService('textservice', {
    upper: native('upper', 1, ([t], c) => { txt(c, 'textservice.upper', t); return t.toUpperCase(); }),
    lower: native('lower', 1, ([t], c) => { txt(c, 'textservice.lower', t); return t.toLowerCase(); }),
    trim: native('trim', 1, ([t], c) => { txt(c, 'textservice.trim', t); return t.trim(); }),
    length: native('length', 1, ([t], c) => { txt(c, 'textservice.length', t); return [...t].length; }),
    contains: native('contains', 2, ([t, part], c) => {
      txt(c, 'textservice.contains', t); txt(c, 'textservice.contains', part);
      return t.includes(part);
    }),
    replace: native('replace', 3, ([t, from, to], c) => {
      txt(c, 'textservice.replace', t); txt(c, 'textservice.replace', from); txt(c, 'textservice.replace', to);
      if (from === '') c.fail('textservice.replace needs some text to look for');
      return t.split(from).join(to);
    }),
    split: native('split', 2, ([t, sep], c) => {
      txt(c, 'textservice.split', t); txt(c, 'textservice.split', sep);
      return sep === '' ? [...t] : t.split(sep);
    }),
    join: native('join', 2, ([list, sep], c) => {
      if (!Array.isArray(list)) c.fail(`textservice.join needs a list, but got ${typeName(list)}`);
      txt(c, 'textservice.join', sep);
      return list.map((x) => show(x)).join(sep);
    }),
  });

  // ----- games -----
  const canvas = native('canvas', 2, ([w, h], c) => {
    num(c, 'canvas', w, 'a width'); num(c, 'canvas', h, 'a height');
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > 2000 || h > 2000) {
      c.fail('canvas(width, height) needs two whole numbers from 1 to 2000, like canvas(400, 300)');
    }
    needHost(c, 'canvas', 'canvas').call(c.host, w, h);
    return null;
  });

  const draw = (c, cmd) => needHost(c, 'draw', 'Draw').call(c.host, cmd);
  const nums = (c, who, names, values) => names.forEach((n, i) => num(c, who, values[i], `a number for ${n}`));
  const Draw = {
    kind: 'service',
    name: 'Draw',
    members: {
      clear: native('clear', 1, ([col], c) => { needColor(c, 'Draw.clear', col); draw(c, { op: 'clear', color: col }); return null; }),
      rect: native('rect', 5, ([x, y, w, h, col], c) => {
        nums(c, 'Draw.rect', ['x', 'y', 'width', 'height'], [x, y, w, h]); needColor(c, 'Draw.rect', col);
        draw(c, { op: 'rect', x, y, w, h, color: col });
        return null;
      }),
      circle: native('circle', 4, ([x, y, r, col], c) => {
        nums(c, 'Draw.circle', ['x', 'y', 'radius'], [x, y, r]); needColor(c, 'Draw.circle', col);
        if (r < 0) c.fail("Draw.circle can't have a negative radius");
        draw(c, { op: 'circle', x, y, r, color: col });
        return null;
      }),
      line: native('line', 5, ([x1, y1, x2, y2, col], c) => {
        nums(c, 'Draw.line', ['x1', 'y1', 'x2', 'y2'], [x1, y1, x2, y2]); needColor(c, 'Draw.line', col);
        draw(c, { op: 'line', x1, y1, x2, y2, color: col });
        return null;
      }),
      text: native('text', 4, ([t, x, y, col], c) => {
        nums(c, 'Draw.text', ['x', 'y'], [x, y]); needColor(c, 'Draw.text', col);
        draw(c, { op: 'text', text: show(t), x, y, color: col });
        return null;
      }),
      item: native('item', 5, ([it, x, y, w, h], c) => {
        if (!isObj(it) || it.kind !== 'item') c.fail(`Draw.item needs an item to draw, but got ${typeName(it)}`);
        nums(c, 'Draw.item', ['x', 'y', 'width', 'height'], [x, y, w, h]);
        const colors = it.props.get('colors');
        const list = Array.isArray(colors) ? colors : typeof colors === 'string' ? [colors] : ['gray'];
        for (const col of list) needColor(c, `the colors of ${it.name}`, col);
        const m = it.props.get('material');
        const t = it.props.get('texture');
        draw(c, { op: 'item', x, y, w, h, colors: list, material: typeof m === 'string' ? m : null, texture: typeof t === 'string' ? t : null });
        return null;
      }),
    },
  };

  const keyName = (c, who, v) => txt(c, who, v, 'a key name like "left", "space" or "a"');
  const key = {
    kind: 'service',
    name: 'key',
    members: {
      down: native('down', 1, ([k], c) => { keyName(c, 'key.down', k); return Boolean(c.host && c.host.keys && c.host.keys.down(k.toLowerCase())); }),
      pressed: native('pressed', 1, ([k], c) => { keyName(c, 'key.pressed', k); return Boolean(c.host && c.host.keys && c.host.keys.pressed(k.toLowerCase())); }),
    },
  };

  const mouseState = (c) => (c.host && c.host.mouse ? c.host.mouse() : { x: 0, y: 0, down: false, clicked: false });
  const mouse = {
    kind: 'service',
    name: 'mouse',
    members: {
      x: getter((c) => mouseState(c).x),
      y: getter((c) => mouseState(c).y),
      down: getter((c) => Boolean(mouseState(c).down)),
      clicked: getter((c) => Boolean(mouseState(c).clicked)),
    },
  };

  const touching = native('touching', 2, ([a, b], c) => {
    const A = rectOf(c, a, 'touching');
    const B = rectOf(c, b, 'touching');
    return A.x < B.x + B.w && A.x + A.w > B.x && A.y < B.y + B.h && A.y + A.h > B.y;
  });

  const sound = {
    kind: 'service',
    name: 'sound',
    members: {
      beep: native('beep', 2, ([freq, secs], c) => {
        num(c, 'sound.beep', freq, 'a pitch in hertz like 440'); num(c, 'sound.beep', secs, 'a length in seconds like 0.2');
        if (freq < 20 || freq > 20000) c.fail('sound.beep pitch must be between 20 and 20000');
        if (secs < 0 || secs > 5) c.fail('sound.beep length must be between 0 and 5 seconds');
        if (c.host && c.host.sound) c.host.sound({ op: 'beep', freq, seconds: secs });
        return null;
      }),
      play: native('play', 1, ([name], c) => {
        txt(c, 'sound.play', name, `a sound name (${SOUND_NAMES.join(', ')})`);
        if (!SOUND_NAMES.includes(name)) c.fail(`sound.play doesn't know "${name}" (try: ${SOUND_NAMES.join(', ')})`);
        if (c.host && c.host.sound) c.host.sound({ op: 'play', name });
        return null;
      }),
    },
  };

  let points = 0;
  const score = {
    kind: 'service',
    name: 'score',
    members: {
      value: getter(() => points),
      add: native('add', 1, ([n], c) => { num(c, 'score.add', n); points += n; return null; }),
      set: native('set', 1, ([n], c) => { num(c, 'score.set', n); points = n; return null; }),
      reset: native('reset', 0, () => { points = 0; return null; }),
    },
  };

  // ----- websites -----
  const pageHost = (c) => needHost(c, 'page', 'A web page');
  const makeEl = (c, tag, props) => {
    const el = { kind: 'element', id: c.newId(), tag, props: new Map(Object.entries(props)) };
    pageHost(c).add({ id: el.id, tag, ...props });
    if (c.els) c.els.set(el.id, el);
    return el;
  };
  const page = native('page', 1, ([title], c) => {
    txt(c, 'page', title, 'a title like "My site"');
    pageHost(c).title(title);
    return { kind: 'element', id: 'page', tag: 'page', props: new Map([['text', title]]) };
  });
  const heading = native('heading', [1, 2], ([t, level = 1], c) => {
    txt(c, 'heading', t);
    num(c, 'heading', level, 'a level from 1 to 3');
    if (![1, 2, 3].includes(level)) c.fail('heading levels are 1, 2 or 3 (1 is the biggest)');
    return makeEl(c, 'heading', { text: t, level });
  });
  const textEl = native('text', 1, ([t], c) => { txt(c, 'text', t); return makeEl(c, 'text', { text: t }); });
  const button = native('button', 1, ([t], c) => { txt(c, 'button', t, 'a label like "Click me"'); return makeEl(c, 'button', { text: t }); });
  const link = native('link', 2, ([t, url], c) => {
    txt(c, 'link', t, 'a label'); txt(c, 'link', url, 'a web address');
    checkElementProp(c, 'href', url);
    return makeEl(c, 'link', { text: t, href: url });
  });
  const image = native('image', 2, ([src, alt], c) => {
    txt(c, 'image', src, 'a picture address'); txt(c, 'image', alt, 'a short description of the picture');
    checkElementProp(c, 'src', src);
    return makeEl(c, 'image', { src, alt });
  });
  const style = native('style', 3, ([el, prop, value], c) => {
    if (!isObj(el) || el.kind !== 'element') c.fail(`style needs a page element like a heading or button first, but got ${typeName(el)}`);
    txt(c, 'style', prop, 'a style name like "color"');
    if (!STYLE_PROPS.includes(prop)) c.fail(`style can't change "${prop}" (you can change: ${STYLE_PROPS.join(', ')})`);
    for (const [p, v] of styleParts(c, prop, value)) pageHost(c).style(el.id, p, v);
    return null;
  });

  return {
    math, textservice,
    networkservice: makeService('networkservice'),
    userservice: makeService('userservice'),
    canvas, Draw, key, mouse, touching, sound, score,
    page, heading, text: textEl, button, link, image, style,
  };
}


// ===== Browser Kit: input, row, column, box, web, save, load, index =====
// These are plain names (not reserved), so a program may still use `index` or `box` as its own variable.
const webOk = (v) => typeof v === 'string' && /^https?:\/\/[^\s]+$/i.test(v) && v.length <= 2000;
const webFail = (c, who, v) => c.fail(`${who} needs a web address that starts with http:// or https://, but got ${show(v, true)}. (file:, javascript: and other kinds are blocked to keep you safe)`);

export function makeKit() {
  const els = new Map();       // id -> element, so the page can tell the program what was typed
  const mem = new Map();       // save/load when there is no host store (tests, command line)
  const pageHost = (c) => needHost(c, 'page', 'A web page');
  const reg = (c, tag, props, extra = {}) => {
    const el = { kind: 'element', id: c.newId(), tag, props: new Map(Object.entries(props)), ...extra };
    pageHost(c).add({ id: el.id, tag, ...props });
    els.set(el.id, el);
    return el;
  };

  const input = native('input', [0, 1], ([hint = ''], c) => {
    txt(c, 'input', hint, 'a hint like "Search..."');
    return reg(c, 'input', { text: '', placeholder: hint });
  });

  const group = (tag) => native(tag, [0, 40], (kids, c) => {
    for (const k of kids) {
      if (!isObj(k) || k.kind !== 'element' || k.tag === 'page') c.fail(`${tag} puts page things side by side, so give it elements like a button or heading, but got ${typeName(k)}`);
    }
    const el = reg(c, tag, {}, { kids: kids.map((k) => k.id) });
    pageHost(c).group(el.id, tag, kids.map((k) => k.id));
    return el;
  });

  const navigate = (c, el, url) => {
    if (!webOk(url)) webFail(c, 'a web view', url);
    el.hist = el.hist.slice(0, el.pos + 1); el.hist.push(url); el.pos = el.hist.length - 1;
    el.props.set('href', url); el.props.set('loading', true);
    pageHost(c).update(el.id, 'href', url);
  };
  const jump = (c, el, pos) => {
    if (pos < 0 || pos >= el.hist.length) return null; // nothing to go back/forward to
    el.pos = pos; const url = el.hist[pos];
    el.props.set('href', url); el.props.set('loading', true);
    pageHost(c).update(el.id, 'href', url);
    return null;
  };
  const web = native('web', 1, ([url], c) => {
    if (!webOk(url)) webFail(c, 'web', url);
    const el = reg(c, 'web', { href: url, title: '', loading: true }, { hist: [url], pos: 0 });
    el.methods = {
      go: native('go', 1, ([u], cc) => { navigate(cc, el, u); return null; }),
      back: native('back', 0, (_a, cc) => jump(cc, el, el.pos - 1)),
      forward: native('forward', 0, (_a, cc) => jump(cc, el, el.pos + 1)),
      reload: native('reload', 0, (_a, cc) => { el.props.set('loading', true); pageHost(cc).update(el.id, 'href', el.hist[el.pos]); return null; }),
    };
    return el;
  });

  // ----- save / load: remembered between runs, on this computer only -----
  const saveKey = (c, who, k) => {
    txt(c, who, k, 'a name like "history"');
    if (!k.length || k.length > 60) c.fail(`${who} needs a name between 1 and 60 letters long`);
  };
  const plain = (v, depth = 0) => depth < 4 && (v === null || ['string', 'number', 'boolean'].includes(typeof v) || (Array.isArray(v) && v.length <= 5000 && v.every((x) => plain(x, depth + 1))));
  const save = native('save', 2, ([k, v], c) => {
    saveKey(c, 'save', k);
    if (!plain(v)) c.fail(`save can keep text, numbers, true/false and lists of those, but got ${typeName(v)}`);
    const json = JSON.stringify(v);
    if (json.length > 200000) c.fail('that is too much to save (the limit is about 200 KB for one name)');
    if (c.host && c.host.store) c.host.store.set(k, json); else mem.set(k, json);
    return null;
  });
  const load = native('load', [1, 2], ([k, fallback = null], c) => {
    saveKey(c, 'load', k);
    const json = c.host && c.host.store ? c.host.store.get(k) : mem.get(k);
    if (json === undefined || json === null) return fallback;
    try { return JSON.parse(json); } catch { return fallback; }
  });

  // ----- index: a small search engine for your own pages -----
  const pages = [];
  const words = (t) => String(t).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const index = {
    kind: 'service',
    name: 'index',
    members: {
      add: native('add', [2, 3], ([title, url, about = ''], c) => {
        txt(c, 'index.add', title, 'a title');
        if (!webOk(url)) webFail(c, 'index.add', url);
        const about2 = Array.isArray(about) ? about.join(' ') : about;
        txt(c, 'index.add', about2, 'some words that describe the page');
        if (pages.length >= 5000) c.fail('the index is full (5000 pages)');
        const at = pages.findIndex((p) => p.url === url);
        const rec = { title, url, t: new Set(words(title)), w: words(about2) };
        if (at >= 0) pages[at] = rec; else pages.push(rec);
        return null;
      }),
      find: native('find', 1, ([q], c) => {
        txt(c, 'index.find', q, 'what to search for, like "cats"');
        const qs = words(q);
        if (!qs.length) return [];
        const hits = [];
        for (const p of pages) {
          let score = 0;
          for (const w of qs) {
            if (p.t.has(w)) score += 3;
            else if ([...p.t].some((x) => x.startsWith(w))) score += 2;
            const exact = p.w.filter((x) => x === w).length;
            score += exact || (p.w.some((x) => x.startsWith(w)) ? 1 : 0);
          }
          if (score > 0) hits.push({ p, score });
        }
        hits.sort((a, b) => b.score - a.score || a.p.title.localeCompare(b.p.title));
        return hits.slice(0, 50).map((h) => ({ kind: 'item', name: 'result', props: new Map([['title', h.p.title], ['url', h.p.url], ['score', h.score]]) }));
      }),
      count: native('count', 0, () => pages.length),
      clear: native('clear', 0, () => { pages.length = 0; return null; }),
    },
  };

  return { els, names: { input, row: group('row'), column: group('column'), box: group('box'), web, save, load, index } };
}
