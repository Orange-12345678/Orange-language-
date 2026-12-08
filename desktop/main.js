// Orange Studio desktop app: shows the Orange Studio page (studio/dist/index.html) in its own window,
// and saves projects as real folders on the computer (Documents/Orange Projects/<name>).
// Python for Orange+ (Pyodide) is included next to the page, so everything works offline.
//
// The page can only reach project folders: the Orange Projects folder, and folders the person picked
// themselves with "Open from computer…" or "Change…". Every path is checked here before it is used.
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, 'app'); // index.html and pyodide/ are copied here when the app is built
const PROJECTS = path.join(app.getPath('documents'), 'Orange Projects');
const SETTINGS = path.join(app.getPath('userData'), 'settings.json');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.zip': 'application/zip', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

// ------------------------------------------------------------------ settings (and the folders the person picked)
let settings = {};
try { settings = JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch (e) { settings = {}; }
settings.folders = Array.isArray(settings.folders) ? settings.folders.filter((f) => typeof f === 'string') : [];
function saveSettings() { try { fs.mkdirSync(path.dirname(SETTINGS), { recursive: true }); fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2)); } catch (e) { /* ignore */ } }
const allowedRoots = () => [PROJECTS, ...(settings.parent ? [settings.parent] : []), ...settings.folders];
const inside = (child, parent) => { const rel = path.relative(parent, child); return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel)); };
function projectDir(p) {
  if (typeof p !== 'string' || !path.isAbsolute(p)) throw new Error('not a project folder');
  const full = path.resolve(p);
  if (!allowedRoots().some((r) => inside(full, path.resolve(r)))) throw new Error('Orange Studio can only open project folders you picked');
  return full;
}
function fileIn(project, rel) {
  const dir = projectDir(project);
  if (typeof rel !== 'string' || !rel || path.isAbsolute(rel) || rel.split(/[\\/]/).some((x) => x === '..' || x === '')) throw new Error('bad file name');
  const full = path.resolve(dir, rel);
  if (!inside(full, dir) || full === dir) throw new Error('bad file name');
  return full;
}
const remember = (dir) => { if (!settings.folders.includes(dir)) { settings.folders.unshift(dir); settings.folders = settings.folders.slice(0, 50); saveSettings(); } };

// ------------------------------------------------------------------ the file calls the page can make
const handlers = {
  async listProjects() {
    const out = [], seen = new Set();
    const consider = async (dir, where) => {
      if (seen.has(dir)) return;
      seen.add(dir);
      try {
        const meta = JSON.parse(await fsp.readFile(path.join(dir, 'orange-project.json'), 'utf8'));
        out.push({ path: dir, name: meta.name || path.basename(dir), language: meta.language || 'orange', modified: meta.modified || meta.created || 0, where });
      } catch (e) { /* not a project */ }
    };
    for (const root of [PROJECTS, ...(settings.parent ? [settings.parent] : [])]) {
      let names = [];
      try { names = await fsp.readdir(root, { withFileTypes: true }); } catch (e) { continue; }
      for (const d of names) if (d.isDirectory() && !d.name.startsWith('.')) await consider(path.join(root, d.name), root === PROJECTS ? 'Documents/Orange Projects' : root);
    }
    for (const f of settings.folders) await consider(f, f);
    return out.sort((a, b) => b.modified - a.modified);
  },
  async createProject(name, parent) {
    const root = parent ? projectDir(parent) : PROJECTS;
    await fsp.mkdir(root, { recursive: true });
    const base = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').replace(/^\.+/, '').trim().slice(0, 60) || 'My project';
    let dir = path.join(root, base), n = 2;
    while (fs.existsSync(dir)) dir = path.join(root, `${base} ${n++}`);
    await fsp.mkdir(dir, { recursive: true });
    return dir;
  },
  async list(project) {
    const dir = projectDir(project), out = [];
    const walk = async (d, prefix, depth) => {
      if (depth > 6 || out.length > 3000) return;
      for (const e of await fsp.readdir(d, { withFileTypes: true })) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        const rel = prefix ? prefix + '/' + e.name : e.name;
        if (e.isDirectory()) await walk(path.join(d, e.name), rel, depth + 1);
        else if (e.isFile()) out.push(rel);
      }
    };
    await walk(dir, '', 0);
    return out;
  },
  readText: (project, rel) => fsp.readFile(fileIn(project, rel), 'utf8'),
  async readBinary(project, rel) { return new Uint8Array(await fsp.readFile(fileIn(project, rel))); },
  async write(project, rel, data) {
    const f = fileIn(project, rel);
    await fsp.mkdir(path.dirname(f), { recursive: true });
    await fsp.writeFile(f, typeof data === 'string' ? data : Buffer.from(data));
  },
  async remove(project, rel) { const f = fileIn(project, rel); if ((await fsp.stat(f)).isFile()) await shell.trashItem(f).catch(() => fsp.unlink(f)); },
  async rename(project, from, to) { const a = fileIn(project, from), b = fileIn(project, to); await fsp.mkdir(path.dirname(b), { recursive: true }); await fsp.rename(a, b); },
  async getSettings() { const { folders, ...rest } = settings; return rest; },
  async setSettings(v) {
    if (!v || typeof v !== 'object') return;
    const folders = settings.folders;
    settings = { ...v, folders };
    // "Save in" may only be a folder the person picked themselves
    if (settings.parent && !(typeof settings.parent === 'string' && folders.includes(path.resolve(settings.parent)))) delete settings.parent;
    saveSettings();
  },
  async chooseFolder() {
    const r = await dialog.showOpenDialog(mainWindow, { title: 'Choose a folder', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const dir = path.resolve(r.filePaths[0]);
    remember(dir);
    return dir;
  },
  async reveal(project) { await shell.openPath(projectDir(project)); },
  // ---- updates: asks GitHub for the newest release and compares it with this app's version
  async checkUpdate() {
    const current = app.getVersion();
    const res = await net.fetch('https://api.github.com/repos/Orange-12345678/Orange-language-/releases/latest', { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Orange-Studio' } });
    if (!res.ok) throw new Error('Could not reach GitHub (' + res.status + ')');
    const r = await res.json();
    const latest = String(r.tag_name || '').replace(/^v/, '');
    return { current, latest, newer: newerVersion(latest, current), name: String(r.name || '') };
  },
  // opens the download part of the Orange website in the web browser (always this one address)
  async openDownload() { await shell.openExternal('https://orange-12345678.github.io/Orange-language-/#studio'); },
};
// is a newer than b? 1.0.0-alpha < 1.0.0-beta < 1.0.0 < 1.0.1
function newerVersion(a, b) {
  const parse = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(v); return m ? { n: [+m[1], +m[2], +m[3]], pre: m[4] || '' } : null; };
  const x = parse(a), y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] > y.n[i];
  if (x.pre === y.pre) return false;
  if (!x.pre) return true;
  if (!y.pre) return false;
  return x.pre.localeCompare(y.pre, 'en', { numeric: true }) > 0;
}
for (const [name, fn] of Object.entries(handlers)) {
  ipcMain.handle('orange:' + name, (event, ...args) => {
    if (!event.senderFrame || !String(event.senderFrame.url).startsWith('app://')) throw new Error('not allowed');
    return fn(...args);
  });
}

// ------------------------------------------------------------------ opening .orange files and project folders
const PROGRAM = /\.(orange|orangeplus)$/i;
let mainWindow = null, pageReady = false;
const waiting = [];
function projectFor(file) {
  try {
    let dir = path.dirname(path.resolve(file));
    for (let i = 0; i < 4; i++) { if (fs.existsSync(path.join(dir, 'orange-project.json'))) return dir; const up = path.dirname(dir); if (up === dir) break; dir = up; }
    return path.dirname(path.resolve(file));
  } catch (e) { return null; }
}
function openPath(p) {
  let dir = null;
  try { dir = fs.statSync(p).isDirectory() ? path.resolve(p) : PROGRAM.test(p) ? projectFor(p) : null; } catch (e) { dir = null; }
  if (!dir) return;
  remember(dir);
  if (mainWindow && pageReady) { mainWindow.webContents.send('open-project', dir); if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
  else waiting.push(dir);
}
const pathsIn = (argv) => argv.slice(1).filter((a) => !a.startsWith('-') && (PROGRAM.test(a) || (fs.existsSync(a) && fs.statSync(a).isDirectory() && fs.existsSync(path.join(a, 'orange-project.json')))));
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_e, argv) => { pathsIn(argv).forEach(openPath); if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); } });
app.on('open-file', (event, file) => { event.preventDefault(); openPath(file); }); // macOS
ipcMain.on('page-ready', (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return;
  pageReady = true;
  while (waiting.length) mainWindow.webContents.send('open-project', waiting.shift());
});

// ------------------------------------------------------------------ the menu bar (at the top of the Mac screen)
const send = (act) => () => { if (mainWindow) mainWindow.webContents.send('menu', act); };
function buildMenu() {
  const mac = process.platform === 'darwin';
  const item = (label, act, accelerator) => ({ label, click: send(act), ...(accelerator ? { accelerator } : {}) });
  const template = [
    ...(mac ? [{ label: 'Orange Studio', submenu: [
      item('About Orange Studio', 'about'), item('Check for Updates…', 'updates'), { type: 'separator' },
      item('Settings…', 'settings', 'Cmd+,'), { type: 'separator' },
      { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' },
    ] }] : []),
    { label: 'File', submenu: [
      item('New Project…', 'newProject', 'CmdOrCtrl+Shift+N'),
      item('Open Project Folder…', 'openFolder', 'CmdOrCtrl+O'),
      { type: 'separator' },
      item('New Script…', 'new:script', 'CmdOrCtrl+N'),
      item('New DataScript…', 'new:data'),
      item('New ServiceScript…', 'new:service'),
      item('New ObjectScript…', 'new:object'),
      { type: 'separator' },
      item('Import Files…', 'import', 'CmdOrCtrl+I'),
      item('Save', 'save', 'CmdOrCtrl+S'),
      item('Export as ZIP…', 'export', 'CmdOrCtrl+E'),
      item('Show Project Folder', 'reveal'),
      { type: 'separator' },
      item('Close Project', 'close', 'CmdOrCtrl+Shift+W'),
      ...(mac ? [] : [{ type: 'separator' }, item('Settings…', 'settings', 'Ctrl+,'), { role: 'quit' }]),
    ] },
    { label: 'Edit', submenu: [
      { role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' },
      { type: 'separator' },
      item('Turn Lines into Comments', 'comment', 'CmdOrCtrl+/'),
      item('Duplicate Object', 'duplicate', 'CmdOrCtrl+D'),
      item('Delete Object', 'deleteObj'),
    ] },
    { label: 'View', submenu: [
      item('Script', 'script', 'CmdOrCtrl+1'), item('Model', 'model', 'CmdOrCtrl+2'), item('Animate', 'animate', 'CmdOrCtrl+3'),
      { type: 'separator' },
      item('Toolbox', 'toolbox', 'CmdOrCtrl+T'), item('Show or Hide the Grid', 'grid'),
      { label: 'Appearance', submenu: [item('Dark', 'themeDark'), item('Light', 'themeLight'), item('Glass Buttons On or Off', 'glass')] },
      { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' },
    ] },
    { label: 'Insert', submenu: [
      item('Cube', 'add:cube'), item('Sphere', 'add:sphere'), item('Plane', 'add:plane'), item('Cylinder', 'add:cylinder'), item('Cone', 'add:cone'),
      { type: 'separator' },
      item('Model or File…', 'import'), item('From the Toolbox…', 'toolbox'),
      { type: 'separator' },
      item('Script…', 'new:script'), item('Animation…', 'newAnim'),
    ] },
    { label: 'Run', submenu: [item('Play', 'play', 'CmdOrCtrl+Return'), item('Stop', 'stop', 'CmdOrCtrl+.'), item('Full Screen Creation', 'full')] },
    { role: 'windowMenu' },
    { role: 'help', submenu: [
      item('Orange Lessons', 'lessons'), item('Kinds of Scripts', 'scriptTypes'), item('Using 3D from Code', 'code3d'), item('Keyboard Shortcuts', 'keys'),
      item('Check for Updates…', 'updates'),
      { type: 'separator' }, { label: 'Orange Website', click: () => shell.openExternal('https://orange-12345678.github.io/Orange-language-/') },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600,
    title: 'Orange Studio', backgroundColor: '#0f141b',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      additionalArguments: ['--orange-projects=' + PROJECTS],
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('app://')) { event.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); } });
  // Export as ZIP: ask where to save it
  win.webContents.session.on('will-download', (_e, item) => { item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('downloads'), item.getFilename()) }); });
  mainWindow = win; pageReady = false;
  win.on('closed', () => { if (mainWindow === win) mainWindow = null; });
  win.loadURL('app://studio/index.html');
}

app.whenReady().then(async () => {
  await fsp.mkdir(PROJECTS, { recursive: true }).catch(() => {});
  protocol.handle('app', async (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    if (!file.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 });
    try {
      const res = await net.fetch(pathToFileURL(file).toString());
      const type = TYPES[path.extname(file).toLowerCase()];
      return type ? new Response(res.body, { status: res.status, headers: { 'content-type': type } }) : res;
    } catch (e) { return new Response('Not found', { status: 404 }); }
  });
  // the Mac gets the full menu bar; Windows and Linux use the menus inside the window
  if (process.platform === 'darwin') buildMenu(); else Menu.setApplicationMenu(null);
  pathsIn(process.argv).forEach(openPath);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
module.exports = { handlers, projectDir, fileIn, newerVersion }; // for tests
