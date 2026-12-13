const byId = id => document.getElementById(id);
const video = byId('video');
const studio = byId('studio');
const status = byId('status');
const list = byId('list');
const search = byId('search');
const maxPlaylistSize = 2 * 1024 * 1024;
const maxImported = 2500;
const maxURLLength = 4096;
const defaults = [
  {name: 'JS Studio WebTV', group: 'Canal próprio', url: 'https://js-studio-webtv.scalymonk.chatgpt.site/?monitor=1', station: true},
  {name: 'TV Brasil', group: 'Nacional', url: 'https://tvbrasil-stream.ebc.com.br/index.m3u8'},
  {name: 'Canal Gov', group: 'Nacional', url: 'https://canalgov-stream.ebc.com.br/index.m3u8'},
  {name: 'Rede Minas', group: 'Minas Gerais', url: 'https://8hzcavccys.zoeweb.tv/redeminas/ngrp:redeminas_all/playlist.m3u8'},
  {name: 'TV Aparecida', group: 'Nacional', url: 'https://cdn.jmvstream.com/w/LVW-9716/LVW9716_HbtQtezcaw/playlist.m3u8'}
];

function streamURL(raw, base) {
  try {
    const url = new URL(raw, base);
    if (url.href.length <= maxURLLength && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return null;
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function readLocalChannels() {
  try {
    const saved = JSON.parse(localStorage.getItem('webtv-channels') || '[]');
    if (!Array.isArray(saved)) return [];
    return saved.slice(0, maxImported).flatMap(item => {
      const url = streamURL(item?.url);
      const name = cleanText(item?.name, 150);
      return url && name ? [{name, url, group: cleanText(item.group, 80)}] : [];
    });
  } catch {
    return [];
  }
}

let imported = readLocalChannels();
let bundled = [];
let channels = [...defaults, ...imported];
let current = 0;
let hls;
let timeout;
let generation = 0;

function formatChannel(index) {
  return String(index + 1).padStart(3, '0');
}

function normalize(text) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function renderList() {
  const keyword = normalize(search.value.trim());
  const fragment = document.createDocumentFragment();
  channels.forEach((channel, index) => {
    const number = formatChannel(index);
    if (!normalize(number + ' ' + channel.name + ' ' + channel.group).includes(keyword)) return;
    const button = document.createElement('button');
    button.className = 'station';
    button.setAttribute('aria-current', String(index === current));
    const badge = document.createElement('span');
    badge.textContent = number;
    const title = document.createElement('strong');
    title.textContent = channel.name;
    button.title = channel.name;
    button.append(badge, title);
    button.onclick = () => tune(index);
    fragment.append(button);
  });
  if (!fragment.childElementCount) fragment.append('Nenhum canal encontrado.');
  list.replaceChildren(fragment);
}

function startPlayback(revision) {
  video.play().catch(error => {
    if (revision === generation && error.name === 'NotAllowedError') {
      clearTimeout(timeout);
      status.textContent = 'Pressione reproduzir no player.';
    }
  });
}

function tune(index) {
  const revision = ++generation;
  clearTimeout(timeout);
  hls?.destroy();
  hls = undefined;
  video.pause();
  video.removeAttribute('src');
  video.load();
  studio.removeAttribute('src');
  current = (index + channels.length) % channels.length;
  const channel = channels[current];
  byId('name').textContent = 'CH ' + formatChannel(current) + '  ·  ' + channel.name;
  studio.hidden = !channel.station;
  video.hidden = !!channel.station;
  renderList();

  if (channel.station) {
    studio.src = channel.url;
    status.textContent = 'Programação da emissora';
    return;
  }

  status.textContent = 'Conectando ao sinal…';
  timeout = setTimeout(() => {
    if (revision === generation) status.textContent = 'Sinal demorando. Tente reconectar.';
  }, 18000);

  if (new URL(channel.url).pathname.toLowerCase().endsWith('.m3u8') && window.Hls?.isSupported()) {
    hls = new Hls({maxBufferLength: 20, maxMaxBufferLength: 40});
    hls.on(Hls.Events.MANIFEST_PARSED, () => startPlayback(revision));
    hls.on(Hls.Events.ERROR, (_event, error) => {
      if (error.fatal && revision === generation) {
        clearTimeout(timeout);
        status.textContent = 'Sinal indisponível. Tente outro canal ou reconecte.';
      }
    });
    hls.loadSource(channel.url);
    hls.attachMedia(video);
    return;
  }

  video.src = channel.url;
  startPlayback(revision);
}

video.addEventListener('playing', () => {
  if (video.hidden) return;
  clearTimeout(timeout);
  status.textContent = 'Em reprodução';
});
video.addEventListener('error', () => {
  if (video.hidden || (!video.src && !hls)) return;
  clearTimeout(timeout);
  status.textContent = 'O sinal não pôde ser reproduzido.';
});
video.addEventListener('waiting', () => {
  if (!video.hidden) status.textContent = 'Carregando sinal…';
});

function parsePlaylist(text, base) {
  if (/#EXT-X-[A-Z-]+:/i.test(text)) {
    throw new Error('Esse endereço é um sinal HLS. Cole o link no campo de conteúdo para adicionar um canal.');
  }

  const entries = [];
  let metadata;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\uFEFF/, '').trim();
    if (line.startsWith('#EXTINF:')) {
      const content = line.slice(8);
      const comma = content.search(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
      metadata = {
        name: comma < 0 ? '' : cleanText(content.slice(comma + 1), 150),
        group: cleanText(content.match(/group-title="([^"]*)"/i)?.[1], 80)
      };
    } else if (line && !line.startsWith('#')) {
      const url = streamURL(line, base);
      if (url) {
        const host = new URL(url).hostname;
        entries.push({url, name: metadata?.name || host, group: metadata?.group || 'Importado'});
      }
      metadata = undefined;
    }
  }
  return entries;
}

async function importChannels() {
  const messages = byId('messages');
  const button = byId('import');
  button.disabled = true;
  messages.textContent = 'Lendo a lista…';
  try {
    const raw = byId('paste').value.trim();
    const file = byId('file').files[0];
    const link = byId('url').value.trim();
    let result;
    if (raw) {
      result = {text: raw};
    } else if (file) {
      if (file.size > maxPlaylistSize) throw new Error('O arquivo ultrapassa 2 MB.');
      result = {text: await file.text()};
    } else if (streamURL(link)) {
      result = await window.playlists.read(link);
    } else {
      throw new Error('Informe um link, selecione um arquivo ou cole a lista.');
    }
    if (result.text.length > maxPlaylistSize) throw new Error('A lista ultrapassa 2 MB.');

    const seen = new Set(channels.map(channel => channel.url));
    const entries = parsePlaylist(result.text, result.base);
    const additions = [];
    for (const entry of entries) {
      if (seen.has(entry.url)) continue;
      if (imported.length + additions.length >= maxImported) break;
      seen.add(entry.url);
      additions.push(entry);
    }
    if (!entries.length) throw new Error('Nenhum endereço de canal foi encontrado na lista.');
    if (!additions.length) throw new Error('Os canais já estão na lista ou o limite de 2.500 importados foi atingido.');

    const next = [...imported, ...additions];
    localStorage.setItem('webtv-channels', JSON.stringify(next));
    imported = next;
    channels = [...defaults, ...bundled, ...imported];
    search.value = '';
    renderList();
    byId('url').value = '';
    byId('file').value = '';
    byId('paste').value = '';
    messages.textContent = additions.length + ' canal(is) adicionado(s).';
  } catch (error) {
    messages.textContent = error.message.replace(/^Error invoking remote method 'read-playlist': Error: /, '');
  } finally {
    button.disabled = false;
  }
}

search.addEventListener('input', renderList);
byId('previous').onclick = () => tune(current - 1);
byId('next').onclick = () => tune(current + 1);
byId('retry').onclick = () => tune(current);
byId('fullscreen').onclick = () => {
  const action = document.fullscreenElement ? document.exitFullscreen() : byId('screen').requestFullscreen();
  action.catch(() => {status.textContent = 'Não foi possível abrir em tela cheia.';});
};
byId('open-import').onclick = () => byId('import-dialog').showModal();
byId('close').onclick = () => byId('import-dialog').close();
byId('import').onclick = importChannels;
tune(0);
window.playlists.bundled().then(text => {
  const seen = new Set([...defaults, ...imported].map(channel => channel.url));
  bundled = parsePlaylist(text).slice(0, maxImported).filter(channel => {
    if (seen.has(channel.url)) return false;
    seen.add(channel.url);
    return true;
  });
  const selected = channels[current];
  channels = [...defaults, ...bundled, ...imported];
  current = channels.indexOf(selected);
  byId('name').textContent = 'CH ' + formatChannel(current) + '  ·  ' + selected.name;
  renderList();
}).catch(() => {
  if (current === 0) status.textContent = 'Não foi possível carregar a lista incluída.';
});
