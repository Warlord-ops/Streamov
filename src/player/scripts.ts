export const getPlayerScripts = () => `
  const floatBtn = document.getElementById('float-btn');
  const wrapper = document.getElementById('player-wrapper');
  const menu = document.getElementById('server-menu');
  const iframe = document.getElementById('video-frame');
  const spinner = document.getElementById('glass-spinner');
  const toast = document.getElementById('toast-notification');

  // 🎯 Load Settings
  const savedSize = localStorage.getItem('btn_size') || '50';
  const savedOpacity = localStorage.getItem('btn_opacity') || '60';
  
  function applySize(val) {
    // Map 10-100 to actual px (e.g., 10 -> 20px, 50 -> 40px, 100 -> 80px)
    const px = 20 + (val / 100) * 60;
    document.documentElement.style.setProperty('--btn-size', px + 'px');
  }

  applySize(parseInt(savedSize));
  document.documentElement.style.setProperty('--btn-opacity', (parseInt(savedOpacity) / 100).toString());
  
  const sizeSlider = document.getElementById('size-slider');
  const opacitySlider = document.getElementById('opacity-slider');
  const sizeVal = document.getElementById('size-val');
  const opacityVal = document.getElementById('opacity-val');
  
  if(sizeSlider) { sizeSlider.value = savedSize; sizeVal.innerText = savedSize + '%'; }
  if(opacitySlider) { opacitySlider.value = savedOpacity; opacityVal.innerText = savedOpacity + '%'; }

  // 🎯 Initial Position
  function getBtnPx() { return 20 + (parseInt(localStorage.getItem('btn_size') || '50') / 100) * 60; }
  const savedPos = localStorage.getItem('btn_pos');
  if (savedPos) {
    const { x, y } = JSON.parse(savedPos);
    if (x >= 0 && x <= wrapper.clientWidth - getBtnPx() && y >= 0 && y <= wrapper.clientHeight - getBtnPx()) {
      floatBtn.style.left = x + 'px';
      floatBtn.style.top = y + 'px';
    } else { setDefaultPosition(); }
  } else { setDefaultPosition(); }

  function setDefaultPosition() {
    floatBtn.style.left = (wrapper.clientWidth - getBtnPx() - 15) + 'px';
    floatBtn.style.top = (wrapper.clientHeight - getBtnPx() - 15) + 'px';
  }

  // 🎯 Menu Logic
  function toggleMenu() {
    if (menu.classList.contains('open')) { closeMenu(); } 
    else {
      menu.classList.add('open');
      floatBtn.style.opacity = '0';
      switchMenuView('server');
    }
  }

  function closeMenu() {
    menu.classList.remove('open');
    floatBtn.style.opacity = 'var(--btn-opacity)';
  }

  function switchMenuView(view) {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.menu-view').forEach(v => v.classList.remove('active'));
    
    if (view === 'server') {
      document.querySelector('.nav-btn[data-view="server"]').classList.add('active');
      document.getElementById('view-server').classList.add('active');
    } else {
      document.querySelector('.nav-btn[data-view="settings"]').classList.add('active');
      document.getElementById('view-settings').classList.add('active');
    }
  }

  function switchServerTab(tabId, btn) {
    const parent = btn.closest('.tabs-container');
    parent.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    
    const menuView = document.getElementById('view-server');
    menuView.querySelectorAll('.server-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-' + tabId).classList.add('active');
  }

  function switchServer(url, btn, serverName) {
    document.querySelectorAll('.srv-btn').forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    spinner.style.display = 'block';
    iframe.src = url;
    closeMenu();

    setTimeout(() => { spinner.style.display = 'none'; }, 2000);

    toast.innerText = 'Switched to ' + serverName;
    toast.classList.add('show');
    setTimeout(() => { toast.classList.remove('show'); }, 3000);
  }

  // 🎯 Sliders
  function updateSize(val) {
    applySize(parseInt(val));
    localStorage.setItem('btn_size', val);
    
    // Fix boundaries if resized
    const px = 20 + (parseInt(val) / 100) * 60;
    if (floatBtn.offsetLeft > wrapper.clientWidth - px) floatBtn.style.left = (wrapper.clientWidth - px) + 'px';
    if (floatBtn.offsetTop > wrapper.clientHeight - px) floatBtn.style.top = (wrapper.clientHeight - px) + 'px';
  }

  function updateOpacity(val) {
    document.documentElement.style.setProperty('--btn-opacity', (parseInt(val) / 100).toString());
    localStorage.setItem('btn_opacity', val);
  }

  // 🎯 Ripple Effect
  document.addEventListener('click', function(e) {
    const target = e.target.closest('.has-ripple');
    if (!target) return;
    
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    ripple.style.width = ripple.style.height = Math.max(rect.width, rect.height) + 'px';
    ripple.style.transformOrigin = 'center';
    ripple.style.left = (x - Math.max(rect.width, rect.height) / 2) + 'px';
    ripple.style.top = (y - Math.max(rect.width, rect.height) / 2) + 'px';

    target.appendChild(ripple);
    setTimeout(() => { ripple.remove(); }, 600);
  });

  // 🎯 Drag Logic (0.5s Hold + Text Select Fix)
  let pressTimer;
  let isDragging = false;
  let startX, startY, initialX, initialY;

  floatBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault(); // Prevents text selection & scroll
    
    startX = e.clientX;
    startY = e.clientY;
    initialX = floatBtn.offsetLeft;
    initialY = floatBtn.offsetTop;
    
    pressTimer = setTimeout(() => {
      isDragging = true;
      floatBtn.style.opacity = '1';
      if (navigator.vibrate) navigator.vibrate(40); 
    }, 500);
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

    const currentPx = getBtnPx();
    if (newX < 0) newX = 0;
    if (newY < 0) newY = 0;
    if (newX > wrapper.clientWidth - currentPx) newX = wrapper.clientWidth - currentPx;
    if (newY > wrapper.clientHeight - currentPx) newY = wrapper.clientHeight - currentPx;

    floatBtn.style.left = newX + 'px';
    floatBtn.style.top = newY + 'px';
  });

  window.addEventListener('pointerup', (e) => {
    clearTimeout(pressTimer);
    
    if (isDragging) {
      isDragging = false;
      floatBtn.style.opacity = 'var(--btn-opacity)';
      localStorage.setItem('btn_pos', JSON.stringify({ x: floatBtn.offsetLeft, y: floatBtn.offsetTop }));
    } else {
      if (Math.abs(e.clientX - startX) < 10 && Math.abs(e.clientY - startY) < 10) {
        toggleMenu();
      }
    }
  });
`;
