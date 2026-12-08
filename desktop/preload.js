// The bridge between the Orange Studio page and the computer: window.orangeFiles saves and opens
// project folders (desktop/main.js checks every path), and tells the page when a project or
// .orange file is opened from the computer.
const { contextBridge, ipcRenderer } = require('electron');

const arg = (name) => { const a = process.argv.find((x) => x.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : ''; };
const call = (name) => (...args) => ipcRenderer.invoke('orange:' + name, ...args);

contextBridge.exposeInMainWorld('orangeFiles', {
  platform: process.platform,
  projectsFolder: arg('orange-projects'),
  listProjects: call('listProjects'),
  createProject: call('createProject'),
  list: call('list'),
  readText: call('readText'),
  readBinary: call('readBinary'),
  write: call('write'),
  remove: call('remove'),
  rename: call('rename'),
  getSettings: call('getSettings'),
  revealFile: call('revealFile'),
  checkUpdate: call('checkUpdate'),
  installUpdate: call('installUpdate'),
  onUpdateProgress(callback) { ipcRenderer.on('update-progress', (_event, p) => callback(p)); },
  openDownload: call('openDownload'),
  setSettings: call('setSettings'),
  chooseFolder: call('chooseFolder'),
  reveal: call('reveal'),
  onMenu(callback) { ipcRenderer.on('menu', (_event, act) => callback(String(act))); },
  onOpenProject(callback) {
    ipcRenderer.on('open-project', (_event, dir) => callback(dir));
    ipcRenderer.send('page-ready');
  },
});
