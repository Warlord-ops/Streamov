export const getPlayerStyles = () => `
  :root {
    --glass-bg: rgba(15, 15, 20, 0.92);
    --glass-border: rgba(255, 255, 255, 0.15);
    --text-main: #f3f4f6;
    --text-muted: #9ca3af;
    --active-bg: rgba(255, 255, 255, 0.15);
    --red-glow: rgba(239, 68, 68, 0.2);
    --btn-size: 40px;
    --btn-opacity: 0.6;
  }

  * { 
    margin: 0; padding: 0; box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; 
    -webkit-tap-highlight-color: transparent; 
    user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; 
  }
  
  body { background: #000; color: var(--text-main); overflow: hidden; height: 100vh; width: 100vw; display: flex; align-items: center; justify-content: center; }
  
  #player-wrapper { 
    width: 100%; aspect-ratio: 16/9; max-height: 100vh; max-width: calc(100vh * 16 / 9); 
    position: relative; background: #000; overflow: hidden; 
  }
  
  iframe { width: 100%; height: 100%; border: none; display: block; }

  /* Ripple Effect Styles */
  .has-ripple { position: relative; overflow: hidden; }
  .ripple {
    position: absolute; border-radius: 50%; background: rgba(255, 255, 255, 0.25);
    transform: scale(0); animation: ripple-anim 0.6s linear; pointer-events: none;
  }
  @keyframes ripple-anim { to { transform: scale(4); opacity: 0; } }

  /* 🌟 Floating Trigger Button */
  #float-btn {
    position: absolute; width: var(--btn-size); height: var(--btn-size);
    background: var(--glass-bg); backdrop-filter: blur(16px) saturate(150%);
    border: 1px solid var(--glass-border); border-radius: 50%; z-index: 1000;
    display: flex; align-items: center; justify-content: center; cursor: pointer;
    opacity: var(--btn-opacity); touch-action: none; transition: opacity 0.2s, transform 0.2s;
  }
  #float-btn svg { width: 50%; height: 50%; fill: #fff; pointer-events: none; }

  /* 🌟 Server Menu Box */
  #server-menu {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) scale(0.95);
    width: 90%; max-width: 400px; height: 85%; max-height: 85%;
    background: var(--glass-bg); backdrop-filter: blur(24px) saturate(180%);
    border: 1px solid var(--glass-border); border-radius: 16px; padding: 12px;
    display: flex; flex-direction: column; gap: 8px; z-index: 999;
    box-shadow: 0 20px 50px rgba(0,0,0,0.8); opacity: 0; pointer-events: none;
    transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  }
  #server-menu.open { opacity: 1; transform: translate(-50%, -50%) scale(1); pointer-events: auto; }

  /* Top Menu Nav */
  .menu-top-nav { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 1px solid var(--glass-border); flex-shrink: 0; }
  .menu-nav-btns { display: flex; gap: 8px; }
  .nav-btn { 
    background: none; border: none; color: var(--text-muted); font-size: 13px; font-weight: 600; 
    cursor: pointer; padding: 6px 12px; border-radius: 8px; transition: all 0.2s; outline: none;
  }
  .nav-btn.active { color: #fff; background: rgba(255, 255, 255, 0.12); }
  .close-btn { background: none; border: none; color: #ccc; font-size: 18px; cursor: pointer; padding: 4px; font-weight: bold; border-radius: 50%; outline: none; }

  /* View Containers */
  .menu-view { 
    display: none; flex-direction: column; flex: 1; min-height: 0; gap: 8px; 
    opacity: 0; transform: translateY(5px); transition: opacity 0.2s, transform 0.2s;
  }
  .menu-view.active { display: flex; opacity: 1; transform: translateY(0); }

  /* Tabs Container */
  .tabs-container { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 2px; scrollbar-width: none; flex-shrink: 0; }
  .tabs-container::-webkit-scrollbar { display: none; }
  .tab-btn {
    background: rgba(255, 255, 255, 0.05); border: 1px solid transparent; color: var(--text-muted);
    padding: 6px 14px; border-radius: 14px; font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; 
    transition: all 0.2s; outline: none;
  }
  .tab-btn.active { background: rgba(255, 255, 255, 0.15); color: #fff; border-color: rgba(255,255,255,0.3); }
  .tab-btn.dead { color: #ef4444; background: var(--red-glow); border-color: rgba(239,68,68,0.3); }

  /* Server List Area */
  .server-content { display: none; flex-direction: column; gap: 8px; overflow-y: auto; flex: 1; min-height: 0; padding-right: 4px; overscroll-behavior: contain; }
  .server-content.active { display: flex; }
  
  .server-content::-webkit-scrollbar { width: 4px; }
  .server-content::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 4px; }

  .group { display: flex; flex-direction: column; gap: 6px; }
  .group-label { font-size: 10px; color: var(--text-muted); font-weight: 700; letter-spacing: 0.5px; margin-top: 4px; }
  .btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  
  /* Server Buttons */
  .srv-btn {
    background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.05); color: #ddd;
    padding: 10px; border-radius: 8px; font-size: 13px; font-weight: 500; cursor: pointer;
    text-align: left; display: flex; align-items: center; justify-content: space-between; transition: all 0.2s; outline: none;
  }
  .srv-btn.active { background: var(--active-bg); color: #fff; border-color: rgba(255,255,255,0.3); font-weight: 700; }

  .green-dot { width: 8px; height: 8px; background: #10b981; border-radius: 50%; box-shadow: 0 0 8px #10b981; display: none; }
  .srv-btn.active .green-dot { display: block; }

  .empty-msg { font-size: 13px; color: #ef4444; text-align: center; padding: 20px; font-style: italic; }

  /* Settings View */
  .settings-view { padding: 10px 5px; gap: 24px; overflow-y: auto; }
  .setting-item { display: flex; flex-direction: column; gap: 10px; }
  .setting-label { font-size: 13px; color: var(--text-main); display: flex; justify-content: space-between; font-weight: 600; }
  .setting-slider { width: 100%; accent-color: #3b82f6; cursor: pointer; height: 6px; border-radius: 3px; }
  .setting-hint { font-size: 11px; color: var(--text-muted); text-align: center; margin-top: 15px; font-style: italic; padding-bottom: 10px; }

  /* Glass Spinner */
  #glass-spinner {
    position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 2000;
    width: 50px; height: 50px; border: 3px solid rgba(255,255,255,0.1); border-top-color: #fff;
    border-radius: 50%; animation: spin 1s linear infinite; display: none;
    backdrop-filter: blur(4px); box-shadow: 0 0 20px rgba(0,0,0,0.5);
  }
  @keyframes spin { 100% { transform: translate(-50%, -50%) rotate(360deg); } }

  /* Toast Notification (Smooth Animation) */
  #toast-notification {
    position: absolute; top: 20px; left: 50%; transform: translateX(-50%) translateY(-20px) scale(0.9); z-index: 2001;
    background: var(--glass-bg); backdrop-filter: blur(10px); border: 1px solid var(--glass-border);
    padding: 8px 16px; border-radius: 20px; font-size: 12px; font-weight: 600; color: #fff;
    opacity: 0; transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1); pointer-events: none;
    box-shadow: 0 4px 15px rgba(0,0,0,0.5); white-space: nowrap;
  }
  #toast-notification.show { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
`;
