// Where projects are saved.
// In the desktop app, each project is a real folder on the computer (Documents/Orange Projects/<name>),
// reached through window.orangeFiles (desktop/preload.js). In a web browser (for trying the Studio and
// for tests) the same calls save into the browser's own storage (IndexedDB) instead.
//
// A project folder looks like this:
//   orange-project.json   { name, language: 'orange' | 'plus', main: 'scripts/main.orange', created }
//   scripts/  models/  animations/  2d/  sounds/   scene.json

export const FOLDERS = { script: 'scripts', model: 'models', animation: 'animations', image: '2d', sound: 'sounds' };
export function kindOf(path) {
  const ext = (/\.([a-z0-9]+)$/i.exec(path) || [, ''])[1].toLowerCase();
  if (ext === 'orange' || ext === 'orangeplus') return 'script';
  if (['glb', 'gltf', 'obj', 'fbx', 'bin'].includes(ext)) return 'model';
  if (ext === 'anim' || ext === 'bvh') return 'animation';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(ext)) return 'image';
  if (['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) return 'sound';
  if (['mtl', 'txt', 'md', 'json', 'csv'].includes(ext)) return 'other';
  return 'other';
}
export const isText = (path) => /\.(orange|orangeplus|anim|json|txt|md|csv|mtl|gltf|obj|svg)$/i.test(path);
const safeName = (s) => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/^\.+/, '').trim().slice(0, 60);
export const cleanName = safeName;

// ------------------------------------------------------------------ browser storage (IndexedDB)
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('orange-studio', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('files'); r.result.createObjectStore('settings'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(store, mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s, (v) => { out = v; })).catch(rej);
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
  });
}
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

const browserStore = {
  kind: 'browser',
  where: 'this web browser',
  async listProjects() {
    const keys = await tx('files', 'readonly', async (s, set) => set(await req(s.getAllKeys())));
    const names = [...new Set(keys.filter((k) => k.endsWith('/orange-project.json')).map((k) => k.split('/')[0]))];
    const out = [];
    for (const n of names) {
      try {
        const meta = JSON.parse(await this.readText(n, 'orange-project.json'));
        out.push({ path: n, name: meta.name || n, language: meta.language || 'orange', modified: meta.modified || meta.created || 0, where: 'In this browser' });
      } catch (e) { /* skip a broken one */ }
    }
    return out.sort((a, b) => b.modified - a.modified);
  },
  async createProject(name) {
    let base = safeName(name) || 'My project', n = name, i = 2;
    const have = new Set((await this.listProjects()).map((p) => p.path));
    n = base; while (have.has(n)) n = `${base} ${i++}`;
    return n;
  },
  async list(project) {
    const keys = await tx('files', 'readonly', async (s, set) => set(await req(s.getAllKeys(IDBKeyRange.bound(project + '/', project + '/￿')))));
    return keys.map((k) => k.slice(project.length + 1));
  },
  async readText(project, path) { const v = await tx('files', 'readonly', async (s, set) => set(await req(s.get(project + '/' + path)))); if (v === undefined) throw new Error('not found: ' + path); return typeof v === 'string' ? v : new TextDecoder().decode(v); },
  async readBinary(project, path) { const v = await tx('files', 'readonly', async (s, set) => set(await req(s.get(project + '/' + path)))); if (v === undefined) throw new Error('not found: ' + path); return typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v); },
  async write(project, path, data) { await tx('files', 'readwrite', (s) => { s.put(typeof data === 'string' ? data : new Uint8Array(data), project + '/' + path); }); },
  async remove(project, path) { await tx('files', 'readwrite', (s) => { s.delete(project + '/' + path); }); },
  async rename(project, from, to) { const d = await this.readBinary(project, from); await this.write(project, to, isText(to) ? new TextDecoder().decode(d) : d); await this.remove(project, from); },
  async deleteProject(project) { for (const p of await this.list(project)) await this.remove(project, p); },
  async getSettings() { return (await tx('settings', 'readonly', async (s, set) => set(await req(s.get('settings'))))) || {}; },
  async setSettings(v) { await tx('settings', 'readwrite', (s) => { s.put(v, 'settings'); }); },
  async chooseFolder() { return null; },
  async reveal() {},
};

// ------------------------------------------------------------------ desktop app (real folders)
function desktopStore(api) {
  return {
    kind: 'desktop',
    where: api.projectsFolder,
    listProjects: () => api.listProjects(),
    createProject: (name, parent) => api.createProject(safeName(name) || 'My project', parent || null),
    list: (project) => api.list(project),
    readText: (project, path) => api.readText(project, path),
    readBinary: async (project, path) => new Uint8Array(await api.readBinary(project, path)),
    write: (project, path, data) => api.write(project, path, typeof data === 'string' ? data : new Uint8Array(data)),
    remove: (project, path) => api.remove(project, path),
    rename: (project, from, to) => api.rename(project, from, to),
    deleteProject: () => Promise.resolve(), // the desktop app never deletes project folders
    getSettings: () => api.getSettings(),
    setSettings: (v) => api.setSettings(v),
    chooseFolder: () => api.chooseFolder(),
    reveal: (project) => api.reveal(project),
  };
}

export const store = typeof window !== 'undefined' && window.orangeFiles ? desktopStore(window.orangeFiles) : browserStore;

// ------------------------------------------------------------------ a project in memory
export async function newProject({ name, language, parent }) {
  const path = await store.createProject(name, parent);
  const ext = language === 'plus' ? 'orangeplus' : 'orange';
  const meta = { name: safeName(name) || 'My project', language, main: `scripts/main.${ext}`, created: Date.now(), modified: Date.now(), orangeStudio: 1 };
  await store.write(path, 'orange-project.json', JSON.stringify(meta, null, 2));
  await store.write(path, meta.main, ''); // starts empty: everything in it is yours to make
  return path;
}

export async function openProject(path) {
  let meta;
  try { meta = JSON.parse(await store.readText(path, 'orange-project.json')); }
  catch (e) {
    // a folder that wasn't made by Orange Studio: make it a project, keeping everything in it
    const name = String(path).split(/[\\/]/).filter(Boolean).pop() || 'Project';
    const files = await store.list(path);
    const plus = files.some((f) => f.endsWith('.orangeplus')) && !files.some((f) => f.endsWith('.orange'));
    const main = files.find((f) => /\.orange(plus)?$/.test(f));
    meta = { name, language: plus ? 'plus' : 'orange', main: main || `scripts/main.${plus ? 'orangeplus' : 'orange'}`, created: Date.now(), modified: Date.now(), orangeStudio: 1 };
    await store.write(path, 'orange-project.json', JSON.stringify(meta, null, 2));
    if (!main) await store.write(path, meta.main, '');
  }
  const files = (await store.list(path)).filter((f) => f !== 'orange-project.json' && f !== 'scene.json' && !f.split('/').some((p) => p.startsWith('.')));
  let scene = null;
  try { scene = await store.readText(path, 'scene.json'); } catch (e) { /* no scene yet */ }
  return { path, meta, files: files.sort(), scene };
}
