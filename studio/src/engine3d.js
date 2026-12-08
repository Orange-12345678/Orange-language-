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
export function parseColor(c, fallback = [0.6, 0.6, 0.6, 1]) {
  if (Array.isArray(c)) return [c[0], c[1], c[2], c[3] ?? 1];
  let s = String(c || '').trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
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
const VS = `attribute vec3 aPos; attribute vec3 aNrm; attribute vec2 aUv;
uniform mat4 uModel, uViewProj; varying vec3 vN; varying vec2 vUv; varying vec3 vW;
void main(){ vec4 w = uModel * vec4(aPos,1.0); vW = w.xyz; vN = mat3(uModel) * aNrm; vUv = aUv; gl_Position = uViewProj * w; }`;
const FS = `precision mediump float; varying vec3 vN; varying vec2 vUv; varying vec3 vW;
uniform vec4 uColor; uniform sampler2D uTex; uniform float uUseTex; uniform float uGlow; uniform vec3 uLight;
void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
 float d = max(dot(n, normalize(uLight)), 0.0); float sky = 0.5 + 0.5 * n.y;
 vec4 base = uColor; if (uUseTex > 0.5) base *= texture2D(uTex, vUv);
 vec3 c = base.rgb * (0.28 + 0.22 * sky + 0.62 * d) + uGlow * vec3(0.95, 0.42, 0.1);
 gl_FragColor = vec4(c, base.a); }`;
const LVS = `attribute vec3 aPos; uniform mat4 uViewProj; void main(){ gl_Position = uViewProj * vec4(aPos,1.0); }`;
const LFS = `precision mediump float; uniform vec4 uColor; void main(){ gl_FragColor = uColor; }`;

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true }) || canvas.getContext('experimental-webgl');
    if (!gl) throw new Error('This computer could not start 3D (WebGL).');
    this.gl = gl;
    gl.getExtension('OES_element_index_uint');
    this.prog = this.program(VS, FS);
    this.lineProg = this.program(LVS, LFS);
    this.white = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    this.gpu = new WeakMap();      // primitive -> buffers
    this.textures = new WeakMap(); // image -> texture
    this.cam = { yaw: 35, pitch: 25, dist: 9, target: [0, 0.5, 0] };
    this.background = [0.043, 0.063, 0.09];
    this.showGrid = true;
    this.grid = this.makeGrid(20);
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
    const v = [];
    for (let i = -n; i <= n; i++) v.push(i, 0, -n, i, 0, n, -n, 0, i, n, 0, i);
    const gl = this.gl, b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    return { b, count: v.length / 3 };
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
    let v;
    if (view) {
      const m = view.matrix, eye = [m[12], m[13], m[14]], fwd = M.point(m, [0, 0, -1]);
      v = M.lookAt(eye, fwd, [0, 1, 0]);
    } else v = M.lookAt(this.eye(), this.cam.target, [0, 1, 0]);
    return { proj, view: v, viewProj: M.mul(proj, v) };
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
  }
  // drawables: [{ matrix, prims: [{prim, matrix}], color (override), glow }]
  render(objects, { selected = null, camera = null } = {}) {
    const gl = this.gl;
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...this.background, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    const { viewProj } = this.matrices(camera);
    this.lastViewProj = viewProj; this.lastCamera = camera;
    if (this.showGrid && !camera) {
      const L = this.lineProg; gl.useProgram(L.p);
      gl.uniformMatrix4fv(L.loc.uViewProj, false, viewProj);
      gl.uniform4f(L.loc.uColor, 0.16, 0.22, 0.29, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.grid.b);
      gl.enableVertexAttribArray(L.loc.aPos); gl.vertexAttribPointer(L.loc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, this.grid.count);
    }
    const P = this.prog; gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.loc.uViewProj, false, viewProj);
    gl.uniform3f(P.loc.uLight, 0.45, 0.85, 0.35);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const o of objects) {
      if (o.visible === false) continue;
      for (const { prim, matrix } of o.parts) {
        const g = this.upload(prim);
        gl.uniformMatrix4fv(P.loc.uModel, false, matrix);
        gl.uniform4fv(P.loc.uColor, o.color ? [o.color[0], o.color[1], o.color[2], prim.color[3] ?? 1] : prim.color);
        gl.uniform1f(P.loc.uGlow, o === selected ? 0.18 : 0);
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
    if (selected && selected.box && !camera) this.drawBox(selected.box, viewProj);
  }
  drawBox([min, max], viewProj) {
    const gl = this.gl, L = this.lineProg, [a, b, c] = min, [d, e, f] = max;
    const pts = [a, b, c, d, b, c, d, b, c, d, b, f, d, b, f, a, b, f, a, b, f, a, b, c, a, e, c, d, e, c, d, e, c, d, e, f, d, e, f, a, e, f, a, e, f, a, e, c, a, b, c, a, e, c, d, b, c, d, e, c, d, b, f, d, e, f, a, b, f, a, e, f];
    if (!this.boxBuf) this.boxBuf = gl.createBuffer();
    gl.useProgram(L.p); gl.uniformMatrix4fv(L.loc.uViewProj, false, viewProj); gl.uniform4f(L.loc.uColor, 1, 0.6, 0.33, 1);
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
