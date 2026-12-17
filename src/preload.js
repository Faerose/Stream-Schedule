const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  onMenu: (cb) => ipcRenderer.on('menu', (e, action) => cb(action)),
  listFonts: () => ipcRenderer.invoke('list-fonts'),
  savePng: (dataUrl) => ipcRenderer.invoke('save-png', dataUrl)
});
