const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 1000, minHeight: 650,
    title: 'Stream Schedule',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  win.webContents.session.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'local-fonts'));
  win.webContents.session.setPermissionCheckHandler((wc, perm) => perm === 'local-fonts');
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, 'index.html'));
}

ipcMain.handle('list-fonts', async () => {
  try {
    const { getFonts } = require('font-list');
    const fonts = await getFonts({ disableQuoting: true });
    return { fonts, error: null };
  } catch (e) { return { fonts: [], error: String(e && e.message || e) }; }
});

ipcMain.handle('save-png', async (e, dataUrl) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: 'Export schedule as PNG',
    defaultPath: path.join(app.getPath('pictures'), 'stream-schedule.png'),
    filters: [{ name: 'PNG image', extensions: ['png'] }]
  });
  if (canceled || !filePath) return null;
  fs.writeFileSync(filePath, Buffer.from(dataUrl.split(',')[1], 'base64'));
  return filePath;
});

app.setAppUserModelId('com.faerose.streamschedule');
app.whenReady().then(() => {
  createWindow();
  if (app.isPackaged) {
    autoUpdater.on('error', () => {});
    autoUpdater.on('update-downloaded', async (info) => {
      const { response } = await dialog.showMessageBox({
        type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0,
        title: 'Update ready',
        message: `Stream Schedule ${info.version} has been downloaded.`,
        detail: 'Restart to install the update.'
      });
      if (response === 0) autoUpdater.quitAndInstall();
    });
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  }
});
app.on('window-all-closed', () => app.quit());
