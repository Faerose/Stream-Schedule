const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  savePng: (dataUrl) => ipcRenderer.invoke('save-png', dataUrl)
});
