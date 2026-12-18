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
  win.loadFile(path.join(__dirname, 'index.html'));
}

ipcMain.handle('list-fonts', async () => {
  try {
    const { getFonts } = require('font-list');
    const fonts = await getFonts({ disableQuoting: true });
    return { fonts, error: null };
  } catch (e) { return { fonts: [], error: String(e && e.message || e) }; }
});

ipcMain.handle('pick-image', async (e, askAll) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Choose an image',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }]
  });
  if (canceled || !filePaths.length) return null;
  const ext = path.extname(filePaths[0]).slice(1).toLowerCase().replace('jpg', 'jpeg');
  const data = `data:image/${ext};base64,` + fs.readFileSync(filePaths[0]).toString('base64');
  let all = false;
  if (askAll) {
    const r = await dialog.showMessageBox(win, {
      type: 'question', buttons: ['Yes, use it for all days', 'No, just this one'], defaultId: 1, cancelId: 1,
      title: 'Day background', message: 'Use this same graphic for each of the days?'
    });
    all = r.response === 0;
  }
  return { data, all };
});

ipcMain.handle('confirm-clear-all', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showMessageBox(win, {
    type: 'question', buttons: ['Yes, clear all days', 'No, just this one', 'Cancel'], defaultId: 1, cancelId: 2,
    title: 'Clear background', message: 'Clear the background for each of the days?'
  });
  return r.response === 0 ? 'all' : r.response === 1 ? 'one' : 'cancel';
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
let manualCheck = false;
function checkForUpdates(manual) {
  const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
  if (!app.isPackaged) {
    if (manual) dialog.showMessageBox(win, { type: 'info', message: 'Updates only work in the installed version of Stream Schedule.' });
    return;
  }
  manualCheck = manual;
  autoUpdater.checkForUpdates().catch((err) => {
    if (manual) dialog.showMessageBox(win, { type: 'error', message: 'Could not check for updates.', detail: String(err && err.message || err) });
  });
}

const send = (action) => { const w = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0]; if (w) w.webContents.send('menu', action); };
function buildMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Export PNG…', accelerator: 'CmdOrCtrl+E', click: () => send('export') },
      { type: 'separator' },
      { role: 'quit' }
    ] },
    { label: 'Header', submenu: [
      { label: 'Header Options…', accelerator: 'CmdOrCtrl+H', click: () => send('header') },
      { type: 'separator' },
      { label: 'Upload Header Background…', click: () => send('header-upload') },
      { label: 'Clear Header Background', click: () => send('header-clear') }
    ] },
    { label: 'Days', submenu: [
      { label: 'Day Options…', accelerator: 'CmdOrCtrl+B', click: () => send('box') },
      { type: 'separator' },
      { label: 'Upload Background for Selected Day…', click: () => send('day-upload') },
      { label: 'Clear Background of Selected Day', click: () => send('day-clear') }
    ] },
    { label: 'Books', submenu: [
      { label: 'Book List…', accelerator: 'CmdOrCtrl+L', click: () => send('books') }
    ] },
    { label: 'Image', submenu: [
      { label: 'Image Options…', accelerator: 'CmdOrCtrl+I', click: () => send('image') },
      { type: 'separator' },
      { label: 'Upload Image…', click: () => send('image-upload') },
      { label: 'Remove Image', click: () => send('image-clear') }
    ] },
    { label: 'Canvas', submenu: [
      { label: 'Canvas Options…', accelerator: 'CmdOrCtrl+K', click: () => send('canvas') },
      { type: 'separator' },
      { label: 'Upload Canvas Background…', click: () => send('bg-upload') },
      { label: 'Clear Canvas Background', click: () => send('bg-clear') }
    ] },
    { label: 'Help', submenu: [
      { label: 'Check for Updates…', click: () => checkForUpdates(true) },
      { type: 'separator' },
      { label: 'About Stream Schedule', click: () => dialog.showMessageBox(BrowserWindow.getFocusedWindow(), {
          type: 'info', title: 'About', message: 'Stream Schedule', detail: `Version ${app.getVersion()}` }) }
    ] }
  ]));
}

app.setAppUserModelId('com.faerose.streamschedule');
app.whenReady().then(() => {
  createWindow();
  buildMenu();
  if (app.isPackaged) {
    const win = () => BrowserWindow.getAllWindows()[0];
    autoUpdater.on('error', (err) => {
      if (manualCheck) dialog.showMessageBox(win(), { type: 'error', message: 'Could not check for updates.', detail: String(err && err.message || err) });
      manualCheck = false;
    });
    autoUpdater.on('update-available', (info) => {
      if (manualCheck) dialog.showMessageBox(win(), { type: 'info', message: `Version ${info.version} is available.`, detail: 'It is downloading now. You will be asked to restart when it is ready.' });
    });
    autoUpdater.on('update-not-available', () => {
      if (manualCheck) dialog.showMessageBox(win(), { type: 'info', message: 'You are up to date.', detail: `Stream Schedule ${app.getVersion()} is the latest version.` });
      manualCheck = false;
    });
    autoUpdater.on('update-downloaded', async (info) => {
      manualCheck = false;
      const { response } = await dialog.showMessageBox(win(), {
        type: 'info', buttons: ['Restart now', 'Later'], defaultId: 0,
        title: 'Update ready',
        message: `Stream Schedule ${info.version} has been downloaded.`,
        detail: 'Restart to install the update.'
      });
      if (response === 0) autoUpdater.quitAndInstall();
    });
    checkForUpdates(false);
  }
});
app.on('window-all-closed', () => app.quit());
