import { StreamLink } from './types';

export function generatePlayerHTML(
  streams: StreamLink[],
  title: string,
  tmdbId: string,
  season: string,
  episode: string
): string {
  if (streams.length === 0) {
    return `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"><title>${title}</title></head>
<body style="background:#000;color:#fff;font-family:sans-serif;text-align:center;padding:50px;">
  <h1>😔 No streams found</h1>
  <p>Could not find streams for: <strong>${title}</strong></p>
  <p style="color:#888;font-size:13px;">TMDB ID: ${tmdbId} | S${season} E${episode}</p>
</body>
</html>`;
  }

  const serverButtons = streams
    .map(
      (s, index) =>
        `<button class="server-btn ${
          index === 0 ? 'active' : ''
        }" onclick="switchServer('${s.url.replace(/'/g, "\\'")}', this)">${
          s.server
        }</button>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; color: #fff; font-family: sans-serif; overflow: hidden; height: 100vh; width: 100vw; }
    #player-container { position: relative; width: 100%; height: 100%; }
    iframe { width: 100%; height: 100%; border: none; display: block; }
    #server-menu {
      position: absolute;
      top: 20px;
      right: 20px;
      background: rgba(15, 15, 20, 0.85);
      backdrop-filter: blur(10px);
      padding: 12px;
      border-radius: 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      transition: opacity 0.5s ease, transform 0.5s ease;
      z-index: 100;
      border: 1px solid rgba(255,255,255,0.15);
      box-shadow: 0 8px 32px rgba(0,0,0,0.5);
    }
    .server-btn {
      padding: 8px 16px;
      background: rgba(255,255,255,0.1);
      border: none;
      color: #ccc;
      border-radius: 6px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 600;
      transition: all 0.2s;
      text-align: left;
    }
    .server-btn:hover { background: rgba(255,255,255,0.2); color: #fff; }
    .server-btn.active { background: #3b82f6; color: #fff; }
    .hidden { opacity: 0; pointer-events: none; transform: translateY(-10px); }
    #show-menu-btn {
      position: absolute;
      top: 20px;
      right: 20px;
      width: 44px;
      height: 44px;
      background: rgba(0,0,0,0.6);
      border: 1px solid rgba(255,255,255,0.2);
      border-radius: 50%;
      color: white;
      font-size: 20px;
      cursor: pointer;
      opacity: 0;
      transition: opacity 0.3s;
      z-index: 90;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #show-menu-btn:hover { opacity: 1 !important; }
  </style>
</head>
<body>
  <div id="player-container">
    <iframe 
      id="video-frame" 
      src="${streams[0].url}" 
      allowfullscreen 
      allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
      referrerpolicy="no-referrer-when-downgrade"
    ></iframe>
    <div id="server-menu">
      <span style="font-size:11px; color:#888; margin-bottom:4px;">SELECT SERVER</span>
      ${serverButtons}
    </div>
    <button id="show-menu-btn" onclick="showMenu()">⚙</button>
  </div>
  <script>
    const menu = document.getElementById('server-menu');
    const showBtn = document.getElementById('show-menu-btn');

    setTimeout(() => {
      menu.classList.add('hidden');
      showBtn.style.opacity = '0.5';
    }, 3000);

    function showMenu() {
      menu.classList.remove('hidden');
      showBtn.style.opacity = '0';
      setTimeout(() => {
        menu.classList.add('hidden');
        showBtn.style.opacity = '0.5';
      }, 3000);
    }

    function switchServer(url, btn) {
      document.getElementById('video-frame').src = url;
      document.querySelectorAll('.server-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    }
  </script>
</body>
</html>`;
}
