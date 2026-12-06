// Orange Studio desktop app: shows the Orange Studio page (app/dist/index.html) in its own window.
// Python for Orange+ (Pyodide) is included next to it, so everything works offline.
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, 'app'); // index.html and pyodide/ are copied here when the app is built

// The page is served from app://studio/ instead of file://, so Python's files load like on a website.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } },
]);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.zip': 'application/zip', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

// ---- opening .orange and .orangeplus files (double-click, "Open with", or `Orange Studio file.orange`)
const PROGRAM = /\.(orange|orangeplus)$/i;
let mainWindow = null;
let pageReady = false;
const waiting = []; // files to give the page once it has loaded
function readProgram(file) {
  try {
    const full = path.resolve(file);
    if (!PROGRAM.test(full) || fs.statSync(full).size > 2 * 1024 * 1024) return null;
    return { name: path.basename(full), lang: /\.orangeplus$/i.test(full) ? 'plus' : 'orange', content: fs.readFileSync(full, 'utf8') };
  } catch (e) {
    return null;
  }
}
function openProgram(file) {
  const prog = readProgram(file);
  if (!prog) return;
  if (mainWindow && pageReady) {
    mainWindow.webContents.send('open-file', prog);
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  } else waiting.push(prog);
}
const filesIn = (argv) => argv.slice(1).filter((a) => PROGRAM.test(a) && !a.startsWith('-'));

// one window: opening another file sends it to the Studio that is already open
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (_event, argv) => {
  filesIn(argv).forEach(openProgram);
  if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.focus(); }
});
app.on('open-file', (event, file) => { event.preventDefault(); openProgram(file); }); // macOS
ipcMain.on('page-ready', (event) => {
  if (!mainWindow || event.sender !== mainWindow.webContents) return;
  pageReady = true;
  while (waiting.length) mainWindow.webContents.send('open-file', waiting.shift());
});

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 760,
    minHeight: 520,
    title: 'Orange Studio',
    backgroundColor: '#eef1f5',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // links to websites open in the normal web browser, never inside the app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('app://')) {
      event.preventDefault();
      if (/^https?:\/\//.test(url)) shell.openExternal(url);
    }
  });
  mainWindow = win;
  pageReady = false;
  win.on('closed', () => { if (mainWindow === win) mainWindow = null; });
  win.loadURL('app://studio/index.html');
}

app.whenReady().then(() => {
  protocol.handle('app', async (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(ROOT, decodeURIComponent(pathname)));
    if (!file.startsWith(ROOT + path.sep)) return new Response('Not found', { status: 404 }); // stay inside the app folder
    try {
      const res = await net.fetch(pathToFileURL(file).toString());
      const type = TYPES[path.extname(file).toLowerCase()];
      return type ? new Response(res.body, { status: res.status, headers: { 'content-type': type } }) : res;
    } catch (e) {
      return new Response('Not found', { status: 404 });
    }
  });
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  filesIn(process.argv).forEach(openProgram);
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
