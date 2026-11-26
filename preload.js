const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  newFile: () => ipcRenderer.invoke('new'),
  open: () => ipcRenderer.invoke('open'),
  save: (text, saveAs) => ipcRenderer.invoke('save', text, saveAs),
  setDirty: (d) => ipcRenderer.send('dirty', d),
  loaded: () => ipcRenderer.send('loaded'),
  onMenu: (fn) => ipcRenderer.on('menu', (_, cmd) => fn(cmd)),
  onFile: (fn) => ipcRenderer.on('file', (_, url) => fn(url)),
  onLoad: (fn) => ipcRenderer.on('load', (_, text) => fn(text)),
  onReload: (fn) => ipcRenderer.on('reload', (_, text) => fn(text)),
});
