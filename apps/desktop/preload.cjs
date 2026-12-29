const { contextBridge, ipcRenderer } = require('electron');

const parsedPort = Number(process.env.PORT || 5000);
const apiPort =
  Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort <= 65535
    ? parsedPort
    : 5000;

contextBridge.exposeInMainWorld('knaultDesktop', {
  isDesktop: true,
  platform: process.platform,
  apiBaseUrl: `http://127.0.0.1:${apiPort}/api`,
  setTitleBarTheme: (theme) => ipcRenderer.send('theme:changed', theme),
});
