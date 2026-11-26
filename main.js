const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const fs = require('fs/promises');
const { watchFile, unwatchFile } = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let win;
let filePath = null;
let dirty = false;

const filters = [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }];

function setTitle() {
  win.setTitle(`${filePath ? path.basename(filePath) : 'Untitled'}${dirty ? ' •' : ''} — MD Editor`);
}

async function confirmDiscard() {
  if (!dirty) return true;
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Discard', 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    message: 'You have unsaved changes. Discard them?',
  });
  return response === 0;
}

ipcMain.on('dirty', (_, d) => { dirty = d; setTitle(); });

// Live reload: poll the open file (polling survives editors that save by swapping in a new file).
let diskText = null; // last text known to be on disk, so our own saves don't count as outside edits

function setFile(p, text) {
  if (filePath) unwatchFile(filePath);
  filePath = p;
  diskText = text;
  win.webContents.send('file', p && pathToFileURL(p).href); // lets the page resolve relative image paths
  if (p) watchFile(p, { interval: 250 }, (curr) => curr.mtimeMs && onDiskChange(p));
}

async function onDiskChange(p) {
  let text;
  try { text = await fs.readFile(p, 'utf8'); } catch { return; } // deleted or mid-save: keep what's open
  if (p !== filePath || text === diskText) return;
  diskText = text;
  if (dirty) {
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      buttons: ['Reload', 'Keep My Changes'],
      defaultId: 1,
      cancelId: 1,
      message: `${path.basename(p)} was changed by another app.`,
      detail: 'Reload it and lose your unsaved changes?',
    });
    if (response !== 0 || p !== filePath) return;
  }
  win.webContents.send('reload', text);
}

ipcMain.handle('new', async () => {
  if (!(await confirmDiscard())) return false;
  setFile(null, null);
  return true;
});

ipcMain.handle('open', async () => {
  if (!(await confirmDiscard())) return null;
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { filters, properties: ['openFile'] });
  if (canceled) return null;
  const text = await fs.readFile(filePaths[0], 'utf8');
  setFile(filePaths[0], text);
  return text;
});

// Files opened from Finder (double-click / "Open With"); may arrive before the window has loaded.
let pendingPath = null;

async function openPath(p) {
  if (!(await confirmDiscard())) return;
  try {
    const text = await fs.readFile(p, 'utf8');
    setFile(p, text);
    win.webContents.send('load', text);
  } catch (err) {
    win.show();
    dialog.showErrorBox('Could not open file', err.message);
  }
}

// The renderer reports when a file is fully shown; at launch that's when the hidden window appears.
ipcMain.on('loaded', () => win.show());

app.on('open-file', (e, p) => {
  e.preventDefault();
  if (win && !win.webContents.isLoading()) openPath(p);
  else pendingPath = p;
});

ipcMain.handle('save', async (_, text, saveAs) => {
  let target = filePath;
  if (saveAs || !target) {
    const r = await dialog.showSaveDialog(win, { filters, defaultPath: target || 'Untitled.md' });
    if (r.canceled) return false;
    target = r.filePath;
  }
  diskText = text; // before writing, so the watcher sees our own save as no change
  await fs.writeFile(target, text, 'utf8');
  if (target !== filePath) setFile(target, text);
  return true;
});

function createWindow() {
  win = new BrowserWindow({
    width: 1000,
    height: 750,
    show: false, // shown once there's something to show, so a file opened from Finder appears already rendered
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.once('did-finish-load', () => (pendingPath ? openPath(pendingPath) : win.show()));
  setTitle();

  // Links in the preview open in the browser instead of replacing the app (and the unsaved text).
  win.webContents.on('will-navigate', (e, url) => {
    e.preventDefault();
    if (/^https?:/.test(url)) shell.openExternal(url);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  win.on('close', (e) => {
    if (!dirty) return;
    e.preventDefault();
    confirmDiscard().then((ok) => { if (ok) { dirty = false; win.close(); } });
  });
}

const send = (cmd) => () => win.webContents.send('menu', cmd);
const isMac = process.platform === 'darwin';

Menu.setApplicationMenu(Menu.buildFromTemplate([
  ...(isMac ? [{ role: 'appMenu' }] : []),
  {
    label: 'File',
    submenu: [
      { label: 'New', accelerator: 'CmdOrCtrl+N', click: send('new') },
      { label: 'Open…', accelerator: 'CmdOrCtrl+O', click: send('open') },
      { label: 'Save', accelerator: 'CmdOrCtrl+S', click: send('save') },
      { label: 'Save As…', accelerator: 'CmdOrCtrl+Shift+S', click: send('saveAs') },
      { type: 'separator' },
      isMac ? { role: 'close' } : { role: 'quit' },
    ],
  },
  {
    label: 'Edit',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
      { role: 'selectAll' },
      { type: 'separator' },
      { label: 'Find…', accelerator: 'CmdOrCtrl+F', click: send('find') },
      { label: 'Find Next', accelerator: 'CmdOrCtrl+G', click: send('findNext') },
      { label: 'Find Previous', accelerator: 'CmdOrCtrl+Shift+G', click: send('findPrev') },
    ],
  },
  {
    label: 'View',
    submenu: [
      { label: 'Toggle Edit / Preview', accelerator: 'CmdOrCtrl+E', click: send('toggle') },
      { type: 'separator' },
      { role: 'resetZoom' },
      { role: 'zoomIn' },
      { role: 'zoomOut' },
      { role: 'toggleDevTools' },
    ],
  },
  { role: 'windowMenu' },
]));

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
