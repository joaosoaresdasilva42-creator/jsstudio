const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('playlists', {
  bundled: () => ipcRenderer.invoke('bundled-playlist'),
  read: url => ipcRenderer.invoke('read-playlist', url)
});
