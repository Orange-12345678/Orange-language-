// Lets the page know it is running as the desktop app (it then says Python is included).
const { contextBridge } = require('electron');
contextBridge.exposeInMainWorld('orangeDesktop', { platform: process.platform });
