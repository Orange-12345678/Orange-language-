// A small 3D engine for Orange Studio (WebGL): shapes, models from .glb/.gltf/.obj files, a grid,
// an orbiting camera, clicking to pick objects, and animations (from glTF files and our own keyframes).
// Angles are in degrees everywhere outside this file.

// ------------------------------------------------------------------ math (column-major 4x4)
export const M = {
  ident: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  ortho(l, r, b, t, n, f) {
    return [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1];
  },
  persp(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
  },
  lookAt(eye, at, up) {
    let zx = eye[0] - at[0], zy = eye[1] - at[1], zz = eye[2] - at[2];
    let l = Math.hypot(zx, zy, zz) || 1; zx /= l; zy /= l; zz /= l;
    let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
    l = Math.hypot(xx, xy, xz) || 1; xx /= l; xy /= l; xz /= l;
    const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
    return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]), -(yx * eye[0] + yy * eye[1] + yz * eye[2]), -(zx * eye[0] + zy * eye[1] + zz * eye[2]), 1];
  },
  // translation, quaternion rotation, scale
  trs(t, q, s) {
    const [x, y, z, w] = q, x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
    return [(1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
      (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
      (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
      t[0], t[1], t[2], 1];
  },
  invert(m) {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return M.ident();
    det = 1 / det;
    return [(a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det, (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det, (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det, (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det, (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det];
  },
  point(m, p) {
    const x = p[0], y = p[1], z = p[2], w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
  },
};
const RAD = Math.PI / 180;
// Euler angles in degrees (applied Y, then X, then Z) -> quaternion
export function eulerQuat([rx, ry, rz]) {
  const hx = rx * RAD / 2, hy = ry * RAD / 2, hz = rz * RAD / 2;
  const cx = Math.cos(hx), sx = Math.sin(hx), cy = Math.cos(hy), sy = Math.sin(hy), cz = Math.cos(hz), sz = Math.sin(hz);
  return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz];
}
function slerp(a, b, t) {
  let [ax, ay, az, aw] = a, [bx, by, bz, bw] = b, d = ax * bx + ay * by + az * bz + aw * bw;
  if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  if (d > 0.9995) { const o = [ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, aw + (bw - aw) * t]; const l = Math.hypot(...o) || 1; return o.map((v) => v / l); }
  const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
  return [ax * wa + bx * wb, ay * wa + by * wb, az * wa + bz * wb, aw * wa + bw * wb];
}

// ------------------------------------------------------------------ colours
const NAMED = { orange: '#f26a1b', red: '#e5484d', green: '#2fb36b', blue: '#3b82f6', yellow: '#facc15', purple: '#8b5cf6', pink: '#ec4899', white: '#ffffff', black: '#111111', gray: '#8a94a3', grey: '#8a94a3', brown: '#8b5a2b', gold: '#f5b301', silver: '#c0c6cf', cyan: '#22d3ee', navy: '#1e3a8a', lime: '#84cc16', teal: '#14b8a6', midnightblue: '#191970' };
// the browser already knows every standard colour name; ask it, and remember the answer
const nameCache = new Map();
let nameCtx = null;
function cssName(name) {
  if (nameCache.has(name)) return nameCache.get(name);
  let hex = null;
  try {
    nameCtx ||= document.createElement('canvas').getContext('2d');
    nameCtx.fillStyle = '#000000'; nameCtx.fillStyle = name; const a = nameCtx.fillStyle;
    nameCtx.fillStyle = '#ffffff'; nameCtx.fillStyle = name; const b = nameCtx.fillStyle;
    if (a === b && /^#[0-9a-f]{6}$/.test(a)) hex = a; // both agree, so the name is real
  } catch (e) { hex = null; }
  nameCache.set(name, hex);
  return hex;
}
export function parseColor(c, fallback = [0.6, 0.6, 0.6, 1]) {
  if (Array.isArray(c)) return [c[0], c[1], c[2], c[3] ?? 1];
  let s = String(c || '').trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  else if (/^[a-z]+$/.test(s)) s = cssName(s) || s; // any standard colour name Orange knows (hotpink, skyblue...)
  let m = /^#([0-9a-f]{3})$/.exec(s);
  if (m) s = '#' + m[1].split('').map((h) => h + h).join('');
  m = /^#([0-9a-f]{6})$/.exec(s);
  if (m) return [parseInt(m[1].slice(0, 2), 16) / 255, parseInt(m[1].slice(2, 4), 16) / 255, parseInt(m[1].slice(4, 6), 16) / 255, 1];
  m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/.exec(s);
  if (m) return [m[1] / 255, m[2] / 255, m[3] / 255, 1];
  return fallback;
}
export const colorHex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');

// ------------------------------------------------------------------ shapes
function finish(pos, nrm, idx, uv) { return { positions: new Float32Array(pos), normals: new Float32Array(nrm), uvs: uv ? new Float32Array(uv) : null, indices: idx.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) }; }
export const SHAPES = {
  cube() {
    const pos = [], nrm = [], idx = [];
    const faces = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
    for (const [n, u, v] of faces) {
      const b = pos.length / 3;
      for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(0.5 * (n[0] + a * u[0] + c * v[0]), 0.5 * (n[1] + a * u[1] + c * v[1]), 0.5 * (n[2] + a * u[2] + c * v[2]));
        nrm.push(...n);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return finish(pos, nrm, idx);
  },
  sphere(seg = 24, rings = 16) {
    const pos = [], nrm = [], idx = [];
    for (let r = 0; r <= rings; r++) {
      const th = r * Math.PI / rings;
      for (let s = 0; s <= seg; s++) {
        const ph = s * 2 * Math.PI / seg, x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
        pos.push(x * 0.5, y * 0.5, z * 0.5); nrm.push(x, y, z);
      }
    }
    for (let r = 0; r < rings; r++) for (let s = 0; s < seg; s++) {
      const a = r * (seg + 1) + s, b = a + seg + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    return finish(pos, nrm, idx);
  },
  plane() { return finish([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 2, 1, 0, 3, 2]); },
  cylinder(seg = 24, top = 0.5) {
    const pos = [], nrm = [], idx = [];
    for (let s = 0; s <= seg; s++) {
      const a = s * 2 * Math.PI / seg, c = Math.cos(a), si = Math.sin(a), slope = (0.5 - top);
      const l = Math.hypot(1, slope);
      pos.push(c * 0.5, -0.5, si * 0.5, c * top, 0.5, si * top);
      nrm.push(c / l, slope / l, si / l, c / l, slope / l, si / l);
    }
    for (let s = 0; s < seg; s++) { const a = s * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    for (const [y, r, ny] of [[0.5, top, 1], [-0.5, 0.5, -1]]) {
      if (!r) continue;
      const c0 = pos.length / 3; pos.push(0, y, 0); nrm.push(0, ny, 0);
      for (let s = 0; s <= seg; s++) { const a = s * 2 * Math.PI / seg; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); nrm.push(0, ny, 0); }
      for (let s = 0; s < seg; s++) ny > 0 ? idx.push(c0, c0 + s + 2, c0 + s + 1) : idx.push(c0, c0 + s + 1, c0 + s + 2);
    }
    return finish(pos, nrm, idx);
  },
  cone() { return SHAPES.cylinder(24, 0); },
};

// ------------------------------------------------------------------ loading model files
// A "model" is { nodes: [{ name, mesh, children, t, r, s, matrix }], roots, meshes: [[primitive]], clips: [{ name, length, channels }] }
// A primitive is { positions, normals, uvs, indices, color, image }

export function loadOBJ(text) {
  const v = [], vn = [], vt = [], pos = [], nrm = [], uv = [], idx = [];
  const key = new Map();
  let hasNormals = true;
  const vert = (tok) => {
    if (key.has(tok)) return key.get(tok);
    const [a, b, c] = tok.split('/');
    const fix = (n, len) => { const i = parseInt(n, 10); return i < 0 ? len + i : i - 1; };
    const p = v[fix(a, v.length)] || [0, 0, 0];
    pos.push(...p);
    if (c && vn.length) nrm.push(...(vn[fix(c, vn.length)] || [0, 1, 0])); else { hasNormals = false; nrm.push(0, 1, 0); }
    if (b && vt.length) { const t = vt[fix(b, vt.length)] || [0, 0]; uv.push(t[0], 1 - t[1]); } else uv.push(0, 0);
    const i = pos.length / 3 - 1; key.set(tok, i); return i;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim(), parts = line.split(/\s+/);
    if (parts[0] === 'v') v.push(parts.slice(1, 4).map(Number));
    else if (parts[0] === 'vn') vn.push(parts.slice(1, 4).map(Number));
    else if (parts[0] === 'vt') vt.push(parts.slice(1, 3).map(Number));
    else if (parts[0] === 'f') { const f = parts.slice(1).map(vert); for (let i = 1; i < f.length - 1; i++) idx.push(f[0], f[i], f[i + 1]); }
  }
  if (!idx.length) throw new Error('this .obj file has no faces');
  const prim = { positions: new Float32Array(pos), normals: new Float32Array(nrm), uvs: new Float32Array(uv), indices: pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), color: [0.75, 0.75, 0.78, 1] };
  if (!hasNormals) smoothNormals(prim);
  return { nodes: [{ name: 'mesh', mesh: 0, children: [], t: [0, 0, 0], r: [0, 0, 0, 1], s: [1, 1, 1], matrix: null }], roots: [0], meshes: [[prim]], clips: [] };
}
function smoothNormals(p) {
  const n = new Float32Array(p.positions.length), P = p.positions, I = p.indices;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  p.normals = n;
}

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
// bytes: Uint8Array of a .glb or .gltf file; readFile(name) -> Promise<Uint8Array> for files next to it
export async function loadGLTF(bytes, readFile) {
  let json, bin = null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 12 && dv.getUint32(0, true) === 0x46546c67) { // "glTF" binary
    let o = 12;
    while (o + 8 <= bytes.length) {
      const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true), chunk = bytes.subarray(o + 8, o + 8 + len);
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(chunk));
      else if (type === 0x004e4942) bin = chunk;
      o += 8 + len;
    }
  } else json = JSON.parse(new TextDecoder().decode(bytes));
  if (!json || !json.asset) throw new Error('this is not a glTF model');
  const buffers = await Promise.all((json.buffers || []).map(async (b, i) => {
    if (b.uri === undefined) { if (i === 0 && bin) return bin; throw new Error('the model is missing its data'); }
    if (b.uri.startsWith('data:')) return Uint8Array.from(atob(b.uri.split(',')[1]), (c) => c.charCodeAt(0));
    if (!readFile) throw new Error('the model needs ' + b.uri);
    return readFile(decodeURIComponent(b.uri));
  }));
  const view = (i) => { const bv = json.bufferViews[i], buf = buffers[bv.buffer]; return { bytes: buf.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength), stride: bv.byteStride || 0 }; };
  const accessor = (i) => {
    const a = json.accessors[i], T = COMP[a.componentType], n = SIZE[a.type], count = a.count;
    const out = new (T === Float32Array ? Float32Array : T)(count * n);
    if (a.bufferView === undefined) return out;
    const { bytes: vb, stride } = view(a.bufferView), el = T.BYTES_PER_ELEMENT, step = stride || n * el, start = a.byteOffset || 0;
    const d = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < count; k++) for (let c = 0; c < n; c++) out[k * n + c] = d[get](start + k * step + c * el, true);
    if (a.normalized && T !== Float32Array) { const max = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType]; return Float32Array.from(out, (x) => Math.max(x / max, -1)); }
    return out;
  };
  const images = await Promise.all((json.images || []).map(async (im) => {
    try {
      let data, type = im.mimeType || 'image/png';
      if (im.bufferView !== undefined) data = view(im.bufferView).bytes;
      else if (im.uri && im.uri.startsWith('data:')) { type = im.uri.slice(5, im.uri.indexOf(';')); data = Uint8Array.from(atob(im.uri.split(',')[1]), (c) => c.charCodeAt(0)); }
      else if (im.uri && readFile) data = await readFile(decodeURIComponent(im.uri));
      if (!data) return null;
      return await createImageBitmap(new Blob([data.slice()], { type }), { imageOrientation: 'none' });
    } catch (e) { return null; }
  }));
  const meshes = (json.meshes || []).map((m) => m.primitives.filter((p) => (p.mode ?? 4) === 4 && p.attributes.POSITION !== undefined).map((p) => {
    const positions = accessor(p.attributes.POSITION);
    let indices = p.indices !== undefined ? accessor(p.indices) : Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
    if (!(indices instanceof Uint16Array || indices instanceof Uint32Array)) indices = Uint32Array.from(indices);
    const mat = p.material !== undefined ? json.materials[p.material] : null, pbr = (mat && mat.pbrMetallicRoughness) || {};
    const tex = pbr.baseColorTexture ? json.textures[pbr.baseColorTexture.index] : null;
    const prim = { positions, normals: p.attributes.NORMAL !== undefined ? accessor(p.attributes.NORMAL) : null, uvs: p.attributes.TEXCOORD_0 !== undefined ? accessor(p.attributes.TEXCOORD_0) : null, indices, color: pbr.baseColorFactor || [0.8, 0.8, 0.8, 1], image: tex && tex.source !== undefined ? images[tex.source] : null };
    if (!prim.normals) smoothNormals(prim);
    return prim;
  }));
  const nodes = (json.nodes || []).map((n, i) => ({ name: n.name || 'part ' + i, mesh: n.mesh, children: n.children || [], t: n.translation || [0, 0, 0], r: n.rotation || [0, 0, 0, 1], s: n.scale || [1, 1, 1], matrix: n.matrix || null }));
  const sceneIdx = json.scene ?? 0, roots = json.scenes && json.scenes[sceneIdx] ? json.scenes[sceneIdx].nodes : nodes.map((_, i) => i).filter((i) => !nodes.some((n) => n.children.includes(i)));
  const clips = (json.animations || []).map((a, i) => {
    const channels = a.channels.filter((c) => c.target.node !== undefined && ['translation', 'rotation', 'scale'].includes(c.target.path)).map((c) => {
      const s = a.samplers[c.sampler], times = accessor(s.input), raw = accessor(s.output), n = c.target.path === 'rotation' ? 4 : 3;
      let values = raw;
      if (s.interpolation === 'CUBICSPLINE') { values = new Float32Array(times.length * n); for (let k = 0; k < times.length; k++) for (let j = 0; j < n; j++) values[k * n + j] = raw[(k * 3 + 1) * n + j]; }
      return { node: c.target.node, path: c.target.path, times, values, n, step: s.interpolation === 'STEP' };
    });
    const length = Math.max(0.001, ...channels.map((c) => c.times[c.times.length - 1] || 0));
    return { name: a.name || 'animation ' + (i + 1), length, channels };
  });
  return { nodes, roots, meshes, clips };
}

// sample a glTF clip at time t: returns Map(nodeIndex -> {t, r, s})
export function sampleClip(clip, time) {
  const out = new Map();
  for (const ch of clip.channels) {
    const { times, values, n } = ch;
    let i = 0;
    while (i < times.length - 1 && times[i + 1] <= time) i++;
    let v;
    if (time <= times[0] || times.length === 1) v = Array.from(values.subarray(0, n));
    else if (i >= times.length - 1) v = Array.from(values.subarray((times.length - 1) * n, times.length * n));
    else {
      const a = Array.from(values.subarray(i * n, i * n + n)), b = Array.from(values.subarray((i + 1) * n, (i + 2) * n));
      const f = ch.step ? 0 : (time - times[i]) / (times[i + 1] - times[i]);
      v = n === 4 ? slerp(a, b, f) : a.map((x, k) => x + (b[k] - x) * f);
    }
    if (!out.has(ch.node)) out.set(ch.node, {});
    out.get(ch.node)[{ translation: 't', rotation: 'r', scale: 's' }[ch.path]] = v;
  }
  return out;
}

// our own keyframe animations: { length, loop, tracks: { position: [{t, v:[x,y,z]}], rotation: [...], scale: [...] } }
export function sampleKeys(keys, time) {
  if (!keys || !keys.length) return null;
  if (time <= keys[0].t) return keys[0].v.slice();
  const last = keys[keys.length - 1];
  if (time >= last.t) return last.v.slice();
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (time >= a.t && time <= b.t) { const f = (time - a.t) / (b.t - a.t || 1); return a.v.map((x, k) => x + (b.v[k] - x) * f); }
  }
  return last.v.slice();
}

// ------------------------------------------------------------------ the renderer
const HI = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
// objects: soft sun with shadows, sky light from above, a warm bounce from the ground, shine, rim light and fog
const VS = `attribute vec3 aPos; attribute vec3 aNrm; attribute vec2 aUv;
uniform mat4 uModel, uViewProj, uLightVP; varying vec3 vN; varying vec2 vUv; varying vec3 vW; varying vec4 vL;
void main(){ vec4 w = uModel * vec4(aPos,1.0); vW = w.xyz; vN = mat3(uModel) * aNrm; vUv = aUv; vL = uLightVP * w; gl_Position = uViewProj * w; }`;
const LIGHT = `
uniform sampler2D uShadow; uniform float uShadowOn; uniform vec2 uShadowTexel;
uniform vec3 uLight, uSun, uSkyTop, uSkyLow, uGround, uEye, uFog; uniform vec2 uFogRange;
float unpack(vec4 c){ return dot(c, vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0)); }
float shadowAt(vec4 lp, float bias){
  if (uShadowOn < 0.5) return 1.0;
  vec3 p = lp.xyz / lp.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    float d = unpack(texture2D(uShadow, p.xy + vec2(float(x), float(y)) * uShadowTexel));
    lit += p.z - bias > d ? 0.0 : 1.0;
  }
  return lit / 9.0;
}
vec3 toLinear(vec3 c){ return pow(c, vec3(2.2)); }
vec3 finish(vec3 c){ c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14); return pow(clamp(c, 0.0, 1.0), vec3(1.0/2.2)); }
`;
const FS = HI + `varying vec3 vN; varying vec2 vUv; varying vec3 vW; varying vec4 vL;
uniform vec4 uColor; uniform sampler2D uTex; uniform float uUseTex; uniform float uGlow;` + LIGHT + `
void main(){
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  vec4 base = uColor; if (uUseTex > 0.5) base *= texture2D(uTex, vUv);
  vec3 alb = toLinear(base.rgb);
  vec3 L = normalize(uLight), V = normalize(uEye - vW), H = normalize(L + V);
  float ndl = max(dot(n, L), 0.0);
  float sh = shadowAt(vL, 0.0012 + 0.003 * (1.0 - ndl));
  vec3 sky = mix(uGround, uSkyTop, 0.5 + 0.5 * n.y);
  float spec = pow(max(dot(n, H), 0.0), 40.0) * 0.16 * ndl;
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0) * 0.22;
  vec3 c = alb * (sky * 0.9 + uSun * ndl * sh) + uSun * spec * sh + uSkyLow * rim;
  c += uGlow * vec3(1.0, 0.45, 0.12);
  float f = smoothstep(uFogRange.x, uFogRange.y, distance(vW, uEye));
  gl_FragColor = vec4(mix(finish(c), uFog, f), base.a);
}`;
// the ground: catches shadows and fades into the distance
const GVS = `attribute vec3 aPos; uniform mat4 uViewProj, uLightVP; varying vec3 vW; varying vec4 vL;
void main(){ vW = aPos; vL = uLightVP * vec4(aPos, 1.0); gl_Position = uViewProj * vec4(aPos, 1.0); }`;
const GFS = HI + `varying vec3 vW; varying vec4 vL; uniform float uSolid; uniform vec3 uFloor;` + LIGHT + `
void main(){
  float sh = shadowAt(vL, 0.0015);
  float d = distance(vW, uEye), f = smoothstep(uFogRange.x, uFogRange.y, d);
  if (uSolid > 0.5) {
    vec3 c = toLinear(uFloor) * (uSkyTop * 0.9 + uSun * (0.35 + 0.65 * sh) * normalize(uLight).y);
    gl_FragColor = vec4(mix(finish(c), uFog, f), 1.0);
  } else gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - sh) * 0.42 * (1.0 - f));
}`;
// the sky behind everything
const SVS = `attribute vec3 aPos; varying vec2 vP; void main(){ vP = aPos.xy; gl_Position = vec4(aPos.xy, 0.9999, 1.0); }`;
const SFS = HI + `varying vec2 vP; uniform mat4 uInvVP; uniform vec3 uTop, uHorizon, uBelow;
void main(){
  vec4 a = uInvVP * vec4(vP, -1.0, 1.0), b = uInvVP * vec4(vP, 1.0, 1.0);
  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
  vec3 c = d.y > 0.0 ? mix(uHorizon, uTop, pow(smoothstep(0.0, 0.75, d.y), 0.8)) : mix(uHorizon, uBelow, smoothstep(0.0, 0.25, -d.y));
  gl_FragColor = vec4(c, 1.0);
}`;
// shadow map: how far each spot is from the sun, packed into a colour
const DVS = `attribute vec3 aPos; uniform mat4 uModel, uLightVP; varying float vD;
void main(){ gl_Position = uLightVP * uModel * vec4(aPos, 1.0); vD = gl_Position.z * 0.5 + 0.5; }`;
const DFS = HI + `varying float vD;
void main(){ vec4 e = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * vD); e -= e.yzww * vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0); gl_FragColor = e; }`;
// grid lines that fade away
const LVS = `attribute vec3 aPos; uniform mat4 uViewProj; varying vec3 vW; void main(){ vW = aPos; gl_Position = uViewProj * vec4(aPos,1.0); }`;
const LFS = HI + `varying vec3 vW; uniform vec4 uColor; uniform vec3 uEye; uniform float uFade;
void main(){ float f = uFade > 0.0 ? 1.0 - smoothstep(uFade * 0.35, uFade, distance(vW.xz, uEye.xz)) : 1.0; gl_FragColor = vec4(uColor.rgb, uColor.a * f); }`;
// colour sets for dark and light
const LOOKS = {
  dark: { top: [0.035, 0.06, 0.11], horizon: [0.12, 0.17, 0.25], below: [0.05, 0.07, 0.1], skyTop: [0.30, 0.38, 0.52], skyLow: [0.55, 0.65, 0.85], ground: [0.16, 0.13, 0.11], sun: [2.6, 2.4, 2.15], floor: [0.2, 0.24, 0.3], grid: [0.24, 0.31, 0.4, 0.55], major: [0.33, 0.42, 0.53, 0.8] },
  light: { top: [0.42, 0.62, 0.86], horizon: [0.86, 0.91, 0.96], below: [0.78, 0.81, 0.85], skyTop: [0.55, 0.65, 0.8], skyLow: [0.9, 0.95, 1.0], ground: [0.32, 0.28, 0.24], sun: [2.5, 2.35, 2.15], floor: [0.62, 0.68, 0.6], grid: [0.45, 0.52, 0.6, 0.45], major: [0.35, 0.42, 0.5, 0.65] },
};

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true }) || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('This computer could not start 3D (WebGL).');
    this.gl = gl;
    gl.getExtension('OES_element_index_uint');
    this.prog = this.program(VS, FS);
    this.lineProg = this.program(LVS, LFS);
    this.groundProg = this.program(GVS, GFS);
    this.skyProg = this.program(SVS, SFS);
    this.depthProg = this.program(DVS, DFS);
    this.look = 'dark';
    this.shadows = true;
    this.shadowSize = 2048;
    this.quad = this.buffer(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]));
    const G = 400; this.groundBuf = this.buffer(new Float32Array([-G, 0, -G, G, 0, -G, G, 0, G, -G, 0, -G, G, 0, G, -G, 0, G]));
    this.setupShadow();
    this.white = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.gpu = new WeakMap();      // primitive -> buffers
    this.textures = new WeakMap(); // image -> texture
    this.cam = { yaw: 35, pitch: 25, dist: 9, target: [0, 0.5, 0] };
    this.background = [0.043, 0.063, 0.09];
    this.showGrid = true;
    this.grid = this.makeGrid(30);
  }
  buffer(data) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; }
  setupShadow() {
    const gl = this.gl, n = this.shadowSize;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    this.shadowFb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shadowTex, 0);
    const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, n, n);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    this.shadowOk = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const loc = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); loc[u.name] = gl.getUniformLocation(p, u.name); }
    for (const a of ['aPos', 'aNrm', 'aUv']) loc[a] = gl.getAttribLocation(p, a);
    return { p, loc };
  }
  makeGrid(n) {
    const minor = [], major = [];
    for (let i = -n; i <= n; i++) { if (i === 0) continue; (i % 5 ? minor : major).push(i, 0, -n, i, 0, n, -n, 0, i, n, 0, i); }
    const x = [-n, 0, 0, n, 0, 0], z = [0, 0, -n, 0, 0, n];
    const mk = (v) => ({ b: this.buffer(new Float32Array(v)), count: v.length / 3 });
    return { minor: mk(minor), major: mk(major), x: mk(x), z: mk(z), size: n };
  }
  upload(prim) {
    let g = this.gpu.get(prim);
    if (g) return g;
    const gl = this.gl, buf = (data, target = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); return b; };
    g = { pos: buf(prim.positions), nrm: buf(prim.normals), uv: prim.uvs ? buf(prim.uvs) : null, idx: buf(prim.indices, gl.ELEMENT_ARRAY_BUFFER), count: prim.indices.length, type: prim.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT };
    this.gpu.set(prim, g);
    return g;
  }
  texture(img) {
    let t = this.textures.get(img);
    if (t) return t;
    const gl = this.gl; t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    const pow2 = (x) => (x & (x - 1)) === 0;
    if (pow2(img.width) && pow2(img.height)) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
    else { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    this.textures.set(img, t);
    return t;
  }
  eye() {
    const c = this.cam, y = c.yaw * RAD, p = c.pitch * RAD;
    return [c.target[0] + c.dist * Math.cos(p) * Math.sin(y), c.target[1] + c.dist * Math.sin(p), c.target[2] + c.dist * Math.cos(p) * Math.cos(y)];
  }
  // view from a scene camera object instead of the editor camera
  matrices(view) {
    const w = this.canvas.width, h = this.canvas.height;
    const proj = M.persp(55 * RAD, w / Math.max(1, h), 0.05, 500);
    let v, eye;
    if (view) {
      const m = view.matrix, fwd = M.point(m, [0, 0, -1]); eye = [m[12], m[13], m[14]];
      v = M.lookAt(eye, fwd, [0, 1, 0]);
    } else { eye = this.eye(); v = M.lookAt(eye, this.cam.target, [0, 1, 0]); }
    return { proj, view: v, viewProj: M.mul(proj, v), eye };
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }
  // drawables: [{ matrix, prims: [{prim, matrix}], color (override), glow }]
  render(objects, { selected = null, camera = null } = {}) {
    const gl = this.gl, look = LOOKS[this.look] || LOOKS.dark;
    this.resize();
    const { viewProj, eye } = this.matrices(camera);
    this.lastViewProj = viewProj; this.lastCamera = camera;
    const sun = M.norm ? M.norm([0.45, 0.85, 0.35]) : (() => { const v = [0.45, 0.85, 0.35], l = Math.hypot(...v); return v.map((x) => x / l); })();
    // ---- the sun's view, for shadows: a box around everything that is drawn
    let lightVP = null;
    const shown = objects.filter((o) => o.visible !== false && o.parts.length);
    if (this.shadows && this.shadowOk && shown.length) {
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (const o of shown) if (o.box) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], o.box[0][k]); max[k] = Math.max(max[k], o.box[1][k]); }
      if (Number.isFinite(min[0])) {
        min[1] = Math.min(min[1], 0);
        const c = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
        const r = Math.min(80, Math.max(2, Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 + 1.5));
        const lv = M.lookAt([c[0] + sun[0] * r * 2, c[1] + sun[1] * r * 2, c[2] + sun[2] * r * 2], c, [0, 1, 0]);
        lightVP = M.mul(M.ortho(-r, r, -r, r, 0.1, r * 4), lv);
        const D = this.depthProg;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
        gl.viewport(0, 0, this.shadowSize, this.shadowSize);
        gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
        gl.useProgram(D.p); gl.uniformMatrix4fv(D.loc.uLightVP, false, lightVP);
        for (const o of shown) for (const { prim, matrix } of o.parts) {
          if ((prim.color && prim.color[3] < 0.5)) continue;
          const g = this.upload(prim);
          gl.uniformMatrix4fv(D.loc.uModel, false, matrix);
          gl.bindBuffer(gl.ARRAY_BUFFER, g.pos); gl.enableVertexAttribArray(D.loc.aPos); gl.vertexAttribPointer(D.loc.aPos, 3, gl.FLOAT, false, 0, 0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.idx); gl.drawElements(gl.TRIANGLES, g.count, g.type, 0);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(look.horizon[0], look.horizon[1], look.horizon[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const dist = camera ? 12 : this.cam.dist;
    const fog = [Math.max(25, dist * 3.5), Math.max(90, dist * 12)];
    const common = (P) => {
      gl.uniformMatrix4fv(P.loc.uViewProj, false, viewProj);
      gl.uniformMatrix4fv(P.loc.uLightVP, false, lightVP || M.ident());
      gl.uniform1f(P.loc.uShadowOn, lightVP ? 1 : 0);
      gl.uniform2f(P.loc.uShadowTexel, 1 / this.shadowSize, 1 / this.shadowSize);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(P.loc.uShadow, 1);
      gl.uniform3fv(P.loc.uLight, sun); gl.uniform3fv(P.loc.uSun, look.sun);
      gl.uniform3fv(P.loc.uSkyTop, look.skyTop); gl.uniform3fv(P.loc.uSkyLow, look.skyLow); gl.uniform3fv(P.loc.uGround, look.ground);
      gl.uniform3fv(P.loc.uEye, eye); gl.uniform3fv(P.loc.uFog, look.horizon); gl.uniform2f(P.loc.uFogRange, fog[0], fog[1]);
    };
    // ---- sky
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    const S = this.skyProg; gl.useProgram(S.p);
    gl.uniformMatrix4fv(S.loc.uInvVP, false, M.invert(viewProj));
    gl.uniform3fv(S.loc.uTop, look.top); gl.uniform3fv(S.loc.uHorizon, look.horizon); gl.uniform3fv(S.loc.uBelow, look.below);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(S.loc.aPos); gl.vertexAttribPointer(S.loc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    // ---- ground: a real floor in your creation; a see-through shadow catcher while editing
    const Gp = this.groundProg; gl.useProgram(Gp.p); common(Gp);
    gl.uniform1f(Gp.loc.uSolid, camera ? 1 : 0); gl.uniform3fv(Gp.loc.uFloor, look.floor);
    if (!camera) gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.groundBuf); gl.enableVertexAttribArray(Gp.loc.aPos); gl.vertexAttribPointer(Gp.loc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true);
    // ---- grid
    if (this.showGrid && !camera) {
      const L = this.lineProg; gl.useProgram(L.p);
      gl.uniformMatrix4fv(L.loc.uViewProj, false, viewProj); gl.uniform3fv(L.loc.uEye, eye); gl.uniform1f(L.loc.uFade, Math.max(18, this.cam.dist * 3));
      gl.depthMask(false);
      for (const [buf, col] of [[this.grid.minor, look.grid], [this.grid.major, look.major], [this.grid.x, [0.93, 0.33, 0.3, 0.85]], [this.grid.z, [0.3, 0.55, 0.95, 0.85]]]) {
        gl.uniform4fv(L.loc.uColor, col);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf.b); gl.enableVertexAttribArray(L.loc.aPos); gl.vertexAttribPointer(L.loc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, buf.count);
      }
      gl.depthMask(true);
    }
    // ---- objects
    const P = this.prog; gl.useProgram(P.p); common(P);
    for (const o of objects) {
      if (o.visible === false) continue;
      for (const { prim, matrix } of o.parts) {
        const g = this.upload(prim);
        gl.uniformMatrix4fv(P.loc.uModel, false, matrix);
        gl.uniform4fv(P.loc.uColor, o.color ? [o.color[0], o.color[1], o.color[2], prim.color[3] ?? 1] : prim.color);
        gl.uniform1f(P.loc.uGlow, o === selected ? 0.12 : 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, prim.image && !o.color ? this.texture(prim.image) : this.white);
        gl.uniform1f(P.loc.uUseTex, prim.image && !o.color ? 1 : 0);
        gl.uniform1i(P.loc.uTex, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.pos); gl.enableVertexAttribArray(P.loc.aPos); gl.vertexAttribPointer(P.loc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, g.nrm); gl.enableVertexAttribArray(P.loc.aNrm); gl.vertexAttribPointer(P.loc.aNrm, 3, gl.FLOAT, false, 0, 0);
        if (g.uv && P.loc.aUv >= 0) { gl.bindBuffer(gl.ARRAY_BUFFER, g.uv); gl.enableVertexAttribArray(P.loc.aUv); gl.vertexAttribPointer(P.loc.aUv, 2, gl.FLOAT, false, 0, 0); }
        else if (P.loc.aUv >= 0) { gl.disableVertexAttribArray(P.loc.aUv); gl.vertexAttrib2f(P.loc.aUv, 0, 0); }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.idx);
        gl.drawElements(gl.TRIANGLES, g.count, g.type, 0);
      }
    }
    for (const k of [P.loc.aNrm, P.loc.aUv]) if (k >= 0) gl.disableVertexAttribArray(k);
    if (selected && selected.box && !camera) this.drawBox(selected.box, viewProj);
  }
  drawBox([min, max], viewProj) {
    const gl = this.gl, L = this.lineProg, [a, b, c] = min, [d, e, f] = max;
    const pts = [a, b, c, d, b, c, d, b, c, d, b, f, d, b, f, a, b, f, a, b, f, a, b, c, a, e, c, d, e, c, d, e, c, d, e, f, d, e, f, a, e, f, a, e, f, a, e, c, a, b, c, a, e, c, d, b, c, d, e, c, d, b, f, d, e, f, a, b, f, a, e, f];
    if (!this.boxBuf) this.boxBuf = gl.createBuffer();
    gl.useProgram(L.p); gl.uniformMatrix4fv(L.loc.uViewProj, false, viewProj); gl.uniform1f(L.loc.uFade, 0); gl.uniform4f(L.loc.uColor, 1, 0.6, 0.33, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(L.loc.aPos); gl.vertexAttribPointer(L.loc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.LINES, 0, pts.length / 3); gl.enable(gl.DEPTH_TEST);
  }
  // a ray from the camera through a point on the canvas (CSS pixels)
  ray(px, py) {
    const r = this.canvas.getBoundingClientRect();
    const x = (px / r.width) * 2 - 1, y = 1 - (py / r.height) * 2;
    const inv = M.invert(this.lastViewProj || this.matrices().viewProj);
    const a = M.point(inv, [x, y, -1]), b = M.point(inv, [x, y, 1]);
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1;
    return { o: a, d: d.map((v) => v / l) };
  }
}

// ray against an axis-aligned box: distance or null
export function hitBox(ray, [min, max]) {
  let t0 = -Infinity, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ray.d[i]) < 1e-9) { if (ray.o[i] < min[i] || ray.o[i] > max[i]) return null; continue; }
    let a = (min[i] - ray.o[i]) / ray.d[i], b = (max[i] - ray.o[i]) / ray.d[i];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return null;
  }
  return t1 < 0 ? null : Math.max(0, t0);
}
// where a ray meets the flat plane y = h
export function hitPlaneY(ray, h) {
  if (Math.abs(ray.d[1]) < 1e-6) return null;
  const t = (h - ray.o[1]) / ray.d[1];
  return t < 0 ? null : [ray.o[0] + ray.d[0] * t, h, ray.o[2] + ray.d[2] * t];
}
