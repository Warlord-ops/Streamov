export const getPlayerScripts = () => `
  const floatBtn = document.getElementById('float-btn');
  const wrapper = document.getElementById('player-wrapper');
  const menu = document.getElementById('server-menu');
  const iframe = document.getElementById('video-frame');
  const spinner = document.getElementById('glass-spinner');
  const toast = document.getElementById('toast-notification');

  // 🎯 Load Settings (Opacity & Size)
  const savedSize = localStorage.getItem('btn_size') || '40';
  const savedOpacity = localStorage.getItem('btn_opacity') || '60';
  
  document.documentElement.style.setProperty('--btn-size', savedSize + 'px');
  document.documentElement.style.setProperty('--btn-opacity', (parseInt(savedOpacity) / 100).toString());
  
  const sizeSlider = document.getElementById('size-slider');
  const opacitySlider = document.getElementById('opacity-slider');
  if(sizeSlider) sizeSlider.value = savedSize;
  if(opacitySlider) opacitySlider.value = savedOpacity;

  // 🎯 Initial Button Position
  const btnSizeNum = parseInt(savedSize);
  const savedPos = localStorage.getItem('btn_pos');
  if (savedPos) {
    const { x, y } = JSON.parse(savedPos);
    if (x >= 0 && x <= wrapper.clientWidth - btnSizeNum && y >= 0 && y <= wrapper.clientHeight - btnSizeNum) {
      floatBtn.style.left = x + 'px';
      floatBtn.style.top = y + 'px';
    } else {
      setDefaultPosition();
    }
  } else {
    setDefaultPosition();
  }

  function setDefaultPosition() {
    floatBtn.style.left = (wrapper.clientWidth - btnSizeNum - 15) + 'px';
    floatBtn.style.top = (wrapper.clientHeight - btnSizeNum - 15) + 'px';
  }

  // 🎯 Menu Logic
  function toggleMenu() {
    if (menu.classList.contains('open')) {
      closeMenu();
    } else {
      menu.classList.add('open');
      floatBtn.style.opacity = '0'; // Hide button when menu is open
      switchMenuView('server'); // Reset to server view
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
    
    // Hide all contents, show target
    const menuView = document.getElementById('view-server');
    menuView.querySelectorAll('.server-content').forEach(c => c.classList.remove('active'));
    document.getElementById('tab-' + tabId).classList.add('active');
  }

  // 🎯 Server Switch Logic + Toast + Spinner
  function switchServer(url, btn, serverName) {
    // UI Active states
    const allBtns = document.querySelectorAll('.srv-btn');
    allBtns.forEach(b => b.classList.remove('active'));
    if (btn) btn.classList.add('active');

    // Show Spinner
    spinner.style.display = 'block';
    
    // Change Iframe src
    iframe.src = url;
    closeMenu();

    // Hide Spinner after load (fallback 2s)
    setTimeout(() => { spinner.style.display = 'none'; }, 2000);

    // Show Toast
    toast.innerText = 'Switched to ' + serverName;
    toast.classList.add('show');
    setTimeout(() => { toast.classList.remove('show'); }, 3000);
  }

  // 🎯 Settings Sliders
  function updateSize(val) {
    document.documentElement.style.setProperty('--btn-size', val + 'px');
    localStorage.setItem('btn_size', val);
    // Keep inside boundary if resized
    const currentX = floatBtn.offsetLeft;
    const currentY = floatBtn.offsetTop;
    if (currentX > wrapper.clientWidth - val) floatBtn.style.left = (wrapper.clientWidth - val) + 'px';
    if (currentY > wrapper.clientHeight - val) floatBtn.style.top = (wrapper.clientHeight - val) + 'px';
  }

  function updateOpacity(val) {
    document.documentElement.style.setProperty('--btn-opacity', (parseInt(val) / 100).toString());
    localStorage.setItem('btn_opacity', val);
  }

  // 🎯 Tap & Drag Logic (0.5s Hold)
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
    
    // 0.5 Seconds Hold for Drag
    pressTimer = setTimeout(() => {
      isDragging = true;
      floatBtn.style.opacity = '1';
      floatBtn.style.transform = 'scale(1.1)';
      if (navigator.vibrate) navigator.vibrate(50); 
    }, 500);
  });

  window.addEventListener('pointermove', (e) => {
    if (!isDragging) {
      if (Math.abs(e.clientX - startX) > 10 || Math.abs(e.clientY - startY) > 10) {
        clearTimeout(pressTimer); // Cancel hold if moved too much before 0.5s
      }
      return;
    }

    // Dragging Mode
    let newX = initialX + (e.clientX - startX);
    let newY = initialY + (e.clientY - startY);

    // Boundary calculation
    const currentSize = parseInt(localStorage.getItem('btn_size') || '40');
    if (newX < 0) newX = 0;
    if (newY < 0) newY = 0;
    if (newX > wrapper.clientWidth - currentSize) newX = wrapper.clientWidth - currentSize;
    if (newY > wrapper.clientHeight - currentSize) newY = wrapper.clientHeight - currentSize;

    floatBtn.style.left = newX + 'px';
    floatBtn.style.top = newY + 'px';
  });

  window.addEventListener('pointerup', (e) => {
    clearTimeout(pressTimer);
    
    if (isDragging) {
      isDragging = false;
      floatBtn.style.opacity = 'var(--btn-opacity)';
      floatBtn.style.transform = 'scale(1)';
      localStorage.setItem('btn_pos', JSON.stringify({ x: floatBtn.offsetLeft, y: floatBtn.offsetTop }));
    } else {
      // It's a tap (if user didn't move > 10px)
      if (Math.abs(e.clientX - startX) < 10 && Math.abs(e.clientY - startY) < 10) {
        toggleMenu();
      }
    }
  });
`;
