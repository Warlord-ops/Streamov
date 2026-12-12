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
      --glass-bg: rgba(15, 15, 20, 0.92);
      --glass-border: rgba(255, 255, 255, 0.15);
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --active-bg: rgba(255, 255, 255, 0.15);
      --red-glow: rgba(239, 68, 68, 0.2);
    }
    * { margin: 0; padding: 0; box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; -webkit-tap-highlight-color: transparent; }
    
    body { background: #000; color: var(--text-main); overflow: hidden; height: 100vh; width: 100vw; display: flex; align-items: center; justify-content: center; }
    
    /* 🎯 16:9 Ratio Protection */
    #player-wrapper { width: 100%; aspect-ratio: 16/9; max-height: 100vh; max-width: calc(100vh * 16 / 9); position: relative; background: #000; overflow: hidden; }
    iframe { width: 100%; height: 100%; border: none; display: block; }

    /* 🌟 Floating Trigger Button (Position set via JS) */
    #float-btn {
      position: absolute; width: 40px; height: 40px;
      background: var(--glass-bg); backdrop-filter: blur(16px) saturate(150%);
      border: 1px solid var(--glass-border); border-radius: 50%; z-index: 1000;
      display: flex; align-items: center; justify-content: center; cursor: pointer;
      opacity: 0.6; touch-action: none;
    }
    #float-btn svg { width: 18px; height: 18px; fill: #fff; }

    /* 🌟 Server Menu Box (Center Modal within player) */
    #server-menu {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
      width: 95%; max-width: 450px; max-height: 90%;
      background: var(--glass-bg); backdrop-filter: blur(24px) saturate(180%);
      border: 1px solid var(--glass-border); border-radius: 16px; padding: 16px;
      display: flex; flex-direction: column; gap: 12px; z-index: 999;
      box-shadow: 0 20px 50px rgba(0,0,0,0.8); overscroll-behavior: contain;
      overflow: hidden; /* Prevents child bleed */
    }
    .hidden { display: none !important; }

    /* Close Button & Header */
    .menu-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 1px solid var(--glass-border); flex-shrink: 0; }
    .menu-title { font-size: 13px; letter-spacing: 1px; color: var(--text-muted); text-transform: uppercase; font-weight: 700; }
    .close-btn { background: none; border: none; color: #ccc; font-size: 22px; cursor: pointer; padding: 0 4px; transition: color 0.2s; }
    .close-btn:hover { color: #fff; }

    /* Tabs Container */
    .tabs-container { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; flex-shrink: 0; }
    .tabs-container::-webkit-scrollbar { display: none; }
    .tab-btn {
      background: rgba(255, 255, 255, 0.05); border: 1px solid transparent; color: var(--text-muted);
      padding: 8px 16px; border-radius: 20px; font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; transition: all 0.2s;
    }
    .tab-btn.active { background: rgba(255, 255, 255, 0.15); color: #fff; border-color: rgba(255,255,255,0.3); }
    .tab-btn.dead { color: #ef4444; background: var(--red-glow); border-color: rgba(239,68,68,0.3); }

    /* Server List Area */
    .server-content { 
      display: none; flex-direction: column; gap: 8px; overflow-y: auto; 
      flex: 0 1 auto; /* Don't stretch if content is less, but shrink if too big */
      min-height: 0; padding-right: 6px; 
    }
    .server-content.active { display: flex; }
    
    /* Custom Scrollbar */
    .server-content::-webkit-scrollbar { width: 4px; }
    .server-content::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 4px; }

    /* Server Groups (Sub/Dub) */
    .group { display: flex; flex-direction: column; gap: 8px; }
    .group-label { font-size: 11px; color: var(--text-muted); font-weight: 700; letter-spacing: 0.5px; }
    .btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    
    /* Server Buttons */
    .srv-btn {
      background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.05); color: #ddd;
      padding: 12px; border-radius: 10px; font-size: 13px; font-weight: 500; cursor: pointer;
      text-align: left; display: flex; align-items: center; justify-content: space-between; transition: all 0.2s;
    }
    .srv-btn:hover { background: rgba(255,255,255,0.1); }
    .srv-btn.active { background: var(--active-bg); color: #fff; border-color: rgba(255,255,255,0.3); font-weight: 700; }

    .empty-msg { font-size: 13px; color: #ef4444; text-align: center; padding: 20px; font-style: italic; }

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
    
    const btnSize = 40; 
    const savedPos = localStorage.getItem('btn_pos');
    
    // 🎯 Load Saved Position or Default to Bottom-Right
    if (savedPos) {
      const { x, y } = JSON.parse(savedPos);
      if (x >= 0 && x <= wrapper.clientWidth - btnSize && y >= 0 && y <= wrapper.clientHeight - btnSize) {
        floatBtn.style.left = x + 'px';
        floatBtn.style.top = y + 'px';
      } else {
        setDefaultPosition();
      }
    } else {
      setDefaultPosition();
    }

    function setDefaultPosition() {
      floatBtn.style.left = (wrapper.clientWidth - btnSize - 15) + 'px';
      floatBtn.style.top = (wrapper.clientHeight - btnSize - 15) + 'px';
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
      
      const content = document.getElementById('tab-' + tabId);
      content.classList.add('active');
      content.scrollTop = 0; // Reset scroll on tab switch
    }

    function switchServer(url, btn, serverName) {
      document.querySelectorAll('.srv-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      iframe.src = url;
      closeMenu();
    }

    // 🎯 Smooth Drag Logic (1s Hold)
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
      
      // 1 Second Hold to initiate Drag
      pressTimer = setTimeout(() => {
        isDragging = true;
        floatBtn.style.opacity = '1';
        if (navigator.vibrate) navigator.vibrate(50); 
      }, 1000);
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDragging) {
        if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
          clearTimeout(pressTimer);
        }
        return;
      }

      let newX = initialX + (e.clientX - startX);
      let newY = initialY + (e.clientY - startY);

      if (newX < 0) newX = 0;
      if (newY < 0) newY = 0;
      if (newX > wrapper.clientWidth - btnSize) newX = wrapper.clientWidth - btnSize;
      if (newY > wrapper.clientHeight - btnSize) newY = wrapper.clientHeight - btnSize;

      floatBtn.style.left = newX + 'px';
      floatBtn.style.top = newY + 'px';
    });

    window.addEventListener('pointerup', (e) => {
      clearTimeout(pressTimer);
      
      if (isDragging) {
        isDragging = false;
        floatBtn.style.opacity = '0.6';
        localStorage.setItem('btn_pos', JSON.stringify({ x: floatBtn.offsetLeft, y: floatBtn.offsetTop }));
      } else {
        if (Math.abs(e.clientX - startX) < 10 && Math.abs(e.clientY - startY) < 10) {
          toggleMenu();
        }
      }
    });

    // Handle window resize to keep button inside
    window.addEventListener('resize', () => {
        if (floatBtn.offsetLeft > wrapper.clientWidth - btnSize) {
            floatBtn.style.left = (wrapper.clientWidth - btnSize) + 'px';
        }
        if (floatBtn.offsetTop > wrapper.clientHeight - btnSize) {
            floatBtn.style.top = (wrapper.clientHeight - btnSize) + 'px';
        }
    });
  </script>
</body>
</html>`;
}
