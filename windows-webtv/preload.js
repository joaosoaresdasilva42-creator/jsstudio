const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('playlists', {
  read: url => ipcRenderer.invoke('read-playlist', url)
});
