// Turns shapes from the scene into a .gltf model file (the open 3D format Blender and most tools read).
// Everything is inside one text file: the shapes, their colours and where they sit.
import { SHAPES, eulerQuat, parseColor } from './engine3d.js';

export function shapesToGLTF(objects, name = 'model') {
  const shapes = objects.filter((o) => SHAPES[o.type]);
  if (!shapes.length) throw new Error('pick at least one shape');
  // keep the model centred and standing on the ground
  const cx = shapes.reduce((a, o) => a + o.position[0], 0) / shapes.length;
  const cz = shapes.reduce((a, o) => a + o.position[2], 0) / shapes.length;
  const minY = Math.min(...shapes.map((o) => o.position[1] - Math.abs(o.scale[1]) / 2));
  const chunks = [], views = [], accessors = [], meshes = [], materials = [], nodes = [];
  let offset = 0;
  const add = (arr, target) => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const pad = (4 - (bytes.length % 4)) % 4;
    chunks.push(bytes, new Uint8Array(pad));
    views.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
    offset += bytes.length + pad;
    return views.length - 1;
  };
  const geo = new Map();
  for (const o of shapes) {
    if (!geo.has(o.type)) {
      const p = SHAPES[o.type]();
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.positions.length; i += 3) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p.positions[i + k]); max[k] = Math.max(max[k], p.positions[i + k]); }
      const pos = accessors.push({ bufferView: add(p.positions, 34962), componentType: 5126, count: p.positions.length / 3, type: 'VEC3', min, max }) - 1;
      const nrm = accessors.push({ bufferView: add(p.normals, 34962), componentType: 5126, count: p.normals.length / 3, type: 'VEC3' }) - 1;
      const idx = accessors.push({ bufferView: add(p.indices, 34963), componentType: p.indices instanceof Uint32Array ? 5125 : 5123, count: p.indices.length, type: 'SCALAR' }) - 1;
      geo.set(o.type, { pos, nrm, idx });
    }
    const g = geo.get(o.type), c = parseColor(o.color || '#f26a1b');
    const mat = materials.push({ name: o.name + ' colour', pbrMetallicRoughness: { baseColorFactor: [c[0], c[1], c[2], c[3] ?? 1], metallicFactor: 0, roughnessFactor: 0.8 }, ...(o.type === 'plane' ? { doubleSided: true } : {}) }) - 1;
    const mesh = meshes.push({ name: o.name, primitives: [{ attributes: { POSITION: g.pos, NORMAL: g.nrm }, indices: g.idx, material: mat }] }) - 1;
    nodes.push({ name: o.name, mesh, translation: [o.position[0] - cx, o.position[1] - minY, o.position[2] - cz], rotation: eulerQuat(o.rotation), scale: o.scale.slice() });
  }
  const all = new Uint8Array(offset); let at = 0;
  for (const ch of chunks) { all.set(ch, at); at += ch.length; }
  let bin = ''; for (let i = 0; i < all.length; i += 0x8000) bin += String.fromCharCode(...all.subarray(i, i + 0x8000));
  const root = nodes.length === 1 ? [0] : [nodes.push({ name, children: nodes.map((_, i) => i) }) - 1];
  return JSON.stringify({
    asset: { version: '2.0', generator: 'Orange Studio' },
    scene: 0, scenes: [{ name, nodes: root }], nodes, meshes, materials, accessors, bufferViews: views,
    buffers: [{ byteLength: offset, uri: 'data:application/octet-stream;base64,' + btoa(bin) }],
  });
}
