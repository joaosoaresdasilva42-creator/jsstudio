const { app, BrowserWindow, ipcMain, net } = require('electron');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs/promises');
const ui = path.join(__dirname, 'index.html');
const playlistLimit = 2 * 1024 * 1024;

ipcMain.handle('bundled-playlist', async event => {
  if (event.senderFrame?.url !== pathToFileURL(ui).href) {
    throw new Error('Origem inválida.');
  }
  const file = path.join(app.getPath('appData'), 'JS Studio WebTV', 'starter-channels.m3u');
  try {
    if ((await fs.stat(file)).size > playlistLimit) return '';
    return await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }
});

ipcMain.handle('read-playlist', async (event, raw) => {
  if (event.senderFrame?.url !== pathToFileURL(ui).href) {
    throw new Error('Origem inválida.');
  }

  const url = new URL(raw);
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use um link HTTP ou HTTPS.');
  }

  const response = await net.fetch(url, {credentials: 'omit', signal: AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('A lista respondeu com HTTP ' + response.status + '.');
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      length += value.length;
      if (length > playlistLimit) throw new Error('A lista ultrapassa 2 MB.');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return {text: Buffer.concat(chunks, length).toString('utf8'), base: response.url || url.href};
});

app.whenReady().then(() => {
  const window = new BrowserWindow({
    title: 'JS Studio WebTV',
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 565,
    autoHideMenuBar: true,
    backgroundColor: '#0b111b',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(() => ({action: 'deny'}));
  window.webContents.on('will-navigate', event => event.preventDefault());
  window.webContents.session.setPermissionRequestHandler((_contents, permission, respond) => respond(permission === 'fullscreen'));
  window.loadFile(ui);
});
app.on('window-all-closed', () => app.quit());
