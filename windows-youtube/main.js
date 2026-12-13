const { app, BrowserWindow, Menu, WebContentsView } = require('electron');
const home = 'https://www.youtube.com/';
const toolbarHeight = 65;
let window;
let player;

const toolbarHTML = `<!doctype html>
<html lang="pt-BR"><head><meta charset="UTF-8"><title>JS Studio</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101923;color:#edf5ff;font:14px system-ui}
header,form{display:flex;align-items:center;gap:8px}header{height:64px;padding:10px 14px;border-bottom:1px solid #29374a}
strong{white-space:nowrap;margin-right:8px}form{flex:1;min-width:0}
a,button,input{height:38px;border:1px solid #334760;border-radius:8px;color:inherit;background:#182638;padding:0 12px;font:inherit}
a{display:grid;place-items:center;text-decoration:none;white-space:nowrap}button{background:#245eaa;cursor:pointer}input{min-width:0;flex:1}
</style></head><body><header><strong>JS Studio</strong>
<a href="https://studio.invalid/back" aria-label="Voltar">←</a>
<a href="https://studio.invalid/home">Início</a>
<form action="https://studio.invalid/search"><input type="search" name="q" maxlength="500" required aria-label="Pesquisar vídeos" placeholder="Pesquisar no YouTube"><button>Buscar</button></form>
</header></body></html>`;

function youtubeURL(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' &&
      ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'accounts.google.com', 'consent.youtube.com', 'consent.google.com'].includes(url.hostname);
  } catch {
    return false;
  }
}

function openURL(url) {
  player.webContents.loadURL(url).catch(error => {
    if (!String(error).includes('ERR_ABORTED')) console.error(error);
  });
}

function createWindow() {
  window = new BrowserWindow({ title: 'JS Studio YouTube PRO', width: 1250, height: 800, minWidth: 520, minHeight: 360, backgroundColor: '#101923' });
  const toolbar = new WebContentsView();
  player = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  window.contentView.addChildView(toolbar);
  window.contentView.addChildView(player);
  toolbar.webContents.on('will-navigate', (event, raw) => {
    event.preventDefault();
    const url = new URL(raw);
    if (url.origin !== 'https://studio.invalid') return;
    const history = player.webContents.navigationHistory;
    if (url.pathname === '/back' && history.canGoBack()) history.goBack();
    if (url.pathname === '/home') openURL(home);
    const query = url.searchParams.get('q')?.trim();
    if (url.pathname === '/search' && query) openURL(home + 'results?search_query=' + encodeURIComponent(query));
  });
  toolbar.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  player.webContents.setWindowOpenHandler(({url}) => {
    if (youtubeURL(url)) openURL(url);
    return { action: 'deny' };
  });
  for (const eventName of ['will-navigate', 'will-redirect']) {
    player.webContents.on(eventName, (event, url) => {
      if (!youtubeURL(url)) event.preventDefault();
    });
  }
  function resize() {
    const [width, height] = window.getContentSize();
    const top = window.isFullScreen() ? 0 : toolbarHeight;
    toolbar.setVisible(top > 0);
    toolbar.setBounds({x: 0, y: 0, width, height: toolbarHeight});
    player.setBounds({x: 0, y: top, width, height: Math.max(0, height - top)});
  }
  window.on('resize', resize);
  window.on('enter-full-screen', resize);
  window.on('leave-full-screen', resize);
  window.on('closed', () => {
    toolbar.webContents.close();
    player.webContents.close();
  });
  player.webContents.on('enter-html-full-screen', () => window.setFullScreen(true));
  player.webContents.on('leave-html-full-screen', () => window.setFullScreen(false));
  resize();
  toolbar.webContents.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(toolbarHTML));
  openURL(home);
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label: 'Aplicativo', submenu: [{label: 'Sair', role: 'quit'}]},
    {label: 'Exibir', submenu: [{label: 'Recarregar vídeo', click: () => player.webContents.reload()}, {label: 'Tela cheia', role: 'togglefullscreen'}]}
  ]));
  createWindow();
});
app.on('window-all-closed', () => app.quit());
