const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  listFonts: () => ipcRenderer.invoke('list-fonts'),
  savePng: (dataUrl) => ipcRenderer.invoke('save-png', dataUrl)
});
