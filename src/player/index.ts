import { StreamLink } from '../types';
import { getPlayerStyles } from './styles';
import { renderTabs, renderServerContents } from './components';
import { getPlayerScripts } from './scripts';

export function generatePlayerHTML(
  streams: StreamLink[],
  title: string,
  type: 'tv' | 'movie' | 'ani',
  id: string,
  season: string,
  episode: string
): string {
  
  const tooniboyStreams = streams.filter(s => s.source === 'tooniboy');
  const reanimeStreams = streams.filter(s => s.source === 'reanime');
  const tmdbEmbeds = streams.filter(s => s.source === 'embed' && type !== 'ani');
  const aniEmbeds = streams.filter(s => s.source === 'embed' && type === 'ani');

  // 🎯 Determine Default Active Tab based on the first stream playing
  let defaultTab = '';
  if (type === 'ani') {
    if (streams.length > 0) {
      const first = streams[0];
      if (first.source === 'reanime') defaultTab = 'main-hd';
      else if (first.source === 'embed' && first.server.includes('Vidstream')) defaultTab = 'vs-embed';
      else defaultTab = 'h-embed';
    } else {
      defaultTab = 'main-hd'; // Fallback
    }
  } else {
    if (streams.length > 0) {
      defaultTab = streams[0].source === 'tooniboy' ? 'main' : 'embeds';
    } else {
      defaultTab = 'main';
    }
  }

  // Numbering Duplicate Tooniboy Servers
  const serverCount: Record<string, number> = {};
  tooniboyStreams.forEach(s => { serverCount[s.server] = (serverCount[s.server] || 0) + 1; });
  const serverCurrentIndex: Record<string, number> = {};
  const numberedTooniboy = tooniboyStreams.map(s => {
    serverCurrentIndex[s.server] = (serverCurrentIndex[s.server] || 0) + 1;
    const num = serverCount[s.server] > 1 ? ` ${serverCurrentIndex[s.server]}` : '';
    return { ...s, displayName: `${s.server}${num}` };
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>${title || 'Stream'}</title>
  <style>${getPlayerStyles()}</style>
</head>
<body>
  <div id="player-wrapper">
    <iframe id="video-frame" src="${streams[0]?.url || ''}" allowfullscreen allow="autoplay; fullscreen; encrypted-media; picture-in-picture"></iframe>

    <div id="glass-spinner"></div>
    <div id="toast-notification">Server Switched</div>

    <div id="float-btn">
      <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
    </div>

    <div id="server-menu">
      
      <div class="menu-top-nav">
        <div class="menu-nav-btns">
          <button class="nav-btn has-ripple active" data-view="server" onclick="switchMenuView('server')">Server</button>
          <button class="nav-btn has-ripple" data-view="settings" onclick="switchMenuView('settings')">Settings</button>
        </div>
        <button class="close-btn has-ripple" onclick="closeMenu()">✕</button>
      </div>

      <!-- Server View -->
      <div class="menu-view active" id="view-server">
        <div class="tabs-container">
          ${renderTabs(type, defaultTab, numberedTooniboy, reanimeStreams, tmdbEmbeds, aniEmbeds)}
        </div>
        ${renderServerContents(type, defaultTab, numberedTooniboy, reanimeStreams, tmdbEmbeds, aniEmbeds)}
      </div>

      <!-- Settings View -->
      <div class="menu-view settings-view" id="view-settings">
        <div class="setting-item">
          <label class="setting-label">
            <span>Button Size</span>
            <span id="size-val">50%</span>
          </label>
          <!-- Range fixed to 10-100 -->
          <input type="range" class="setting-slider" id="size-slider" min="10" max="100" value="50" oninput="document.getElementById('size-val').innerText = this.value+'%'; updateSize(this.value)">
        </div>
        
        <div class="setting-item">
          <label class="setting-label">
            <span>Button Opacity</span>
            <span id="opacity-val">60%</span>
          </label>
          <!-- Range fixed to 10-100 -->
          <input type="range" class="setting-slider" id="opacity-slider" min="10" max="100" value="60" oninput="document.getElementById('opacity-val').innerText = this.value+'%'; updateOpacity(this.value)">
        </div>

        <p class="setting-hint">Tap & hold the floating menu for 0.5s to drag and reposition it.</p>
      </div>

    </div>
  </div>

  <script>${getPlayerScripts()}</script>
</body>
</html>`;
}
