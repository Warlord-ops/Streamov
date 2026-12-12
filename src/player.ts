import { StreamLink } from './types';

export function generatePlayerHTML(
  streams: StreamLink[],
  title: string,
  type: 'tv' | 'movie' | 'ani',
  id: string,
  season: string,
  episode: string
): string {
  
  // ১. সার্ভারগুলোকে ক্যাটাগরি অনুযায়ী গ্রুপ করা
  const tooniboyStreams = streams.filter(s => s.source === 'tooniboy');
  const reanimeStreams = streams.filter(s => s.source === 'reanime');
  const tmdbEmbeds = streams.filter(s => s.source === 'embed' && type !== 'ani');
  const aniEmbeds = streams.filter(s => s.source === 'embed' && type === 'ani');

  // Tooniboy সার্ভার নেম্বারিং (Filesforever 1, Filesforever 2)
  const serverCount: Record<string, number> = {};
  tooniboyStreams.forEach(s => { serverCount[s.server] = (serverCount[s.server] || 0) + 1; });
  const serverCurrentIndex: Record<string, number> = {};
  const numberedTooniboy = tooniboyStreams.map(s => {
    serverCurrentIndex[s.server] = (serverCurrentIndex[s.server] || 0) + 1;
    const num = serverCount[s.server] > 1 ? ` ${serverCurrentIndex[s.server]}` : '';
    return { ...s, displayName: `${s.server}${num}` };
  });

  // UI জেনারেট করার হেল্পার ফাংশন
  const renderBtn = (s: StreamLink, isFirst: boolean) => {
    let name = s.server;
    if (s.source === 'tooniboy') name = (s as any).displayName;
    if (s.source === 'reanime') name = s.server.replace('HD-', 'HD ');
    
    const safeUrl = s.url.replace(/'/g, "\\'");
    return `<button class="srv-btn ${isFirst ? 'active' : ''}" onclick="switchServer('${safeUrl}', this, '${name}')">${name}</button>`;
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>${title || 'Stream'}</title>
  <style>
    :root {
      --glass-bg: rgba(20, 20, 25, 0.85);
      --glass-border: rgba(255, 255, 255, 0.15);
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --active-bg: rgba(255, 255, 255, 0.15);
      --red-glow: rgba(239, 68, 68, 0.2);
    }
    * { margin: 0; padding: 0; box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; -webkit-tap-highlight-color: transparent; }
    
    body { background: #000; color: var(--text-main); overflow: hidden; height: 100vh; width: 100vw; display: flex; align-items: center; justify-content: center; }
    
    /* 🎯 16:9 Ratio Protection (Menu stays inside this) */
    #player-wrapper { width: 100%; aspect-ratio: 16/9; max-height: 100vh; max-width: calc(100vh * 16 / 9); position: relative; background: #000; overflow: hidden; }
    iframe { width: 100%; height: 100%; border: none; display: block; }

    /* 🌟 Floating Trigger Button */
    #float-btn {
      position: absolute; top: 20px; right: 20px; width: 40px; height: 40px;
      background: var(--glass-bg); backdrop-filter: blur(16px) saturate(150%);
      border: 1px solid var(--glass-border); border-radius: 50%; z-index: 1000;
      display: flex; align-items: center; justify-content: center; cursor: pointer;
      opacity: 0.6; touch-action: none;
    }
    #float-btn svg { width: 18px; height: 18px; fill: #fff; }

    /* 🌟 Server Menu Box (Strictly inside 16:9) */
    #server-menu {
      position: absolute; top: 65px; right: 15px; width: 280px; 
      max-width: calc(100% - 30px);
      max-height: calc(100% - 75px); /* Strictly keeps it inside video area */
      background: var(--glass-bg); backdrop-filter: blur(20px) saturate(180%);
      border: 1px solid var(--glass-border); border-radius: 16px; padding: 12px;
      display: flex; flex-direction: column; gap: 10px; z-index: 999;
      box-shadow: 0 10px 40px rgba(0,0,0,0.6);
      overscroll-behavior: contain;
    }
    .hidden { display: none !important; }

    /* Close Button & Header */
    .menu-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; border-bottom: 1px solid var(--glass-border); }
    .menu-title { font-size: 11px; letter-spacing: 1px; color: var(--text-muted); text-transform: uppercase; }
    .close-btn { background: none; border: none; color: #ccc; font-size: 18px; cursor: pointer; padding: 0 4px; }
    .close-btn:hover { color: #fff; }

    /* Tabs Container */
    .tabs-container { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; flex-shrink: 0; }
    .tabs-container::-webkit-scrollbar { display: none; }
    .tab-btn {
      background: rgba(255, 255, 255, 0.05); border: 1px solid transparent; color: var(--text-muted);
      padding: 8px 14px; border-radius: 20px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap;
    }
    .tab-btn.active { background: rgba(255, 255, 255, 0.15); color: #fff; border-color: rgba(255,255,255,0.2); }
    .tab-btn.dead { color: #ef4444; background: var(--red-glow); border-color: rgba(239,68,68,0.3); }

    /* Server List Area */
    .server-content { display: none; flex-direction: column; gap: 12px; overflow-y: auto; padding-right: 4px; flex: 1; }
    .server-content.active { display: flex; }
    
    /* Custom Scrollbar */
    .server-content::-webkit-scrollbar { width: 4px; }
    .server-content::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 4px; }

    /* Server Groups (Sub/Dub) */
    .group { display: flex; flex-direction: column; gap: 6px; }
    .group-label { font-size: 10px; color: var(--text-muted); font-weight: 700; letter-spacing: 0.5px; }
    .btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    
    /* Server Buttons */
    .srv-btn {
      background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.05); color: #ddd;
      padding: 10px; border-radius: 10px; font-size: 12px; font-weight: 500; cursor: pointer;
      text-align: left; display: flex; align-items: center; justify-content: space-between;
    }
    .srv-btn.active { background: var(--active-bg); color: #fff; border-color: rgba(255,255,255,0.3); font-weight: 700; }

    .empty-msg { font-size: 12px; color: #ef4444; text-align: center; padding: 10px; font-style: italic; }

  </style>
</head>
<body>
  <div id="player-wrapper">
    <iframe id="video-frame" src="${streams[0]?.url || ''}" allowfullscreen allow="autoplay; fullscreen; encrypted-media; picture-in-picture"></iframe>

    <div id="float-btn">
      <svg viewBox="0 0 24 24"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>
    </div>

    <div id="server-menu" class="hidden">
      <div class="menu-header">
        <span class="menu-title">Select Server</span>
        <button class="close-btn" onclick="closeMenu()">✕</button>
      </div>

      <div class="tabs-container">
        ${type === 'ani' ? `
          <button class="tab-btn ${reanimeStreams.length > 0 ? 'active' : 'dead'}" onclick="switchTab('main-hd', this)">MAIN HD</button>
          <button class="tab-btn ${aniEmbeds.filter(e=>e.server.includes('Vidstream')).length > 0 ? 'active' : ''}" onclick="switchTab('vs-embed', this)">VS EMBED</button>
          <button class="tab-btn ${aniEmbeds.filter(e=>e.server === 'H-PLAY').length > 0 ? 'active' : ''}" onclick="switchTab('h-embed', this)">H EMBED</button>
        ` : `
          <button class="tab-btn ${numberedTooniboy.length > 0 ? 'active' : 'dead'}" onclick="switchTab('main', this)">MAIN</button>
          <button class="tab-btn ${tmdbEmbeds.length > 0 ? 'active' : ''}" onclick="switchTab('embeds', this)">EMBEDS</button>
        `}
      </div>

      <div class="server-content ${type === 'ani' ? (reanimeStreams.length > 0 ? 'active' : '') : (numberedTooniboy.length > 0 ? 'active' : '')}" id="tab-main${type==='ani'?'-hd':''}">
        ${type !== 'ani' && numberedTooniboy.length > 0 ? numberedTooniboy.map((s, i) => renderBtn(s, i === 0)).join('') : ''}
        ${type !== 'ani' && numberedTooniboy.length === 0 ? '<div class="empty-msg">[MAIN] doesn\'t have this stream</div>' : ''}

        ${type === 'ani' && reanimeStreams.length > 0 ? `
          <div class="group"><span class="group-label">SUB</span><div class="btn-grid">${reanimeStreams.filter(s=>s.type==='sub').map((s, i) => renderBtn(s, i === 0 && reanimeStreams.length > 0)).join('')}</div></div>
          <div class="group"><span class="group-label">DUB</span><div class="btn-grid">${reanimeStreams.filter(s=>s.type==='dub').map((s, i) => renderBtn(s, false)).join('')}</div></div>
        ` : ''}
        ${type === 'ani' && reanimeStreams.length === 0 ? '<div class="empty-msg">[MAIN HD] doesn\'t have this stream</div>' : ''}
      </div>

      <div class="server-content" id="tab-embeds">
        ${tmdbEmbeds.map((s, i) => renderBtn(s, false)).join('')}
      </div>

      ${type === 'ani' ? `
      <div class="server-content" id="tab-vs-embed">
        ${aniEmbeds.filter(e=>e.server.includes('Vidstream')).length > 0 ? `
          <div class="group"><span class="group-label">SUB</span><div class="btn-grid">${aniEmbeds.filter(e=>e.server.includes('Vidstream') && e.type==='sub').map((s, i) => renderBtn(s, false)).join('')}</div></div>
          <div class="group"><span class="group-label">DUB</span><div class="btn-grid">${aniEmbeds.filter(e=>e.server.includes('Vidstream') && e.type==='dub').map((s, i) => renderBtn(s, false)).join('')}</div></div>
        ` : '<div class="empty-msg">No streams found</div>'}
      </div>

      <div class="server-content" id="tab-h-embed">
        ${aniEmbeds.filter(e=>e.server === 'H-PLAY').length > 0 ? aniEmbeds.filter(e=>e.server === 'H-PLAY').map((s, i) => renderBtn(s, false)).join('') : '<div class="empty-msg">No streams found</div>'}
      </div>
      ` : ''}

    </div>
  </div>

  <script>
    const floatBtn = document.getElementById('float-btn');
    const wrapper = document.getElementById('player-wrapper');
    const menu = document.getElementById('server-menu');
    const iframe = document.getElementById('video-frame');
    
    const btnSize = 40; // Updated to match CSS
    const savedPos = localStorage.getItem('btn_pos');
    
    // 🎯 Load Saved Position with Boundary Check
    if (savedPos) {
      const { x, y } = JSON.parse(savedPos);
      // Ensure saved position is within current wrapper boundaries
      if (x >= 0 && x <= wrapper.clientWidth - btnSize && y >= 0 && y <= wrapper.clientHeight - btnSize) {
        floatBtn.style.left = x + 'px';
        floatBtn.style.top = y + 'px';
        floatBtn.style.right = 'auto';
      } else {
        localStorage.removeItem('btn_pos');
      }
    }

    // 🎯 Menu Logic
    function toggleMenu() {
      if (menu.classList.contains('hidden')) {
        menu.classList.remove('hidden');
      } else {
        menu.classList.add('hidden');
      }
    }
    function closeMenu() {
      menu.classList.add('hidden');
    }

    function switchTab(tabId, btn) {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.server-content').forEach(c => c.classList.remove('active'));
      document.getElementById('tab-' + tabId).classList.add('active');
    }

    function switchServer(url, btn, serverName) {
      document.querySelectorAll('.srv-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      iframe.src = url; // Direct switch
      closeMenu();
    }

    // 🎯 Drag Logic (Optimized & Boundary Constrained)
    let pressTimer;
    let isDragging = false;
    let startX, startY, initialX, initialY;

    floatBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault(); 
      
      startX = e.clientX;
      startY = e.clientY;
      initialX = floatBtn.offsetLeft;
      initialY = floatBtn.offsetTop;
      
      // Minimum Hold: 1 Second
      pressTimer = setTimeout(() => {
        isDragging = true;
        floatBtn.style.opacity = '1';
      }, 1000);
    });

    window.addEventListener('pointermove', (e) => {
      if (isDragging) {
        let newX = initialX + (e.clientX - startX);
        let newY = initialY + (e.clientY - startY);

        // Strict Boundaries based on #player-wrapper
        if (newX < 0) newX = 0;
        if (newY < 0) newY = 0;
        if (newX > wrapper.clientWidth - btnSize) newX = wrapper.clientWidth - btnSize;
        if (newY > wrapper.clientHeight - btnSize) newY = wrapper.clientHeight - btnSize;

        floatBtn.style.left = newX + 'px';
        floatBtn.style.top = newY + 'px';
        floatBtn.style.right = 'auto';
      }
    });

    window.addEventListener('pointerup', (e) => {
      clearTimeout(pressTimer);
      
      if (isDragging) {
        isDragging = false;
        floatBtn.style.opacity = '0.6';
        localStorage.setItem('btn_pos', JSON.stringify({ x: floatBtn.offsetLeft, y: floatBtn.offsetTop }));
      } else {
        // Tap response (only if not moved)
        if (Math.abs(e.clientX - startX) < 10 && Math.abs(e.clientY - startY) < 10) {
          toggleMenu();
        }
      }
    });
  </script>
</body>
</html>`;
}
