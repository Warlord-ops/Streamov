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
    if (s.server === 'Anixo') name = s.server.replace('Anixo ', ''); // VS-1 Sub
    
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
      --glass-bg: rgba(20, 20, 25, 0.65);
      --glass-border: rgba(255, 255, 255, 0.12);
      --text-main: #f3f4f6;
      --text-muted: #9ca3af;
      --active-bg: rgba(255, 255, 255, 0.15);
      --red-glow: rgba(239, 68, 68, 0.2);
    }
    * { margin: 0; padding: 0; box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; -webkit-tap-highlight-color: transparent; }
    
    body { background: #000; color: var(--text-main); overflow: hidden; height: 100vh; width: 100vw; display: flex; align-items: center; justify-content: center; }
    
    /* 16:9 Ratio Protection */
    #player-wrapper { width: 100%; aspect-ratio: 16/9; max-height: 100vh; max-width: calc(100vh * 16 / 9); position: relative; background: #000; }
    iframe { width: 100%; height: 100%; border: none; display: block; }

    /* 🌟 Floating Trigger Button */
    #float-btn {
      position: absolute; top: 20px; right: 20px; width: 44px; height: 44px;
      background: var(--glass-bg); backdrop-filter: blur(16px) saturate(150%);
      border: 1px solid var(--glass-border); border-radius: 50%; z-index: 1000;
      display: flex; align-items: center; justify-content: center; cursor: pointer;
      opacity: 0.5; transition: opacity 0.3s, transform 0.2s; touch-action: none;
    }
    #float-btn:hover { opacity: 1; transform: scale(1.05); }
    #float-btn svg { width: 20px; height: 20px; fill: #fff; }

    /* 🌟 Server Menu Box */
    #server-menu {
      position: absolute; top: 70px; right: 20px; width: 280px; max-height: calc(100vh - 100px);
      background: var(--glass-bg); backdrop-filter: blur(20px) saturate(180%);
      border: 1px solid var(--glass-border); border-radius: 16px; padding: 12px;
      display: flex; flex-direction: column; gap: 10px; z-index: 999;
      box-shadow: 0 10px 40px rgba(0,0,0,0.6); transition: opacity 0.3s, transform 0.3s;
      transform-origin: top right; overscroll-behavior: contain;
    }
    .hidden { opacity: 0; transform: scale(0.95); pointer-events: none; }

    /* Close Button & Header */
    .menu-header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; border-bottom: 1px solid var(--glass-border); }
    .menu-title { font-size: 11px; letter-spacing: 1px; color: var(--text-muted); text-transform: uppercase; }
    .close-btn { background: none; border: none; color: #ccc; font-size: 18px; cursor: pointer; padding: 0 4px; transition: color 0.2s; }
    .close-btn:hover { color: #fff; }

    /* Tabs Container */
    .tabs-container { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; scrollbar-width: none; }
    .tabs-container::-webkit-scrollbar { display: none; }
    .tab-btn {
      background: rgba(255, 255, 255, 0.05); border: 1px solid transparent; color: var(--text-muted);
      padding: 8px 14px; border-radius: 20px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; transition: all 0.2s;
    }
    .tab-btn.active { background: rgba(255, 255, 255, 0.15); color: #fff; border-color: rgba(255,255,255,0.2); }
    .tab-btn.dead { color: #ef4444; background: var(--red-glow); border-color: rgba(239,68,68,0.3); }

    /* Server List Area */
    .server-content { display: none; flex-direction: column; gap: 12px; overflow-y: auto; padding-right: 4px; }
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
      transition: all 0.2s; text-align: left; display: flex; align-items: center; justify-content: space-between;
    }
    .srv-btn:hover { background: rgba(255,255,255,0.1); color: #fff; transform: translateY(-1px); }
    .srv-btn.active { background: var(--active-bg); color: #fff; border-color: rgba(255,255,255,0.3); font-weight: 700; }
    
    /* Green Dot for Active Server */
    .green-dot { display: none; width: 6px; height: 6px; background: #10b981; border-radius: 50%; box-shadow: 0 0 6px #10b981; }
    .srv-btn.active .green-dot { display: block; }

    .empty-msg { font-size: 12px; color: #ef4444; text-align: center; padding: 10px; font-style: italic; }

    /* Loading Spinner */
    #spinner {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 100;
      width: 40px; height: 40px; border: 3px solid rgba(255,255,255,0.1); border-top-color: #fff;
      border-radius: 50%; animation: spin 1s linear infinite; display: none;
    }
    @keyframes spin { to { transform: translate(-50%, -50%) rotate(360deg); } }

    /* Toast Notification */
    #toast {
      position: absolute; top: 20px; left: 50%; transform: translateX(-50%) translateY(-20px); z-index: 2000;
      background: var(--glass-bg); backdrop-filter: blur(10px); border: 1px solid var(--glass-border);
      padding: 8px 16px; border-radius: 30px; font-size: 12px; font-weight: 600; opacity: 0;
      transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275); pointer-events: none;
    }
    #toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

    /* Drag Mode Popup */
    #drag-popup {
      position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 2000;
      background: rgba(0, 122, 255, 0.8); backdrop-filter: blur(10px); color: #fff;
      padding: 8px 16px; border-radius: 30px; font-size: 12px; font-weight: 600; display: none;
    }

  </style>
</head>
<body>
  <div id="player-wrapper">
    <iframe id="video-frame" src="${streams[0]?.url || ''}" allowfullscreen allow="autoplay; fullscreen; encrypted-media"></iframe>
    
    <div id="spinner"></div>
    <div id="toast">Server Changed</div>
    <div id="drag-popup">Drag mode active</div>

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
          <button class="tab-btn ${aniEmbeds.filter(e=>e.server.includes('Anixo')).length > 0 ? 'active' : ''}" onclick="switchTab('vs-embed', this)">VS EMBED</button>
          <button class="tab-btn ${aniEmbeds.filter(e=>e.server.includes('Vidwave')).length > 0 ? 'active' : ''}" onclick="switchTab('h-embed', this)">H EMBED</button>
        ` : `
          <button class="tab-btn ${numberedTooniboy.length > 0 ? 'active' : 'dead'}" onclick="switchTab('main', this)">MAIN</button>
          <button class="tab-btn ${tmdbEmbeds.length > 0 ? 'active' : ''}" onclick="switchTab('embeds', this)">EMBEDS</button>
        `}
      </div>

      <div class="server-content ${type === 'ani' ? (reanimeStreams.length > 0 ? 'active' : '') : (numberedTooniboy.length > 0 ? 'active' : '')}" id="tab-main${type==='ani'?'-hd':''}">
        ${numberedTooniboy.length > 0 ? numberedTooniboy.map((s, i) => renderBtn(s, i === 0)).join('') : '<div class="empty-msg">[MAIN] doesn\'t have this stream</div>'}
        ${reanimeStreams.length > 0 ? `
          <div class="group"><span class="group-label">SUB</span><div class="btn-grid">${reanimeStreams.filter(s=>s.type==='sub').map((s, i) => renderBtn(s, i === 0 && reanimeStreams.length > 0)).join('')}</div></div>
          <div class="group"><span class="group-label">DUB</span><div class="btn-grid">${reanimeStreams.filter(s=>s.type==='dub').map((s, i) => renderBtn(s, false)).join('')}</div></div>
        ` : ''}
      </div>

      <div class="server-content" id="tab-embeds">
        ${tmdbEmbeds.map((s, i) => renderBtn(s, false)).join('')}
      </div>

      ${type === 'ani' ? `
      <div class="server-content" id="tab-vs-embed">
        ${aniEmbeds.filter(e=>e.server.includes('Anixo')).length > 0 ? `
          <div class="group"><span class="group-label">SUB</span><div class="btn-grid">${aniEmbeds.filter(e=>e.server.includes('Anixo') && e.type==='sub').map((s, i) => renderBtn(s, false)).join('')}</div></div>
          <div class="group"><span class="group-label">DUB</span><div class="btn-grid">${aniEmbeds.filter(e=>e.server.includes('Anixo') && e.type==='dub').map((s, i) => renderBtn(s, false)).join('')}</div></div>
        ` : '<div class="empty-msg">No streams found</div>'}
      </div>

      <div class="server-content" id="tab-h-embed">
        ${aniEmbeds.filter(e=>e.server.includes('Vidwave')).length > 0 ? aniEmbeds.filter(e=>e.server.includes('Vidwave')).map((s, i) => renderBtn(s, false)).join('') : '<div class="empty-msg">No streams found</div>'}
      </div>
      ` : ''}

    </div>
  </div>

  <script>
    const floatBtn = document.getElementById('float-btn');
    const menu = document.getElementById('server-menu');
    const iframe = document.getElementById('video-frame');
    const spinner = document.getElementById('spinner');
    const toast = document.getElementById('toast');
    const dragPopup = document.getElementById('drag-popup');
    
    let autoHideTimer;
    let isDragging = false;
    let pressTimer;

    // 🎯 Load Saved Position
    const savedPos = localStorage.getItem('btn_pos');
    if (savedPos) {
      const { x, y } = JSON.parse(savedPos);
      floatBtn.style.left = x + 'px';
      floatBtn.style.top = y + 'px';
      floatBtn.style.right = 'auto';
    }

    // 🎯 Menu Open/Close Logic
    function toggleMenu() {
      if (menu.classList.contains('hidden')) {
        menu.classList.remove('hidden');
        resetAutoHide();
      } else {
        closeMenu();
      }
    }
    function closeMenu() {
      menu.classList.add('hidden');
      clearTimeout(autoHideTimer);
    }
    function resetAutoHide() {
      clearTimeout(autoHideTimer);
      autoHideTimer = setTimeout(() => { closeMenu(); }, 30000); // 30s
    }

    // 🎯 Tab Switching
    function switchTab(tabId, btn) {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.server-content').forEach(c => c.classList.remove('active'));
      document.getElementById('tab-' + tabId).classList.add('active');
      resetAutoHide();
    }

    // 🎯 Server Switch Logic
    function switchServer(url, btn, serverName) {
      document.querySelectorAll('.srv-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      spinner.style.display = 'block';
      iframe.src = ''; // Force reset
      
      setTimeout(() => {
        iframe.src = url;
        setTimeout(() => { spinner.style.display = 'none'; }, 1500); // Fallback hide
      }, 50);

      // Toast
      toast.innerText = \`Switched to \${serverName}\`;
      toast.classList.add('show');
      setTimeout(() => { toast.classList.remove('show'); }, 3000);
      
      closeMenu();
    }

    // 🎯 Drag & Tap Logic (Float Button)
    const startPress = (e) => {
      pressTimer = setTimeout(() => {
        isDragging = true;
        dragPopup.style.display = 'block';
        setTimeout(() => { dragPopup.style.display = 'none'; }, 4000);
      }, 2000);
    };

    const cancelPress = () => { clearTimeout(pressTimer); };

    floatBtn.addEventListener('mousedown', startPress);
    floatBtn.addEventListener('touchstart', startPress);
    floatBtn.addEventListener('mouseup', () => { if (!isDragging) toggleMenu(); cancelPress(); });
    floatBtn.addEventListener('touchend', () => { if (!isDragging) toggleMenu(); cancelPress(); });

    // Drag Movement
    let startX, startY;
    floatBtn.addEventListener('mousedown', (e) => { startX = e.clientX; startY = e.clientY; });
    document.addEventListener('mousemove', (e) => {
      if (isDragging) {
        floatBtn.style.left = (e.clientX - 22) + 'px';
        floatBtn.style.top = (e.clientY - 22) + 'px';
        floatBtn.style.right = 'auto';
      }
    });
    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        localStorage.setItem('btn_pos', JSON.stringify({ x: parseInt(floatBtn.style.left), y: parseInt(floatBtn.style.top) }));
      }
    });

    // Touch Support for Drag
    floatBtn.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; });
    document.addEventListener('touchmove', (e) => {
      if (isDragging) {
        floatBtn.style.left = (e.touches[0].clientX - 22) + 'px';
        floatBtn.style.top = (e.touches[0].clientY - 22) + 'px';
        floatBtn.style.right = 'auto';
      }
    });
    document.addEventListener('touchend', () => {
       if (isDragging) {
        isDragging = false;
        localStorage.setItem('btn_pos', JSON.stringify({ x: parseInt(floatBtn.style.left), y: parseInt(floatBtn.style.top) }));
      }
    });

    // Pause timer on interaction
    menu.addEventListener('mouseenter', () => clearTimeout(autoHideTimer));
    menu.addEventListener('touchstart', () => clearTimeout(autoHideTimer));
    menu.addEventListener('mouseleave', () => resetAutoHide());
  </script>
</body>
</html>`;
}
