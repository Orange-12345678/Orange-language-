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
export const STYLE_PROPS = ['color', 'background', 'font-size', 'font-weight', 'padding', 'margin', 'border', 'border-radius', 'width', 'height', 'text-align'];
const styleValueOk = (v) => typeof v === 'string' && v.length <= 60 && /^[#a-zA-Z0-9 .,%()-]+$/.test(v) && !/url|expression|import/i.test(v);
const SOUND_NAMES = ['coin', 'jump', 'hit', 'win', 'lose'];
export const ELEMENT_PROPS = ['text', 'href', 'src', 'alt'];

function checkElementProp(c, name, v) {
  if (!ELEMENT_PROPS.includes(name)) c.fail(`a page element has no \`${name}\` to change (you can change: ${ELEMENT_PROPS.join(', ')})`);
  txt(c, name, v);
  if (name === 'href' && !linkOk(v)) c.fail('a link must start with http:// or https:// (or # for a spot on the same page)');
  if (name === 'src' && !imageOk(v)) c.fail('an image source must start with http:// or https:// (or be a data:image/... picture)');
}

// Used by the interpreter for `label.text = "..."`
export function setElementProp(c, el, name, v) {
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
    if (!styleValueOk(value)) c.fail(`style value ${show(value, true)} isn't allowed; use plain values like "orange", "20px" or "center"`);
    pageHost(c).style(el.id, prop, value);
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
