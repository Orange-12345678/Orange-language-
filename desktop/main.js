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
  async revealFile(project, rel) { shell.showItemInFolder(fileIn(project, rel)); },
  // ---- updates
  checkUpdate: () => checkUpdate(),
  installUpdate: (when) => installUpdate(when === 'quit' ? 'quit' : 'now'),
  // opens the download part of the Orange website in the web browser (always this one address)
  async openDownload() { await shell.openExternal('https://orange-12345678.github.io/Orange-language-/#studio'); },
};
// is a newer than b? 1.0.0-alpha < 1.0.0-beta < 1.0.0 < 1.0.1
function newerVersion(a, b) {
  const parse = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(v); return m ? { n: [+m[1], +m[2], +m[3]], pre: (m[4] || '').replace(/[-_]/g, '.') } : null; }; // alpha-3 and alpha.3 are the same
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
      item('Save Shapes as Model…', 'saveModel'),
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
  // Web views inside Orange programs are sandboxed frames from other websites: they get no camera, microphone,
  // location, notifications or downloads, and no <webview> tag can be created with Node access.
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback, details) => callback(String((details && details.requestingUrl) || '').startsWith('app://')));
  win.webContents.session.setPermissionCheckHandler((_wc, _permission, origin) => String(origin || '').startsWith('app://'));
  win.webContents.session.on('will-download', (event) => event.preventDefault());
  win.webContents.on('will-attach-webview', (event) => event.preventDefault());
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
// ------------------------------------------------------------------ updates (free: no Apple or Microsoft account needed)
// Each release has orange-studio-update.json with the size and SHA-256 fingerprint of every app file.
// The app downloads the file for this computer itself, checks the fingerprint, swaps in the new app and restarts.
// Files an app downloads itself are not marked "from the internet", so the Mac does not ask for Open Anyway again.
const REPO = 'Orange-12345678/Orange-language-';
const RELEASES = `https://github.com/${REPO}/releases/download/`;
const crypto = require('node:crypto');
const os = require('node:os');
const { spawn } = require('node:child_process');
let update = null; // { latest, file: {name, sha256, size}, ready: path }
const platformFile = () => ({ darwin: 'mac', win32: 'win', linux: 'linux' })[process.platform];
function installedHow() {
  if (process.platform === 'darwin') {
    const bundle = path.resolve(process.execPath, '../../..');
    if (!bundle.endsWith('.app')) return { ok: false, why: 'Orange Studio is not running as an app.' };
    if (bundle.includes('/AppTranslocation/') || bundle.startsWith('/Volumes/')) return { ok: false, why: 'Move Orange Studio into your Applications folder first, then open it from there.' };
    try { fs.accessSync(path.dirname(bundle), fs.constants.W_OK); fs.accessSync(bundle, fs.constants.W_OK); } catch (e) { return { ok: false, why: 'This Mac account is not allowed to change apps in that folder.' }; }
    return { ok: true, bundle };
  }
  if (process.platform === 'win32') return app.isPackaged ? { ok: true } : { ok: false, why: 'Not running the installed app.' };
  if (process.platform === 'linux') {
    const img = process.env.APPIMAGE;
    if (!img) return { ok: false, why: 'Updates install by themselves only for the AppImage.' };
    try { fs.accessSync(path.dirname(img), fs.constants.W_OK); } catch (e) { return { ok: false, why: 'Cannot write next to the AppImage.' }; }
    return { ok: true, img };
  }
  return { ok: false, why: 'This computer is not supported yet.' };
}
async function getJSON(url) {
  const res = await net.fetch(url, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Orange-Studio' } });
  if (!res.ok) throw new Error('Could not reach GitHub (' + res.status + ')');
  return res.json();
}
async function checkUpdate() {
  const current = app.getVersion();
  const r = await getJSON(`https://api.github.com/repos/${REPO}/releases/latest`);
  const tag = String(r.tag_name || ''), latest = tag.replace(/^v/, '');
  const out = { current, latest, newer: newerVersion(latest, current), notes: String(r.body || '').slice(0, 4000), canInstall: false, why: '', size: 0, ready: false };
  if (!out.newer) return out;
  const how = installedHow();
  const list = (r.assets || []).find((a) => a.name === 'orange-studio-update.json');
  if (!list) { out.why = 'This release has no update file yet. Download it from the website.'; return out; }
  if (!how.ok) { out.why = how.why; return out; }
  const info = await getJSON(RELEASES + encodeURIComponent(tag) + '/orange-studio-update.json');
  const file = info && info.files && info.files[platformFile()];
  if (!file || !/^[A-Za-z0-9._-]+$/.test(file.name) || !/^[0-9a-f]{64}$/.test(file.sha256)) { out.why = 'No update for this kind of computer in this release.'; return out; }
  update = { latest, tag, file, ready: update && update.latest === latest ? update.ready : null };
  return { ...out, canInstall: true, size: file.size, ready: !!update.ready };
}
const progress = (pct, text) => { if (mainWindow) mainWindow.webContents.send('update-progress', { pct, text }); };
async function downloadUpdate() {
  if (update.ready && fs.existsSync(update.ready)) return update.ready;
  const { file, tag } = update;
  const res = await net.fetch(RELEASES + encodeURIComponent(tag) + '/' + file.name, { headers: { 'User-Agent': 'Orange-Studio' } });
  if (!res.ok || !res.body) throw new Error('The download did not start (' + res.status + ')');
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'orange-update-'));
  const dest = path.join(dir, file.name), out = fs.createWriteStream(dest), hash = crypto.createHash('sha256');
  let got = 0, last = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    hash.update(value); got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
    const pct = file.size ? Math.min(99, Math.floor((got / file.size) * 100)) : 0;
    if (pct !== last) { last = pct; progress(pct, 'Downloading'); }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  if ((file.size && got !== file.size) || hash.digest('hex') !== file.sha256) { await fsp.rm(dir, { recursive: true, force: true }); throw new Error('The download was damaged, so it was not installed. Try again.'); }
  progress(100, 'Downloaded');
  update.ready = dest;
  return dest;
}
let installOnQuit = false;
async function installUpdate(when) {
  if (!update) throw new Error('Check for updates first');
  const how = installedHow();
  if (!how.ok) throw new Error(how.why);
  const file = await downloadUpdate();
  if (when === 'quit') { installOnQuit = true; return { waiting: true }; }
  await swapIn(file, true);
  setTimeout(() => app.quit(), 300);
  return { restarting: true };
}
async function swapIn(file, relaunch) {
  const how = installedHow();
  if (process.platform === 'darwin') {
    progress(100, 'Unpacking');
    const dir = path.join(path.dirname(file), 'unpacked');
    await new Promise((res, rej) => spawn('/usr/bin/ditto', ['-x', '-k', file, dir]).on('exit', (c) => (c === 0 ? res() : rej(new Error('Could not unpack the update')))));
    const appDir = (await fsp.readdir(dir)).find((n) => n.endsWith('.app'));
    if (!appDir) throw new Error('The update has no app inside');
    // a tiny helper waits for Orange Studio to close, swaps the apps (putting the old one back if anything fails) and opens the new one
    const script = 'while kill -0 "$OS_PID" 2>/dev/null; do sleep 0.3; done; rm -rf "$OS_OLD.old"; ' +
      'if mv "$OS_OLD" "$OS_OLD.old" && mv "$OS_NEW" "$OS_OLD"; then rm -rf "$OS_OLD.old"; else [ -d "$OS_OLD.old" ] && [ ! -d "$OS_OLD" ] && mv "$OS_OLD.old" "$OS_OLD"; fi; ' +
      'xattr -dr com.apple.quarantine "$OS_OLD" 2>/dev/null; [ "$OS_RELAUNCH" = 1 ] && open "$OS_OLD"';
    spawn('/bin/sh', ['-c', script], { detached: true, stdio: 'ignore', env: { ...process.env, OS_PID: String(process.pid), OS_OLD: how.bundle, OS_NEW: path.join(dir, appDir), OS_RELAUNCH: relaunch ? '1' : '0' } }).unref();
  } else if (process.platform === 'win32') {
    // the installer runs quietly (/S), keeps the same folder, and opens the app again when relaunching
    spawn(file, relaunch ? ['/S', '--force-run'] : ['/S'], { detached: true, stdio: 'ignore' }).unref();
  } else if (process.platform === 'linux') {
    const next = how.img + '.new';
    await fsp.copyFile(file, next); await fsp.chmod(next, 0o755); await fsp.rename(next, how.img);
    if (relaunch) spawn(how.img, [], { detached: true, stdio: 'ignore' }).unref();
  }
}
app.on('will-quit', (e) => {
  if (!installOnQuit || !update || !update.ready) return;
  installOnQuit = false;
  e.preventDefault();
  swapIn(update.ready, false).catch(() => {}).finally(() => app.quit());
});

module.exports = { handlers, projectDir, fileIn, newerVersion }; // for tests
