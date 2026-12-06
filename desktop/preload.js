// Lets the page know it is running as the desktop app (it then says Python is included),
// and hands it .orange / .orangeplus files that were opened from the computer.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('orangeDesktop', {
  platform: process.platform,
  onOpenFile(callback) {
    ipcRenderer.on('open-file', (_event, file) => callback(file));
    ipcRenderer.send('page-ready');
  },
});
