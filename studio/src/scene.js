// The 3D scene of a project: its objects (shapes, models, a camera), their animations, and the
// handles that Orange and Orange+ programs use to move them: find("Ship"), Model("ship.glb").
import { M, SHAPES, eulerQuat, parseColor, colorHex, sampleClip, sampleKeys } from './engine3d.js';

const SHAPE_COLOR = [0.95, 0.42, 0.11, 1];
const shapeCache = {};
const shapePrim = (type) => (shapeCache[type] ||= { ...SHAPES[type](), color: SHAPE_COLOR, image: null });
const CAMERA_PRIM = () => (shapeCache.__camera ||= { ...SHAPES.cone(), color: [0.42, 0.62, 1, 1], image: null });
const UNIT_BOX = [[-0.5, -0.5, -0.5], [0.5, 0.5, 0.5]];
export const SHAPE_TYPES = ['cube', 'sphere', 'plane', 'cylinder', 'cone'];
const round = (v) => Math.round(v * 1000) / 1000;

// every object's own settings (shown in the Inspector, and readable from code)
export const SETTINGS = {
  anchored: { label: 'Anchored', note: 'Stays where it is, even with gravity', def: true },
  gravity: { label: 'Gravity', note: 'Falls down when you press Play (if not anchored)', def: false },
  solid: { label: 'Solid', note: 'Counts for touching()', def: true },
};
export const defaultSettings = () => Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, v.def]));
export function emptyScene() {
  return { version: 1, objects: [{ id: 'camera', name: 'Camera', type: 'camera', position: [0, 3, 8], rotation: [-15, 0, 0], scale: [1, 1, 1], color: null, visible: true, settings: defaultSettings(), props: {} }] };
}

function boxOf(prims, matrices) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  prims.forEach((p, i) => {
    const P = p.positions, m = matrices[i];
    if (!p.__box) {
      const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity];
      for (let k = 0; k < P.length; k += 3) for (let j = 0; j < 3; j++) { a[j] = Math.min(a[j], P[k + j]); b[j] = Math.max(b[j], P[k + j]); }
      p.__box = [a, b];
    }
    const [a, b] = p.__box;
    for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) {
      const w = M.point(m, [x, y, z]);
      for (let j = 0; j < 3; j++) { min[j] = Math.min(min[j], w[j]); max[j] = Math.max(max[j], w[j]); }
    }
  });
  return min[0] === Infinity ? null : [min, max];
}

export class Scene {
  constructor() {
    this.data = emptyScene();
    this.models = new Map();   // model file name -> loaded model
    this.ownClips = [];        // our keyframe animations (from animations/*.anim)
    this.playing = new Map();  // object id -> { name, kind: 'model'|'own', clip, time, loop, speed }
    this.preview = null;       // Animate section: { id, clip, time } shown without playing
  }
  objects() { return this.data.objects; }
  byId(id) { return this.data.objects.find((o) => o.id === id) || null; }
  byName(name) { const n = String(name).toLowerCase(); return this.data.objects.find((o) => o.name.toLowerCase() === n) || null; }
  newId() { return Math.random().toString(36).slice(2, 10); }
  uniqueName(base) {
    let name = base, n = 2;
    while (this.byName(name)) name = `${base} ${n++}`;
    return name;
  }
  add(type, extra = {}) {
    const base = type === 'model' ? String(extra.src || 'Model').replace(/\.[a-z0-9]+$/i, '').replace(/^.*\//, '') : type[0].toUpperCase() + type.slice(1);
    const o = { id: this.newId(), name: this.uniqueName(base.charAt(0).toUpperCase() + base.slice(1)), type, src: null, position: [0, type === 'plane' ? 0 : 0.5, 0], rotation: [0, 0, 0], scale: type === 'plane' ? [6, 1, 6] : [1, 1, 1], color: null, visible: true, settings: defaultSettings(), props: {}, ...extra };
    this.data.objects.push(o);
    return o;
  }
  remove(id) { this.data.objects = this.data.objects.filter((o) => o.id !== id); this.playing.delete(id); }
  clipsFor(o) {
    const list = [];
    const m = o && o.type === 'model' ? this.models.get(o.src) : null;
    if (m) for (const c of m.clips) list.push({ name: c.name, kind: 'model', clip: c, length: c.length, loop: true });
    for (const c of this.ownClips) if (o && c.target === o.name) list.push({ name: c.name, kind: 'own', clip: c, length: c.length, loop: c.loop !== false });
    return list;
  }
  play(o, name, { loop } = {}) {
    const c = this.clipsFor(o).find((x) => x.name.toLowerCase() === String(name).toLowerCase());
    if (!c) return false;
    this.playing.set(o.id, { ...c, time: 0, loop: loop ?? c.loop, speed: 1 });
    return true;
  }
  stop(o) { this.playing.delete(o.id); }
  // physics while playing: objects with gravity that aren't anchored fall until they land
  physics(dt) {
    for (const o of this.data.objects) {
      const st = o.settings || {};
      if (o.type === 'camera' || !st.gravity || st.anchored) continue;
      o.__vy = (o.__vy || 0) - 9.8 * dt;
      o.position[1] += o.__vy * dt;
      const d = this.drawables().find((x) => x.obj === o);
      let floor = 0;
      if (d && d.box) for (const other of this.drawables()) {
        if (other.obj === o || !other.box || !(other.obj.settings || {}).solid) continue;
        const [a, b] = d.box, [c, e] = other.box;
        if (a[0] < e[0] && b[0] > c[0] && a[2] < e[2] && b[2] > c[2] && e[1] <= a[1] + 0.3) floor = Math.max(floor, e[1]);
      }
      if (d && d.box && d.box[0][1] < floor) { o.position[1] += floor - d.box[0][1]; o.__vy = 0; }
    }
  }
  update(dt, { physics = false } = {}) {
    if (physics) this.physics(dt);
    for (const [id, a] of this.playing) {
      a.time += dt * a.speed;
      if (a.time > a.length) { if (a.loop) a.time %= a.length; else { a.time = a.length; this.playing.delete(id); } }
    }
  }
  // the transform an object has right now (with any animation applied)
  pose(o) {
    let { position, rotation, scale } = o;
    const a = this.preview && this.preview.id === o.id ? this.preview : this.playing.get(o.id);
    if (a && a.kind === 'own') {
      const t = a.time, tr = a.clip.tracks || {};
      position = sampleKeys(tr.position, t) || position;
      rotation = sampleKeys(tr.rotation, t) || rotation;
      scale = sampleKeys(tr.scale, t) || scale;
    }
    return { position, rotation, scale, anim: a };
  }
  // what the engine draws: [{ obj, parts: [{prim, matrix}], box, color, visible }]
  drawables({ forGame = false } = {}) {
    const out = [];
    for (const o of this.data.objects) {
      if (o.type === 'camera' && forGame) continue;
      const { position, rotation, scale, anim } = this.pose(o);
      const root = M.trs(position, eulerQuat(rotation), scale);
      const d = { obj: o, parts: [], box: null, color: o.color ? parseColor(o.color) : null, visible: o.visible !== false, matrix: root };
      if (o.type === 'model') {
        const m = this.models.get(o.src);
        if (m) {
          const pose = anim && anim.kind === 'model' ? sampleClip(anim.clip, anim.time) : null;
          const walk = (i, parent) => {
            const n = m.nodes[i], p = pose && pose.get(i);
            const local = n.matrix && !p ? n.matrix : M.trs((p && p.t) || n.t || [0, 0, 0], (p && p.r) || n.r || [0, 0, 0, 1], (p && p.s) || n.s || [1, 1, 1]);
            const world = M.mul(parent, local);
            if (n.mesh !== undefined) for (const prim of m.meshes[n.mesh] || []) d.parts.push({ prim, matrix: world });
            for (const c of n.children) walk(c, world);
          };
          for (const r of m.roots) walk(r, root);
          d.box = boxOf(d.parts.map((x) => x.prim), d.parts.map((x) => x.matrix));
        }
      } else {
        const prim = o.type === 'camera' ? CAMERA_PRIM() : shapePrim(o.type);
        const matrix = o.type === 'camera' ? M.mul(root, M.mul(M.trs([0, 0, 0], eulerQuat([-90, 0, 0]), [1, 1, 1]), M.trs([0, 0, 0], [0, 0, 0, 1], [0.35, 0.5, 0.35]))) : root;
        d.parts.push({ prim, matrix });
        d.box = boxOf([prim], [matrix]) || boxOf([{ positions: new Float32Array([...UNIT_BOX[0], ...UNIT_BOX[1]]) }], [root]);
      }
      out.push(d);
    }
    return out;
  }
  cameraView() {
    const c = this.data.objects.find((o) => o.type === 'camera');
    return c ? { matrix: M.trs(this.pose(c).position, eulerQuat(this.pose(c).rotation), [1, 1, 1]) } : null;
  }
  toJSON() { return JSON.stringify(this.data, null, 2); }
  load(json) {
    try {
      const d = typeof json === 'string' ? JSON.parse(json) : json;
      if (d && Array.isArray(d.objects)) {
        this.data = d;
        if (!d.objects.some((o) => o.type === 'camera')) d.objects.unshift(emptyScene().objects[0]);
        for (const o of d.objects) { o.settings = { ...defaultSettings(), ...(o.settings || {}) }; o.props ||= {}; }
        return;
      }
    } catch (e) { /* a damaged scene file starts empty */ }
    this.data = emptyScene();
  }
  clone() { const s = new Scene(); s.data = JSON.parse(JSON.stringify(this.data)); s.models = this.models; s.ownClips = this.ownClips; return s; }
}

// ------------------------------------------------------------------ program handles
// The same object is used from Orange (through an item) and from Orange+ (Python sees its properties).
export function makeHandle(scene, o, fail) {
  const num = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) fail(`${o.name}.${what} needs a number`); return v; };
  const box = () => { const d = scene.drawables().find((x) => x.obj === o); return d && d.box; };
  const h = {
    get name() { return o.name; },
    get x() { return round(o.position[0]); }, set x(v) { o.position[0] = num(v, 'x'); },
    get y() { return round(o.position[1]); }, set y(v) { o.position[1] = num(v, 'y'); },
    get z() { return round(o.position[2]); }, set z(v) { o.position[2] = num(v, 'z'); },
    get turn() { return round(o.rotation[1]); }, set turn(v) { o.rotation[1] = num(v, 'turn'); },
    get tilt() { return round(o.rotation[0]); }, set tilt(v) { o.rotation[0] = num(v, 'tilt'); },
    get roll() { return round(o.rotation[2]); }, set roll(v) { o.rotation[2] = num(v, 'roll'); },
    get size() { return round(o.scale[0]); }, set size(v) { const s = num(v, 'size'); o.scale = [s, s, s]; },
    get color() { return o.color || 'none'; }, set color(v) { o.color = String(v) === 'none' ? null : colorHex(parseColor(v, [1, 1, 1, 1])); },
    get visible() { return o.visible !== false; }, set visible(v) { o.visible = Boolean(v); },
    play(name) { if (!scene.play(o, name)) fail(`${o.name} has no animation called "${name}" (it has: ${scene.clipsFor(o).map((c) => c.name).join(', ') || 'none yet'})`); },
    stop() { scene.stop(o); },
    distance(other) { const p = other.__obj ? other.__obj.position : [other.x, other.y, other.z]; return round(Math.hypot(o.position[0] - p[0], o.position[1] - p[1], o.position[2] - p[2])); },
    get anchored() { return !!(o.settings || {}).anchored; }, set anchored(v) { (o.settings ||= {}).anchored = Boolean(v); },
    get gravity() { return !!(o.settings || {}).gravity; }, set gravity(v) { (o.settings ||= {}).gravity = Boolean(v); if (v) o.__vy = 0; },
    get solid() { return !!(o.settings || {}).solid; }, set solid(v) { (o.settings ||= {}).solid = Boolean(v); },
    touching(other) {
      if (!(o.settings || {}).solid || !((other.__obj && other.__obj.settings) || {}).solid) return false;
      const a = box(), b = other.__obj ? scene.drawables().find((x) => x.obj === other.__obj)?.box : null;
      if (!a || !b) return false;
      return a[0].every((v, i) => v <= b[1][i]) && b[0].every((v, i) => v <= a[1][i]);
    },
    remove() { scene.remove(o.id); },
    get __obj() { return o; },
  };
  // your own properties (Inspector → Properties), like ship.speed or ship.health
  return new Proxy(h, {
    get(t, k) { if (k in t || typeof k === 'symbol') return t[k]; return o.props && Object.hasOwn(o.props, k) ? o.props[k] : undefined; },
    set(t, k, v) { if (k in t) { t[k] = v; return true; } (o.props ||= {})[k] = v; return true; },
    has(t, k) { return k in t || !!(o.props && Object.hasOwn(o.props, k)); },
  });
}

const PROP_NAMES = ['name', 'x', 'y', 'z', 'turn', 'tilt', 'roll', 'size', 'color', 'visible', 'anchored', 'gravity', 'solid'];
const METHOD_ARITY = { play: 1, stop: 0, distance: 1, touching: 1, remove: 0 };

// An Orange item whose properties are the 3D object's: ship.x = ship.x + 1, ship.play("fly")
export function orangeItem(scene, o, fail) {
  const h = makeHandle(scene, o, fail);
  const methods = {};
  for (const [m, arity] of Object.entries(METHOD_ARITY)) {
    methods[m] = { kind: 'native', name: `${o.name}.${m}`, arity, fn: (args) => {
      const a = args.map((v) => (v && v.kind === 'item' && v.__handle ? v.__handle : v));
      const r = h[m](...a);
      return r === undefined ? null : r;
    } };
  }
  const own = () => Object.keys(o.props || {});
  class Props extends Map {
    get(k) { return Object.hasOwn(methods, k) ? methods[k] : PROP_NAMES.includes(k) ? h[k] : o.props && Object.hasOwn(o.props, k) ? o.props[k] : undefined; }
    has(k) { return PROP_NAMES.includes(k) || Object.hasOwn(methods, k) || own().includes(k); }
    set(k, v) {
      if (k === 'name' || Object.hasOwn(methods, k)) fail(`you can't change ${o.name}.${k}`);
      if (PROP_NAMES.includes(k)) h[k] = v; else (o.props ||= {})[k] = v; // a new name becomes one of its own properties
      return this;
    }
    keys() { return [...PROP_NAMES, ...own()][Symbol.iterator](); }
    *entries() { for (const k of [...PROP_NAMES, ...own()]) yield [k, this.get(k)]; }
    [Symbol.iterator]() { return this.entries(); }
  }
  return { kind: 'item', name: o.name, props: new Props(), __handle: h };
}
