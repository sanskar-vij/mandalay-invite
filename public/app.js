(() => {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ==================== CEREMONIAL WEDDING SOUND ENGINE ====================
  let audioCtx = null;
  let masterBus = null;
  let noiseBuffer = null;

  function ensureAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AC();
        const comp = audioCtx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, audioCtx.currentTime);
        comp.knee.setValueAtTime(12, audioCtx.currentTime);
        comp.ratio.setValueAtTime(4, audioCtx.currentTime);
        comp.attack.setValueAtTime(0.004, audioCtx.currentTime);
        comp.release.setValueAtTime(0.18, audioCtx.currentTime);

        const outGain = audioCtx.createGain();
        outGain.gain.setValueAtTime(0.88, audioCtx.currentTime);
        comp.connect(outGain);
        outGain.connect(audioCtx.destination);
        masterBus = comp;

        // Precompute clean white-noise buffer for mizrab pick attack & tabla skin slap transients
        const len = Math.floor(audioCtx.sampleRate * 0.15);
        noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch {
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => { });
    }
    return audioCtx;
  }

  function makeJawariCurve(amount = 3.2) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * amount + 0.18 * x * x);
    }
    return curve;
  }
  const SITAR_JAWARI_CURVE = makeJawariCurve(2.6);

  function playChimeNote(freq, { delay = 0, duration = 0.9, gain = 0.12, type = 'triangle' } = {}) {
    const ctx = ensureAudioCtx();
    if (!ctx || !masterBus) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    harm.type = 'sine';
    harm.frequency.setValueAtTime(freq * 2, t0);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, t0);
    filter.frequency.exponentialRampToValueAtTime(950, t0 + duration);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.3, t0);

    osc.connect(filter);
    harm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(amp);
    amp.connect(masterBus);

    osc.start(t0);
    harm.start(t0);
    osc.stop(t0 + duration + 0.04);
    harm.stop(t0 + duration + 0.04);
  }

  function playLogoChime() {
    [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((freq, i) => {
      playChimeNote(freq, { delay: i * 0.065, duration: 1.05, gain: 0.11 });
    });
  }

  // Raag Yaman classical Sitar phrase notes
  const SITAR_NOTES = [261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 523.25];
  let sitarStep = 0;

  function playSitarPluck() {
    const ctx = ensureAudioCtx();
    if (!ctx || !masterBus) return;
    const freq = SITAR_NOTES[sitarStep % SITAR_NOTES.length];
    const hasMeend = sitarStep % 2 === 1;
    sitarStep += 1;
    const t0 = ctx.currentTime;

    // 1. Wire plectrum (mizrab) sharp pluck click
    if (noiseBuffer) {
      const click = ctx.createBufferSource();
      click.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3600, t0);
      bp.Q.setValueAtTime(2.4, t0);
      const cAmp = ctx.createGain();
      cAmp.gain.setValueAtTime(0.14, t0);
      cAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);
      click.connect(bp);
      bp.connect(cAmp);
      cAmp.connect(masterBus);
      click.start(t0);
      click.stop(t0 + 0.026);
    }

    // 2. Main steel string + detuned Chikari string + Jawari bridge waveshaper
    const strMain = ctx.createOscillator();
    const strTwin = ctx.createOscillator();
    const strSymp = ctx.createOscillator();
    strMain.type = 'sawtooth';
    strTwin.type = 'sawtooth';
    strSymp.type = 'triangle';

    if (hasMeend) {
      strMain.frequency.setValueAtTime(freq * 0.915, t0);
      strMain.frequency.exponentialRampToValueAtTime(freq, t0 + 0.09);
      strTwin.frequency.setValueAtTime(freq * 0.918, t0);
      strTwin.frequency.exponentialRampToValueAtTime(freq * 1.003, t0 + 0.09);
    } else {
      strMain.frequency.setValueAtTime(freq, t0);
      strTwin.frequency.setValueAtTime(freq * 1.0035, t0);
    }
    // Sympathetic Taraf ring one octave above
    strSymp.frequency.setValueAtTime(freq * 2, t0);

    const twinGain = ctx.createGain();
    twinGain.gain.setValueAtTime(0.45, t0);
    const sympGain = ctx.createGain();
    sympGain.gain.setValueAtTime(0.32, t0);

    const bridge = ctx.createWaveShaper();
    bridge.curve = SITAR_JAWARI_CURVE;

    // Resonant sweeping Jawari formant filter + warm tumbi pumpkin body boost (~260Hz)
    const jawari = ctx.createBiquadFilter();
    jawari.type = 'bandpass';
    jawari.Q.setValueAtTime(2.8, t0);
    jawari.frequency.setValueAtTime(3400, t0);
    jawari.frequency.exponentialRampToValueAtTime(880, t0 + 1.35);

    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(3600, t0);
    bodyLp.frequency.exponentialRampToValueAtTime(720, t0 + 1.5);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(0.36, t0 + 0.007);
    amp.gain.exponentialRampToValueAtTime(0.09, t0 + 0.28);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.55);

    const sympAmp = ctx.createGain();
    sympAmp.gain.setValueAtTime(0.0001, t0 + 0.02);
    sympAmp.gain.linearRampToValueAtTime(0.095, t0 + 0.08);
    sympAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.75);

    strMain.connect(bridge);
    strTwin.connect(twinGain);
    twinGain.connect(bridge);
    bridge.connect(jawari);
    bridge.connect(bodyLp);
    jawari.connect(amp);
    bodyLp.connect(amp);
    amp.connect(masterBus);

    strSymp.connect(sympGain);
    sympGain.connect(sympAmp);
    sympAmp.connect(masterBus);

    strMain.start(t0);
    strTwin.start(t0);
    strSymp.start(t0 + 0.01);
    strMain.stop(t0 + 1.6);
    strTwin.stop(t0 + 1.6);
    strSymp.stop(t0 + 1.8);
  }

  let tablaStep = 0;

  function playTablaHit() {
    const ctx = ensureAudioCtx();
    if (!ctx || !masterBus) return;
    const t0 = ctx.currentTime;
    // Realistic 4-stroke classical Tabla sequence: Dha (Na+Ghe), Tin, Na, Ghe
    const bol = ['Dha', 'Tin', 'Na', 'Ghe'][tablaStep % 4];
    tablaStep += 1;

    // Sharp finger/goat-skin transient click on Dayan edge strokes
    if (noiseBuffer && (bol === 'Dha' || bol === 'Na' || bol === 'Tin')) {
      const slap = ctx.createBufferSource();
      slap.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(bol === 'Tin' ? 1900 : 2650, t0);
      bp.Q.setValueAtTime(3.2, t0);
      const sAmp = ctx.createGain();
      sAmp.gain.setValueAtTime(bol === 'Na' ? 0.34 : 0.24, t0);
      sAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);
      slap.connect(bp);
      bp.connect(sAmp);
      sAmp.connect(masterBus);
      slap.start(t0);
      slap.stop(t0 + 0.026);
    }

    // Tuned wooden Dayan (treble) with circular syahi membrane partials (1.0x, 1.58x, 2.02x)
    if (bol === 'Dha' || bol === 'Tin' || bol === 'Na') {
      const f0 = bol === 'Na' ? 328 : bol === 'Tin' ? 314 : 322;
      const modes = [
        { mul: 1.0, peak: 0.38, dur: bol === 'Tin' ? 0.44 : 0.32 },
        { mul: 1.58, peak: bol === 'Na' ? 0.22 : 0.14, dur: 0.22 },
        { mul: 2.02, peak: 0.14, dur: 0.26 }
      ];
      modes.forEach((m) => {
        const osc = ctx.createOscillator();
        const oAmp = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0 * m.mul * 1.03, t0);
        osc.frequency.exponentialRampToValueAtTime(f0 * m.mul, t0 + 0.035);
        oAmp.gain.setValueAtTime(0.0001, t0);
        oAmp.gain.linearRampToValueAtTime(m.peak, t0 + 0.004);
        oAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + m.dur);
        osc.connect(oAmp);
        oAmp.connect(masterBus);
        osc.start(t0);
        osc.stop(t0 + m.dur + 0.02);
      });
    }

    // Deep resonant brass kettle Bayan (Ghe bass pitch sweep + chesty thump)
    if (bol === 'Dha' || bol === 'Ghe') {
      const baya = ctx.createOscillator();
      const bHarm = ctx.createOscillator();
      const bAmp = ctx.createGain();
      const bLp = ctx.createBiquadFilter();

      baya.type = 'sine';
      bHarm.type = 'triangle';
      const startF = bol === 'Ghe' ? 215 : 185;
      const settleF = bol === 'Ghe' ? 76 : 68;
      baya.frequency.setValueAtTime(startF, t0);
      baya.frequency.exponentialRampToValueAtTime(settleF, t0 + 0.13);
      bHarm.frequency.setValueAtTime(startF * 1.5, t0);
      bHarm.frequency.exponentialRampToValueAtTime(settleF * 1.5, t0 + 0.11);

      const hGain = ctx.createGain();
      hGain.gain.setValueAtTime(0.22, t0);

      bLp.type = 'lowpass';
      bLp.frequency.setValueAtTime(520, t0);

      bAmp.gain.setValueAtTime(0.0001, t0);
      bAmp.gain.linearRampToValueAtTime(0.46, t0 + 0.008);
      bAmp.gain.exponentialRampToValueAtTime(0.14, t0 + 0.16);
      bAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);

      baya.connect(bLp);
      bHarm.connect(hGain);
      hGain.connect(bLp);
      bLp.connect(bAmp);
      bAmp.connect(masterBus);

      baya.start(t0);
      bHarm.start(t0);
      baya.stop(t0 + 0.45);
      bHarm.stop(t0 + 0.45);
    }
  }

  // Unlock audio cleanly on initial pointer/key interaction
  const unlockOnce = () => {
    ensureAudioCtx();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  // ==================== MODAL HELPERS ====================
  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.hidden = true;
    const anyOpen = [...document.querySelectorAll('.modal-backdrop')].some((m) => !m.hidden);
    if (!anyOpen) document.body.style.overflow = '';
  }

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.getAttribute('data-close-modal')));
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop.id);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((m) => {
        if (!m.hidden) closeModal(m.id);
      });
      return;
    }
    const lb = document.getElementById('lightbox-modal');
    if (lb && !lb.hidden) {
      if (e.key === 'ArrowLeft') document.getElementById('lightbox-prev').click();
      else if (e.key === 'ArrowRight') document.getElementById('lightbox-next').click();
    }
  });

  // ==================== PHOTO GALLERY (PANEL 6) ====================
  const PHOTOS = [
    {
      src: './assets_clean/photo-1.webp',
      title: 'Golden Hour Portrait',
      category: 'pre-wedding',
      categoryLabel: 'Pre-Wedding'
    },
    {
      src: './assets_clean/photo-2.webp',
      title: 'Mandalay Golden Pagoda',
      category: 'events',
      categoryLabel: 'Events'
    },
    {
      src: './assets_clean/photo-3.webp',
      title: 'Sangeet Twilight Dance',
      category: 'events',
      categoryLabel: 'Events'
    },
    {
      src: './assets_clean/photo-4.webp',
      title: 'Hand in Hand Forever',
      category: 'pre-wedding',
      categoryLabel: 'Pre-Wedding'
    },
    {
      src: './assets_clean/photo-5.webp',
      title: 'Garden Promises',
      category: 'family',
      categoryLabel: 'Family & Friends'
    },
    {
      src: './assets_clean/photo-6.webp',
      title: 'Sacred Lotus Lake',
      category: 'pre-wedding',
      categoryLabel: 'Pre-Wedding'
    },
    {
      src: './assets_clean/photo-7.webp',
      title: 'Lanterns Beneath the Blossoms',
      category: 'events',
      categoryLabel: 'Events'
    },
    {
      src: './assets_clean/photo-8.webp',
      title: 'The Floral Mandap',
      category: 'events',
      categoryLabel: 'Events'
    },
    {
      src: './assets_clean/photo-9.webp',
      title: 'Looking Toward Mandalay Hill',
      category: 'family',
      categoryLabel: 'Family & Friends'
    }
  ];

  const galleryGrid = document.getElementById('gallery-grid');
  let lightboxIndex = 0;

  function openLightbox(index) {
    lightboxIndex = index;
    updateLightbox();
    openModal('lightbox-modal');
  }

  function updateLightbox() {
    const item = PHOTOS[lightboxIndex];
    if (!item) return;
    const img = document.getElementById('lightbox-img');
    img.src = item.src;
    img.alt = item.title;
    document.getElementById('lightbox-caption').textContent = item.title;
    document.getElementById('lightbox-category').textContent = item.categoryLabel;
  }

  function renderGallery() {
    if (!galleryGrid) return;
    galleryGrid.innerHTML = '';
    PHOTOS.forEach((photo, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-item';
      btn.setAttribute('aria-label', `View ${photo.title}`);

      const inner = document.createElement('div');
      inner.className = 'gallery-photo-inner';

      const img = document.createElement('img');
      img.className = 'gallery-photo-img';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.src = photo.src;
      img.alt = photo.title;

      const frame = document.createElement('img');
      frame.className = 'gallery-gold-frame';
      frame.loading = 'lazy';
      frame.decoding = 'async';
      frame.src = './assets_clean/gold-frame.webp';
      frame.alt = '';

      inner.appendChild(img);
      btn.appendChild(inner);
      btn.appendChild(frame);
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      btn.style.transitionDelay = `${110 + (row + col) * 55}ms`;
      btn.addEventListener('click', () => openLightbox(idx));
      galleryGrid.appendChild(btn);
    });
  }

  document.getElementById('lightbox-prev').addEventListener('click', () => {
    lightboxIndex = (lightboxIndex - 1 + PHOTOS.length) % PHOTOS.length;
    updateLightbox();
  });

  document.getElementById('lightbox-next').addEventListener('click', () => {
    lightboxIndex = (lightboxIndex + 1) % PHOTOS.length;
    updateLightbox();
  });

  renderGallery();

  // ==================== GAME 1: MANDALAY 3x3 TILE PUZZLE ====================
  const puzzleBoard = document.getElementById('puzzle-board');
  const puzzleMovesEl = document.getElementById('puzzle-moves');
  const puzzleMsgEl = document.getElementById('puzzle-msg');
  let puzzleTiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  let selectedTilePos = null;
  let puzzleMoves = 0;
  let previewingSolve = false;

  function shufflePuzzle() {
    previewingSolve = false;
    document.getElementById('puzzle-solve-btn').textContent = 'Preview Scene';
    puzzleTiles = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = puzzleTiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [puzzleTiles[i], puzzleTiles[j]] = [puzzleTiles[j], puzzleTiles[i]];
    }
    if (puzzleTiles.every((val, idx) => val === idx)) {
      [puzzleTiles[0], puzzleTiles[4]] = [puzzleTiles[4], puzzleTiles[0]];
    }
    selectedTilePos = null;
    puzzleMoves = 0;
    puzzleMovesEl.textContent = '0';
    puzzleMsgEl.textContent = 'Tap two tiles to swap';
    renderPuzzle();
  }

  function renderPuzzle() {
    const activeOrder = previewingSolve ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : puzzleTiles;
    puzzleBoard.innerHTML = '';
    activeOrder.forEach((tileIdx, pos) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'puzzle-tile';
      if (!previewingSolve && tileIdx === pos) btn.classList.add('is-correct');
      if (selectedTilePos === pos) btn.classList.add('is-selected');
      const col = tileIdx % 3;
      const row = Math.floor(tileIdx / 3);
      btn.style.backgroundPosition = `${col * 50}% ${row * 50}%`;
      btn.setAttribute('aria-label', `Puzzle piece ${pos + 1}`);
      btn.addEventListener('click', () => handleTileClick(pos));
      puzzleBoard.appendChild(btn);
    });
  }

  function handleTileClick(pos) {
    if (previewingSolve) return;
    if (puzzleTiles.every((val, idx) => val === idx)) return;
    if (selectedTilePos === null) {
      selectedTilePos = pos;
      puzzleMsgEl.textContent = 'Now select another tile';
      renderPuzzle();
      return;
    }
    if (selectedTilePos === pos) {
      selectedTilePos = null;
      puzzleMsgEl.textContent = 'Tap two tiles to swap';
      renderPuzzle();
      return;
    }
    [puzzleTiles[selectedTilePos], puzzleTiles[pos]] = [puzzleTiles[pos], puzzleTiles[selectedTilePos]];
    selectedTilePos = null;
    puzzleMoves += 1;
    puzzleMovesEl.textContent = String(puzzleMoves);
    if (puzzleTiles.every((val, idx) => val === idx)) {
      puzzleMsgEl.textContent = 'Solved! A memory restored.';
    } else {
      puzzleMsgEl.textContent = 'Keep piecing Mandalay together';
    }
    renderPuzzle();
  }

  // ==================== PANEL 5: SWIPEABLE GAMES CAROUSEL ====================
  const gamesViewport = document.getElementById('games-carousel');
  const gamesTrack = document.getElementById('games-track');
  const gamesPrevBtn = document.getElementById('games-prev');
  const gamesNextBtn = document.getElementById('games-next');
  const gameDots = [...document.querySelectorAll('#games-dots [data-game-index]')];

  if (gamesViewport && gamesTrack) {
    const GAME_COUNT = 2;
    let activeGame = 0;
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let dragDx = 0;
    let dragging = false;
    let suppressClickUntil = 0;
    let wheelCooldown = 0;

    function syncGamesCarousel(animate = true) {
      gamesTrack.style.transition = animate ? '' : 'none';
      gamesTrack.style.transform = `translateX(${-activeGame * 50}%)`;
      gameDots.forEach((dot, idx) => dot.classList.toggle('is-active', idx === activeGame));
      if (gamesPrevBtn) gamesPrevBtn.disabled = activeGame === 0;
      if (gamesNextBtn) gamesNextBtn.disabled = activeGame === GAME_COUNT - 1;
    }

    function setActiveGame(idx) {
      activeGame = Math.max(0, Math.min(GAME_COUNT - 1, idx));
      syncGamesCarousel(true);
    }

    if (gamesPrevBtn) {
      gamesPrevBtn.addEventListener('click', () => setActiveGame(activeGame - 1));
    }
    if (gamesNextBtn) {
      gamesNextBtn.addEventListener('click', () => setActiveGame(activeGame + 1));
    }
    gameDots.forEach((dot) => {
      dot.addEventListener('click', () => setActiveGame(Number(dot.dataset.gameIndex)));
    });

    gamesViewport.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setActiveGame(activeGame + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setActiveGame(activeGame - 1);
      }
    });

    gamesViewport.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 18) return;
      e.preventDefault();
      const now = Date.now();
      if (now < wheelCooldown) return;
      wheelCooldown = now + 380;
      setActiveGame(e.deltaX > 0 ? activeGame + 1 : activeGame - 1);
    }, { passive: false });

    gamesViewport.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      dragDx = 0;
      dragging = false;
    });

    gamesViewport.addEventListener('pointermove', (e) => {
      if (pointerId !== e.pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (Math.abs(dx) < 8) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.1) {
          pointerId = null;
          return;
        }
        dragging = true;
        gamesViewport.classList.add('is-dragging');
        if (gamesViewport.setPointerCapture) {
          try { gamesViewport.setPointerCapture(e.pointerId); } catch { }
        }
      }
      dragDx = dx;
      const vw = Math.max(1, gamesViewport.clientWidth);
      const basePx = -activeGame * vw;
      const clampedPx = Math.max(-vw * 1.12, Math.min(vw * 0.12, basePx + dragDx));
      gamesTrack.style.transition = 'none';
      gamesTrack.style.transform = `translateX(${clampedPx}px)`;
    });

    function finishDrag(e) {
      if (pointerId !== e.pointerId) return;
      pointerId = null;
      if (!dragging) return;
      dragging = false;
      gamesViewport.classList.remove('is-dragging');
      suppressClickUntil = Date.now() + 180;
      const threshold = Math.max(36, gamesViewport.clientWidth * 0.16);
      if (dragDx < -threshold && activeGame < GAME_COUNT - 1) {
        setActiveGame(activeGame + 1);
      } else if (dragDx > threshold && activeGame > 0) {
        setActiveGame(activeGame - 1);
      } else {
        syncGamesCarousel(true);
      }
    }

    gamesViewport.addEventListener('pointerup', finishDrag);
    gamesViewport.addEventListener('pointercancel', finishDrag);

    gamesViewport.addEventListener('click', (e) => {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    syncGamesCarousel(false);
  }

  document.getElementById('open-puzzle-btn').addEventListener('click', () => {
    shufflePuzzle();
    openModal('puzzle-modal');
  });

  document.getElementById('puzzle-shuffle-btn').addEventListener('click', shufflePuzzle);

  document.getElementById('puzzle-solve-btn').addEventListener('click', (e) => {
    previewingSolve = !previewingSolve;
    e.currentTarget.textContent = previewingSolve ? 'Back to Puzzle' : 'Preview Scene';
    renderPuzzle();
  });

  // ==================== GAME 2: WEDDING TIC TAC TOE ====================
  const tttBoardEl = document.getElementById('ttt-board');
  const tttStatusEl = document.getElementById('ttt-status');
  const tttScoreEl = document.getElementById('ttt-score');
  const tttBlessingEl = document.getElementById('ttt-blessing');
  const tttModeBtns = [...document.querySelectorAll('[data-ttt-mode]')];

  const WIN_LINES = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];
  const BLESSINGS = [
    'May your life together shine like Mandalay lanterns!',
    'Two hearts, one auspicious match!',
    'Double joy for Yash & Sneha!'
  ];

  let tttMode = 'ai';
  let tttCells = Array(9).fill('');
  let tttTurn = 'X';
  let tttOver = false;
  let tttWinLine = [];
  let tttScores = { X: 0, O: 0 };

  function checkWinner(board) {
    for (const line of WIN_LINES) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line };
      }
    }
    if (board.every((cell) => cell !== '')) return { winner: 'draw', line: [] };
    return null;
  }

  function pickBotMove() {
    for (let i = 0; i < 9; i++) {
      if (!tttCells[i]) {
        tttCells[i] = 'O';
        if (checkWinner(tttCells)?.winner === 'O') { tttCells[i] = ''; return i; }
        tttCells[i] = '';
      }
    }
    for (let i = 0; i < 9; i++) {
      if (!tttCells[i]) {
        tttCells[i] = 'X';
        if (checkWinner(tttCells)?.winner === 'X') { tttCells[i] = ''; return i; }
        tttCells[i] = '';
      }
    }
    if (!tttCells[4]) return 4;
    const avail = tttCells.map((v, i) => (v === '' ? i : -1)).filter((i) => i >= 0);
    return avail[Math.floor(Math.random() * avail.length)];
  }

  function createTttInitialSvg(player, idx) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('class', `ttt-mark ${player === 'X' ? 'ttt-mark-y' : 'ttt-mark-s'}`);
    svg.setAttribute('aria-hidden', 'true');

    const isY = player === 'X';
    const gid = `${isY ? 'tttY' : 'tttS'}_${idx}`;
    const rid = `${isY ? 'tttRimY' : 'tttRimS'}_${idx}`;

    svg.innerHTML = isY
      ? `<defs>
          <linearGradient id="${gid}" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stop-color="#7c933b" />
            <stop offset="52%" stop-color="#5d7227" />
            <stop offset="100%" stop-color="#47581b" />
          </linearGradient>
          <linearGradient id="${rid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#e3c067" />
            <stop offset="50%" stop-color="#b88e37" />
            <stop offset="100%" stop-color="#e0ba60" />
          </linearGradient>
        </defs>
        <path d="M 17 28 C 11 26, 9 16, 15 11 C 21 6, 36 8, 43 10 L 43 13.5 C 38 13.5, 36 16, 38 22 L 51 47 L 64 21 C 66 16, 63 13.5, 57 13.5 L 57 10 L 85 10 L 85 13.5 C 79 14, 75 17, 71 24 L 54 56 L 42 79 C 38 86, 33 90, 22 90 C 14 90, 10 85, 13 80 C 16 76, 22 77, 24 81 C 25 84, 29 83, 33 77 L 43 56 L 25 22 C 21 15, 16 14, 15 18 C 14 21, 17 23, 20 22 C 22 25, 20 29, 17 28 Z"
          fill="url(#${gid})" stroke="url(#${rid})" stroke-width="2.4" stroke-linejoin="round" />
        <path d="M 48 53 L 40 70 M 44 61 L 40 57 M 44 61 L 48 59 M 41.5 66 L 38 63 M 41.5 66 L 45 64.5"
          fill="none" stroke="#e3c067" stroke-width="1.4" stroke-linecap="round" opacity="0.88" />`
      : `<defs>
          <linearGradient id="${gid}" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stop-color="#c43e4c" />
            <stop offset="50%" stop-color="#96212e" />
            <stop offset="100%" stop-color="#6c131d" />
          </linearGradient>
          <linearGradient id="${rid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#e3c067" />
            <stop offset="50%" stop-color="#b88e37" />
            <stop offset="100%" stop-color="#e0ba60" />
          </linearGradient>
        </defs>
        <path d="M 18 19 L 82 19 C 87 19, 91 16, 94 12 C 93 20, 88 26, 78 26 L 76 26 L 76 74 C 76 80, 79 84, 85 83 C 89 82, 91 78, 89 74 C 93 76, 94 82, 90 87 C 84 92, 71 91, 67 80 L 67 54 L 45 54 C 42 58, 40 60, 38 62 L 58 84 C 61 87, 57 90, 52 87 L 20 55 C 16 51, 17 44, 23 44 C 26 44, 29 47, 32 47 C 37 47, 40 43, 40 37 C 40 31, 36 27, 31 26 L 14 26 C 13 22, 15 19, 18 19 Z M 46 26 C 49 31, 50 39, 47 46 L 67 46 L 67 26 Z"
          fill="url(#${gid})" fill-rule="evenodd" stroke="url(#${rid})" stroke-width="2.3" stroke-linejoin="round" />`;
    return svg;
  }

  function resetTtt() {
    tttCells = Array(9).fill('');
    tttTurn = 'X';
    tttOver = false;
    tttWinLine = [];
    tttBlessingEl.textContent = '';
    tttStatusEl.textContent = tttMode === 'ai' ? 'Your turn (Yash \u00B7 Y)' : 'Yash\u2019s turn (Y)';
    renderTtt();
  }

  function finishTtt(result) {
    tttOver = true;
    tttWinLine = result.line;
    if (result.winner === 'draw') {
      tttStatusEl.textContent = 'A harmonious draw!';
      tttBlessingEl.textContent = 'Equally matched in love and play.';
    } else {
      tttScores[result.winner] += 1;
      const who = result.winner === 'X' ? 'Yash (Y)' : (tttMode === 'ai' ? 'Sneha Bot (\u0938)' : 'Sneha (\u0938)');
      tttStatusEl.textContent = `${who} wins!`;
      tttBlessingEl.textContent = BLESSINGS[Math.floor(Math.random() * BLESSINGS.length)];
    }
    tttScoreEl.textContent = `Y: ${tttScores.X} \u2022 \u0938: ${tttScores.O}`;
  }

  function handleTttMove(idx) {
    if (tttOver || tttCells[idx]) return;
    tttCells[idx] = tttTurn;
    const res = checkWinner(tttCells);
    if (res) {
      finishTtt(res);
      renderTtt();
      return;
    }
    tttTurn = tttTurn === 'X' ? 'O' : 'X';
    if (tttMode === 'ai' && tttTurn === 'O') {
      tttStatusEl.textContent = 'Sneha Bot (\u0938) is thinking...';
      renderTtt();
      setTimeout(() => {
        if (tttOver) return;
        const move = pickBotMove();
        if (move !== undefined) {
          tttCells[move] = 'O';
          const botRes = checkWinner(tttCells);
          if (botRes) finishTtt(botRes);
          else {
            tttTurn = 'X';
            tttStatusEl.textContent = 'Your turn (Yash \u00B7 Y)';
          }
          renderTtt();
        }
      }, 260);
    } else {
      tttStatusEl.textContent = tttTurn === 'X' ? 'Yash\u2019s turn (Y)' : 'Sneha\u2019s turn (\u0938)';
      renderTtt();
    }
  }

  function renderTtt() {
    tttBoardEl.innerHTML = '';
    tttCells.forEach((val, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ttt-cell';
      if (val === 'X') {
        btn.classList.add('is-x');
        btn.appendChild(createTttInitialSvg('X', idx));
      } else if (val === 'O') {
        btn.classList.add('is-o');
        btn.appendChild(createTttInitialSvg('O', idx));
      }
      if (tttWinLine.includes(idx)) btn.classList.add('is-win');
      btn.disabled = tttOver || val !== '' || (tttMode === 'ai' && tttTurn === 'O');
      const labelSuffix = val === 'X' ? ' (Y)' : val === 'O' ? ' (\u0938)' : '';
      btn.setAttribute('aria-label', `Cell ${idx + 1}${labelSuffix}`);
      btn.addEventListener('click', () => handleTttMove(idx));
      tttBoardEl.appendChild(btn);
    });
  }

  tttModeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tttMode = btn.dataset.tttMode;
      tttModeBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      resetTtt();
    });
  });

  document.getElementById('open-ttt-btn').addEventListener('click', () => {
    resetTtt();
    openModal('ttt-modal');
  });

  document.getElementById('ttt-reset-btn').addEventListener('click', resetTtt);

  // ==================== LIVE COUNTDOWN (PANEL 7) ====================
  const cdDays = document.getElementById('cd-days');
  const cdHours = document.getElementById('cd-hours');
  const cdMinutes = document.getElementById('cd-minutes');
  const cdSeconds = document.getElementById('cd-seconds');
  const cdRow = document.getElementById('countdown-row');

  const INITIAL_SECONDS = (11 * 86400) + (11 * 3600);
  let remainingSeconds = INITIAL_SECONDS;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function setCdDigit(el, text, pulse) {
    if (!el) return;
    if (el.textContent !== text) {
      el.textContent = text;
      if (pulse) {
        el.classList.remove('is-ticking');
        void el.offsetWidth;
        el.classList.add('is-ticking');
      }
    }
  }

  function renderCountdown(sec, pulse = true) {
    if (!cdDays || !cdHours || !cdMinutes || !cdSeconds) return;
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    setCdDigit(cdDays, pad2(d), pulse);
    setCdDigit(cdHours, pad2(h), pulse);
    setCdDigit(cdMinutes, pad2(m), pulse);
    setCdDigit(cdSeconds, pad2(s), pulse);
    if (pulse && typeof window.pulseCountdownSparks === 'function') {
      window.pulseCountdownSparks();
    }
  }

  function startCountdown() {
    renderCountdown(remainingSeconds, false);
    setInterval(() => {
      remainingSeconds = Math.max(0, remainingSeconds - 1);
      renderCountdown(remainingSeconds, true);
    }, 1000);
  }

  startCountdown();

  // ==================== SEAMLESS DUAL-BUFFER VIDEO LOOPING & CHROMA-KEY ====================
  function createDualLoopPair(primary, xfadeSec = 0.85, autoStart = true) {
    primary.removeAttribute('loop');
    primary.loop = false;
    primary.muted = true;
    primary.playsInline = true;

    const clone = primary.cloneNode(false);
    clone.removeAttribute('id');
    clone.removeAttribute('data-chroma-canvas');
    clone.removeAttribute('loop');
    clone.loop = false;
    clone.autoplay = false;
    clone.muted = true;
    clone.playsInline = true;
    clone.preload = autoStart ? 'auto' : 'metadata';
    clone.setAttribute('aria-hidden', 'true');
    primary.parentNode.insertBefore(clone, primary.nextSibling);

    let active = primary;
    let standby = clone;
    let handoffStarted = false;
    let activeAllowed = autoStart;

    const ensureStart = () => {
      if (activeAllowed && active.paused) active.play().catch(() => { });
    };
    active.addEventListener('canplay', ensureStart, { once: true });
    if (autoStart) ensureStart();

    const swapBuffers = () => {
      const prev = active;
      active = standby;
      standby = prev;
      handoffStarted = false;
      standby.pause();
      try { standby.currentTime = 0; } catch { }
    };

    return {
      get active() { return active; },
      get standby() { return standby; },
      ensurePlaying() {
        activeAllowed = true;
        if (clone.preload !== 'auto') clone.preload = 'auto';
        if (primary.preload !== 'auto') primary.preload = 'auto';
        if (active.paused) active.play().catch(() => { });
      },
      pauseOffscreen() {
        activeAllowed = false;
        handoffStarted = false;
        if (!active.paused) active.pause();
        if (!standby.paused) standby.pause();
      },
      step() {
        const dur = active.duration;
        if (!Number.isFinite(dur) || dur <= 0.4) return { active, standby, blend: 0 };
        const fadeEnd = dur - 0.04;
        const win = Math.min(xfadeSec, dur * 0.35);
        const fadeStart = Math.max(0, fadeEnd - win);
        const ct = active.currentTime;

        if (active.ended || ct >= fadeEnd) {
          if (!handoffStarted) {
            handoffStarted = true;
            if (standby.currentTime > 0.02) {
              try { standby.currentTime = 0; } catch { }
            }
            if (activeAllowed) standby.play().catch(() => { });
          }
          if (standby.readyState >= 2) {
            swapBuffers();
            return { active, standby, blend: 0 };
          }
        }

        if (ct >= fadeStart) {
          if (!handoffStarted) {
            handoffStarted = true;
            if (standby.currentTime > 0.02) {
              try { standby.currentTime = 0; } catch { }
            }
            if (activeAllowed) standby.play().catch(() => { });
          }
          if (standby.readyState < 2) return { active, standby, blend: 0 };
          const lin = Math.max(0, Math.min(1, (ct - fadeStart) / Math.max(0.08, fadeEnd - fadeStart)));
          const blend = 0.5 - 0.5 * Math.cos(lin * Math.PI);
          return { active, standby, blend };
        }

        return { active, standby, blend: 0 };
      }
    };
  }

  // page-2-bg.webm has a baked seamless crossfade loop; viewport-gate single video to save CPU/GPU
  function setupSeamlessBackgroundLoop(video, container) {
    if (!video) return null;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;

    const playVideo = () => {
      if (video.preload !== 'auto') video.preload = 'auto';
      if (video.paused) video.play().catch(() => { });
    };

    if ('IntersectionObserver' in window && container) {
      const obs = new IntersectionObserver((entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible) playVideo();
        else if (!video.paused) video.pause();
      }, { rootMargin: '420px 0px' });
      obs.observe(container);
    } else {
      playVideo();
    }

    return {
      get active() { return video; },
      get standby() { return video; },
      ensurePlaying: playVideo
    };
  }

  const p2BgVideo = document.querySelector('.p2-bg-video');
  const p2BgLoop = setupSeamlessBackgroundLoop(p2BgVideo, document.querySelector('.panel-2'));

  const CHROMA_FS_GREEN = `
    precision mediump float;
    uniform sampler2D u_texA;
    uniform sampler2D u_texB;
    uniform float u_blend;
    varying vec2 v_uv;

    vec4 keyGreen(vec4 c, vec2 uv) {
      if (uv.x > 0.88 && uv.y > 0.76) return vec4(0.0);
      float rbMax = max(c.r, c.b);
      float gDiff = c.g - rbMax;
      float greenKey = smoothstep(0.10, 0.23, gDiff) * smoothstep(0.10, 0.18, c.g);
      float edgeFeather = smoothstep(0.0, 0.015, uv.x) * smoothstep(1.0, 0.985, uv.x) * smoothstep(0.996, 0.96, uv.y);
      float alpha = (1.0 - greenKey) * edgeFeather;
      if (alpha < 0.02) return vec4(0.0);

      float edgeMask = max(1.0 - smoothstep(0.65, 0.98, alpha), smoothstep(0.045, 0.14, gDiff) * smoothstep(0.10, 0.18, c.g));
      float spill = max(0.0, c.g - rbMax * 1.01) * edgeMask;
      vec3 clean = vec3(c.r + spill * 0.12, c.g - spill * 0.94, c.b + spill * 0.08);
      return vec4(clean * alpha, alpha);
    }

    void main() {
      vec4 a = keyGreen(texture2D(u_texA, v_uv), v_uv);
      vec4 outCol = a;
      if (u_blend > 0.001) {
        vec4 b = keyGreen(texture2D(u_texB, v_uv), v_uv);
        outCol = mix(a, b, u_blend);
      }
      if (outCol.a < 0.015) discard;
      gl_FragColor = outCol;
    }
  `;

  const CHROMA_FS_BLUE = `
    precision mediump float;
    uniform sampler2D u_texA;
    uniform sampler2D u_texB;
    uniform float u_blend;
    varying vec2 v_uv;

    vec4 keyBlue(vec4 c, vec2 uv) {
      if (uv.x > 0.90 && uv.y > 0.85) return vec4(0.0);
      float edgeFeather = smoothstep(0.0, 0.015, uv.x) * smoothstep(1.0, 0.985, uv.x) * smoothstep(0.996, 0.97, uv.y);
      float maxRG = max(c.r * 1.12, c.g * 1.10);
      float screenDominance = c.b - maxRG;
      float rawMask = smoothstep(0.06, 0.24, screenDominance) * smoothstep(0.20, 0.34, c.b);
      float alpha = (1.0 - rawMask) * edgeFeather;
      if (alpha < 0.02) return vec4(0.0);

      float maxRaw = max(c.r, c.g);
      float edgeMask = max(1.0 - smoothstep(0.75, 0.99, alpha), smoothstep(0.01, 0.14, c.b - maxRaw * 1.04));
      float spill = max(0.0, c.b - maxRaw * 1.02) * edgeMask * smoothstep(0.18, 0.35, c.b);
      vec3 clean = vec3(
        clamp(c.r + spill * 0.10, 0.0, 1.0),
        clamp(c.g + spill * 0.16, 0.0, 1.0),
        clamp(c.b - spill * 0.96, 0.0, 1.0)
      );
      return vec4(clean * alpha, alpha);
    }

    void main() {
      vec4 a = keyBlue(texture2D(u_texA, v_uv), v_uv);
      vec4 outCol = a;
      if (u_blend > 0.001) {
        vec4 b = keyBlue(texture2D(u_texB, v_uv), v_uv);
        outCol = mix(a, b, u_blend);
      }
      if (outCol.a < 0.015) discard;
      gl_FragColor = outCol;
    }
  `;

  function keyFrameCpu(d, w, h, mode) {
    if (mode === 'blue') {
      const cutX = Math.floor(w * 0.90);
      const cutY = Math.floor(h * 0.85);
      for (let i = 0; i < d.length; i += 4) {
        const pxIdx = i >> 2;
        const x = pxIdx % w;
        const y = (pxIdx / w) | 0;
        if (x > cutX && y > cutY) { d[i + 3] = 0; continue; }
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
        const maxRG = Math.max(r * 1.12, g * 1.10);
        const screenDom = b - maxRG;
        if (b > 0.20 && screenDom > 0.06) {
          const bGate = Math.min(1, Math.max(0, (b - 0.20) / 0.14));
          const m = Math.min(1, (screenDom - 0.06) / 0.18) * bGate;
          const alpha = 1 - m;
          d[i + 3] = Math.round(255 * alpha);
          const maxRaw = Math.max(r, g);
          const spill = Math.max(0, b - maxRaw * 1.02) * Math.max(1 - alpha, 0.5);
          d[i] = Math.min(255, Math.round((r + spill * 0.10) * 255));
          d[i + 1] = Math.min(255, Math.round((g + spill * 0.16) * 255));
          d[i + 2] = Math.max(0, Math.round((b - spill * 0.96) * 255));
        }
      }
      return;
    }
    const cutX = Math.floor(w * 0.88);
    const cutY = Math.floor(h * 0.76);
    for (let i = 0; i < d.length; i += 4) {
      const pxIdx = i >> 2;
      const x = pxIdx % w;
      const y = (pxIdx / w) | 0;
      if (x > cutX && y > cutY) { d[i + 3] = 0; continue; }
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const rbMax = r > b ? r : b;
      const diff = g - rbMax;
      if (g > 32 && diff > 26) {
        const t = Math.min(1, (diff - 26) / 33);
        d[i + 3] = Math.round(255 * (1 - t));
        d[i + 1] = Math.min(g, Math.round(rbMax * 1.01 + 2));
      } else if (diff > 12) {
        d[i + 1] = Math.min(g, Math.round(rbMax * 1.03 + 4));
      }
    }
  }

  function setupChromaKeyVideo(video, canvas, mode = 'green') {
    if (!video || !canvas) return null;

    const autoStart = canvas.id === 'p1-peacock-canvas';
    const loopPair = createDualLoopPair(video, mode === 'blue' ? 0.45 : 0.95, autoStart);
    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false
    });
    let renderFrame = null;
    let lastActiveEl = null;
    let lastActiveTime = -1;
    let lastBlendVal = -1;
    let firstDrawn = false;

    if (gl) {
      const vsSrc = `
        attribute vec2 a_pos;
        varying vec2 v_uv;
        void main() {
          v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
          gl_Position = vec4(a_pos, 0.0, 1.0);
        }
      `;
      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, mode === 'blue' ? CHROMA_FS_BLUE : CHROMA_FS_GREEN));
      gl.linkProgram(prog);
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const createTex = (unit) => {
        const t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        return t;
      };
      const texA = createTex(0);
      const texB = createTex(1);
      gl.uniform1i(gl.getUniformLocation(prog, 'u_texA'), 0);
      gl.uniform1i(gl.getUniformLocation(prog, 'u_texB'), 1);
      const blendLoc = gl.getUniformLocation(prog, 'u_blend');

      renderFrame = (force = false) => {
        const { active, standby, blend } = loopPair.step();
        if (active.readyState < 2 || !active.videoWidth || active.seeking) return;
        const canBlend = blend > 0.001 && standby.readyState >= 2 && !standby.seeking;
        const effBlend = canBlend ? blend : 0.0;
        const tNow = active.currentTime;
        if (
          !force &&
          firstDrawn &&
          active === lastActiveEl &&
          Math.abs(tNow - lastActiveTime) < 0.0005 &&
          Math.abs(effBlend - lastBlendVal) < 0.001 &&
          !canBlend
        ) {
          return;
        }
        lastActiveEl = active;
        lastActiveTime = tNow;
        lastBlendVal = effBlend;

        if (canvas.width !== active.videoWidth || canvas.height !== active.videoHeight) {
          canvas.width = active.videoWidth;
          canvas.height = active.videoHeight;
          gl.viewport(0, 0, canvas.width, canvas.height);
        }
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texA);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, active);
        if (canBlend) {
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, texB);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, standby);
        }
        gl.uniform1f(blendLoc, effBlend);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        firstDrawn = true;
      };
    } else {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const off = document.createElement('canvas');
      const octx = off.getContext('2d', { willReadFrequently: true });
      renderFrame = (force = false) => {
        const { active } = loopPair.step();
        if (!ctx || active.readyState < 2 || !active.videoWidth || active.seeking) return;
        const tNow = active.currentTime;
        if (!force && firstDrawn && active === lastActiveEl && Math.abs(tNow - lastActiveTime) < 0.0005) return;
        lastActiveEl = active;
        lastActiveTime = tNow;
        if (canvas.width !== active.videoWidth || canvas.height !== active.videoHeight) {
          canvas.width = off.width = active.videoWidth;
          canvas.height = off.height = active.videoHeight;
        }
        octx.drawImage(active, 0, 0);
        const frame = octx.getImageData(0, 0, off.width, off.height);
        keyFrameCpu(frame.data, off.width, off.height, mode);
        ctx.putImageData(frame, 0, 0);
        firstDrawn = true;
      };
    }

    let inView = autoStart;
    let rafId = null;
    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };
    const tick = () => {
      rafId = null;
      if (!inView) return;
      renderFrame(false);
      rafId = requestAnimationFrame(tick);
    };
    const startLoop = () => {
      if (rafId === null) rafId = requestAnimationFrame(tick);
    };

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        const nowIn = entries.some((entry) => entry.isIntersecting);
        if (nowIn === inView) return;
        inView = nowIn;
        if (inView) {
          loopPair.ensurePlaying();
          renderFrame(true);
          startLoop();
        } else {
          stopLoop();
          loopPair.pauseOffscreen();
        }
      }, { rootMargin: '360px 0px' });
      obs.observe(canvas);
    }

    ['loadeddata', 'canplay', 'playing'].forEach((ev) => {
      loopPair.active.addEventListener(ev, () => renderFrame(true));
      loopPair.standby.addEventListener(ev, () => { if (inView) renderFrame(false); });
    });
    if (inView) startLoop();
    return loopPair;
  }

  const chromaLoopPairs = new Map();
  document.querySelectorAll('.chroma-source-video[data-chroma-canvas]').forEach((vid) => {
    const canvas = document.getElementById(vid.dataset.chromaCanvas);
    const pair = setupChromaKeyVideo(vid, canvas, vid.dataset.chromaMode || 'green');
    if (pair && canvas) chromaLoopPairs.set(canvas.id, pair);
  });

  // ==================== GALLERY & LIGHTBOX SWIPE ====================
  function attachHorizontalSwipe(el, onPrev, onNext) {
    if (!el) return;
    let pId = null;
    let sx = 0;
    let sy = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      pId = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
    });
    el.addEventListener('pointerup', (e) => {
      if (pId !== e.pointerId) return;
      pId = null;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) onNext();
        else onPrev();
      }
    });
    el.addEventListener('pointercancel', () => { pId = null; });
  }

  attachHorizontalSwipe(
    document.querySelector('#lightbox-modal .lightbox-frame-wrap'),
    () => document.getElementById('lightbox-prev').click(),
    () => document.getElementById('lightbox-next').click()
  );

  // ==================== TOAST & MUSICAL NOTE STAGE ====================
  const toastPill = document.getElementById('toast-pill');
  let toastTimer = null;
  function showToast(msg) {
    if (!toastPill) return;
    toastPill.textContent = msg;
    toastPill.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastPill.hidden = true;
    }, 1800);
  }

  const petalCanvas = document.getElementById('petal-stage');
  const pCtx = petalCanvas ? petalCanvas.getContext('2d') : null;
  const noteParticles = [];
  let animRunning = false;

  const MUSIC_COLORS = ['#ffe084', '#ffc145', '#fff2ba', '#e5a93c'];

  function resizePetalStage() {
    if (!petalCanvas) return;
    petalCanvas.width = window.innerWidth;
    petalCanvas.height = window.innerHeight;
  }
  resizePetalStage();
  window.addEventListener('resize', resizePetalStage);

  function renderParticles() {
    if (!pCtx || !petalCanvas) {
      animRunning = false;
      return;
    }
    pCtx.clearRect(0, 0, petalCanvas.width, petalCanvas.height);

    for (let i = noteParticles.length - 1; i >= 0; i--) {
      const p = noteParticles[i];
      p.x += p.vx + Math.sin(p.phase) * 0.45;
      p.y += p.vy;
      p.vy += p.gravity;
      p.rot += p.vRot;
      p.phase += 0.06;
      p.life -= 1;
      if (p.life <= 0 || p.y < -30) {
        noteParticles.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, p.life / 24);
      pCtx.save();
      pCtx.globalAlpha = alpha;
      pCtx.translate(p.x, p.y);
      pCtx.rotate(p.rot);
      pCtx.fillStyle = p.color;
      pCtx.font = `${Math.round(p.size * 2.3)}px Georgia, serif`;
      pCtx.textAlign = 'center';
      pCtx.textBaseline = 'middle';
      pCtx.fillText(p.noteChar, 0, 0);
      pCtx.restore();
    }
    if (noteParticles.length > 0) {
      requestAnimationFrame(renderParticles);
    } else {
      animRunning = false;
    }
  }

  function spawnMusicNotes(x, y, count = 8) {
    if (!pCtx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < count; i++) {
      noteParticles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(1.4 + Math.random() * 1.8),
        gravity: -0.015,
        size: 5 + Math.random() * 5,
        rot: (Math.random() - 0.5) * 0.35,
        vRot: (Math.random() - 0.5) * 0.02,
        phase: Math.random() * Math.PI * 2,
        life: 65 + Math.floor(Math.random() * 40),
        color: MUSIC_COLORS[i % MUSIC_COLORS.length],
        noteChar: i % 2 === 0 ? '\u266A' : '\u266B'
      });
    }
    if (!animRunning) {
      animRunning = true;
      requestAnimationFrame(renderParticles);
    }
  }

  // Logo shine + ceremonial sound + peacock greeting trigger on Panel 1 monogram & couple name
  const monogramWrap = document.getElementById('p1-monogram-wrap');
  const coupleNameEl = document.querySelector('.p1-couple-name');
  let triggerPeacockGreeting = () => { };
  const triggerMonogramShine = () => {
    playLogoChime();
    triggerPeacockGreeting();
    if (!monogramWrap) return;
    monogramWrap.classList.remove('is-gleaming');
    void monogramWrap.offsetWidth;
    monogramWrap.classList.add('is-gleaming');
  };
  if (monogramWrap) {
    monogramWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerMonogramShine();
    });
    monogramWrap.addEventListener('mouseenter', () => {
      if (audioCtx && audioCtx.state === 'running') playLogoChime();
    });
  }
  if (coupleNameEl) {
    coupleNameEl.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerMonogramShine();
    });
  }

  // Smooth articulated flight, Bansuri landing, and organic head motion for the monogram peacock
  function setupLogoPeacockAnimation() {
    const peacockCanvas = document.getElementById('p1-logo-peacock-canvas');
    const monogramImg = document.querySelector('.p1-monogram');
    const panel1 = document.querySelector('.panel-1');
    if (!peacockCanvas || !monogramImg || !panel1) return;
    const ctx = peacockCanvas.getContext('2d');
    if (!ctx) return;

    const loadImg = (src) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = async () => {
          try {
            if (img.decode) await img.decode();
          } catch { }
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = src;
      });

    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const lerp = (a, b, t) => a + (b - a) * t;
    const smoothstep = (e0, e1, x) => {
      const t = clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };
    const easeInOutCubic = (t) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    // Sprite anchors & joint coordinates inside 280x232 peacock sub-sprites
    const HIP_PIVOT = { x: 85, y: 165 };
    const BODY_PIVOT = { x: 96, y: 148 };
    const WING_PIVOT = { x: 76, y: 98 };
    const COLLAR_HEAD_PIVOT = { x: 62, y: 120 };
    const EYE_POS = { x: 49, y: 45 };

    let sprites = null;
    let rafId = null;
    let isPanelVisible = true;
    let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let flightStartMs = null;
    const FLIGHT_DURATION_MS = 2650;
    const PERCH_DURATION_MS = 6200;
    const TAKEOFF_DURATION_MS = 2150;
    const CYCLE_PAUSE_MS = 950;
    const TOTAL_PEACOCK_CYCLE_MS = FLIGHT_DURATION_MS + PERCH_DURATION_MS + TAKEOFF_DURATION_MS + CYCLE_PAUSE_MS;

    // Expressive natural head turning & blinking scheduler state
    let schedulersInit = false;
    let nextGazeChangeMs = 999999;
    let gazeStartMs = 999999;
    let gazeDurationMs = 480;
    let gazeFrom = { rot: 0, tx: 0, ty: 0 };
    let gazeTo = { rot: 0, tx: 0, ty: 0 };
    let nextBlinkMs = 999999;
    let blinkEndMs = 0;
    let greetingEndMs = 0;
    let lastStamp = performance.now();

    triggerPeacockGreeting = () => {
      const now = performance.now();
      greetingEndMs = now + 1450;
      gazeFrom = currentGazePose(now);
      gazeTo = { rot: 0.145, tx: 1.6, ty: -2.5 };
      gazeStartMs = now;
      gazeDurationMs = 280;
      nextGazeChangeMs = now + 1250;
      nextBlinkMs = now + 240;
      blinkEndMs = now + 385;
      ensureLoop();
    };

    const GAZE_PRESETS = [
      { rot: 0.0, tx: 0.0, ty: 0.0 },
      { rot: 0.135, tx: 1.5, ty: -1.8 },
      { rot: -0.105, tx: -1.2, ty: 1.1 },
      { rot: 0.088, tx: 0.9, ty: -0.9 },
      { rot: -0.072, tx: -0.8, ty: 0.7 },
      { rot: 0.155, tx: 1.8, ty: -2.1 }
    ];

    function currentGazePose(now) {
      if (now >= gazeStartMs + gazeDurationMs) return gazeTo;
      const p = easeInOutCubic(clamp((now - gazeStartMs) / gazeDurationMs, 0, 1));
      return {
        rot: lerp(gazeFrom.rot, gazeTo.rot, p),
        tx: lerp(gazeFrom.tx, gazeTo.tx, p),
        ty: lerp(gazeFrom.ty, gazeTo.ty, p)
      };
    }

    function updateIdleSchedulers(now) {
      if (now >= nextGazeChangeMs) {
        gazeFrom = currentGazePose(now);
        const pick =
          Math.random() < 0.34
            ? GAZE_PRESETS[0]
            : GAZE_PRESETS[1 + Math.floor(Math.random() * (GAZE_PRESETS.length - 1))];
        gazeTo = {
          rot: pick.rot + (Math.random() - 0.5) * 0.015,
          tx: pick.tx,
          ty: pick.ty
        };
        gazeStartMs = now;
        gazeDurationMs = 360 + Math.random() * 260;
        nextGazeChangeMs = now + gazeDurationMs + 1100 + Math.random() * 2300;
      }
      if (now >= nextBlinkMs) {
        const isDouble = Math.random() < 0.22;
        blinkEndMs = now + 145;
        nextBlinkMs = isDouble ? now + 260 : now + 2400 + Math.random() * 2800;
      }
    }

    // Painterly 3-joint articulated watercolor flight wing (coverts + 8 rounded primaries)
    function drawWatercolorWing(
      targetCtx,
      shoulderX,
      shoulderY,
      flapPhase,
      foldFactor,
      isFarWing,
      alpha
    ) {
      if (alpha <= 0.01 || foldFactor >= 0.995) return;
      const spread = 1 - foldFactor;
      const s = Math.sin(flapPhase);
      const wLag = Math.sin(flapPhase - 0.52);
      const tLag = Math.sin(flapPhase - 1.08);

      // True bird stroke: s = -1 arches HIGH above back; s = +1 sweeps low & forward in cupped downstroke
      const wingScale = isFarWing ? 0.92 : 1.05;
      const fxBase = shoulderX + lerp(14, 38, spread) * wingScale + (isFarWing ? -10 : 4);
      const wristX = lerp(shoulderX + 38, fxBase + s * -10 + wLag * 8, spread);
      const wristY = shoulderY + lerp(-2, -32 + s * 56, spread) + (isFarWing ? -14 : 0);

      const tipX = lerp(shoulderX + 68, wristX + 46 + (1 - Math.abs(tLag)) * 18, spread);
      const tipY = lerp(shoulderY + 20, wristY - 22 + tLag * 62, spread) + (isFarWing ? -10 : 0);

      // Anchored dorsal shoulder covert base covering folded wing seam seamlessly during flight
      const rootBackX = shoulderX + lerp(48, 56, spread);
      const rootBackY = shoulderY + lerp(24, 22, spread);

      targetCtx.save();
      targetCtx.globalAlpha *= alpha * spread;

      // Draw 8 overlapping rounded watercolor flight primaries along trailing wing edge
      const featherCount = 8;
      for (let i = 0; i < featherCount; i++) {
        const fRatio = i / (featherCount - 1);
        const bx = lerp(rootBackX * 0.72 + wristX * 0.28, tipX * 0.62 + wristX * 0.38, fRatio);
        const by = lerp(rootBackY * 0.72 + wristY * 0.28, tipY * 0.62 + wristY * 0.38, fRatio);
        const fLen = lerp(38, 66, Math.sin(0.2 + fRatio * Math.PI * 0.72)) * (0.45 + 0.55 * spread) * wingScale;
        const baseFan = lerp(1.02, -0.18, fRatio);
        const strokeTilt = (wLag * 0.34 - 0.15) * spread;
        const fAng = baseFan + strokeTilt + foldFactor * 0.55;
        const fx = bx + Math.cos(fAng) * fLen;
        const fy = by + Math.sin(fAng) * fLen;
        const midX = (bx + fx) * 0.5;
        const midY = (by + fy) * 0.5;
        const nx = -Math.sin(fAng);
        const ny = Math.cos(fAng);

        const grad = targetCtx.createLinearGradient(bx, by, fx, fy);
        if (isFarWing) {
          grad.addColorStop(0, '#16463b');
          grad.addColorStop(0.62, '#183642');
          grad.addColorStop(1, '#102634');
        } else {
          grad.addColorStop(0, '#2a7d60');
          grad.addColorStop(0.48, '#1e5b52');
          grad.addColorStop(0.84, '#1b3a54');
          grad.addColorStop(1, '#b98f3f');
        }

        targetCtx.beginPath();
        targetCtx.moveTo(bx - nx * 4.2, by - ny * 4.2);
        targetCtx.quadraticCurveTo(midX - nx * 6.5, midY - ny * 6.5, fx, fy);
        targetCtx.quadraticCurveTo(midX + nx * 6.0, midY + ny * 6.0, bx + nx * 5.2, by + ny * 5.2);
        targetCtx.closePath();
        targetCtx.fillStyle = grad;
        targetCtx.fill();

        targetCtx.strokeStyle = isFarWing
          ? 'rgba(18, 38, 44, 0.42)'
          : 'rgba(232, 202, 132, 0.58)';
        targetCtx.lineWidth = 0.85;
        targetCtx.stroke();
      }

      // Rich emerald-teal to cream-gold painted wing covert body
      const covertGrad = targetCtx.createLinearGradient(shoulderX - 6, shoulderY - 16, tipX, rootBackY);
      if (isFarWing) {
        covertGrad.addColorStop(0, '#195244');
        covertGrad.addColorStop(0.68, '#215747');
        covertGrad.addColorStop(1, '#856930');
      } else {
        covertGrad.addColorStop(0, '#25765e');
        covertGrad.addColorStop(0.42, '#5a9262');
        covertGrad.addColorStop(0.78, '#cea652');
        covertGrad.addColorStop(1, '#f3e5b8');
      }

      targetCtx.beginPath();
      targetCtx.moveTo(shoulderX - 4, shoulderY - 2);
      targetCtx.quadraticCurveTo(
        (shoulderX + wristX) * 0.5 - 8,
        (shoulderY + wristY) * 0.5 - 12,
        wristX,
        wristY
      );
      targetCtx.quadraticCurveTo(
        wristX + (tipX - wristX) * 0.54,
        wristY + (tipY - wristY) * 0.46 - 8,
        tipX * 0.64 + wristX * 0.36,
        tipY * 0.64 + wristY * 0.36
      );
      targetCtx.quadraticCurveTo(
        (wristX + rootBackX) * 0.55 + 10,
        (wristY + rootBackY) * 0.55 + 12,
        rootBackX + 4,
        rootBackY + 4
      );
      targetCtx.quadraticCurveTo(shoulderX + 20, shoulderY + 18, shoulderX - 4, shoulderY - 2);
      targetCtx.closePath();
      targetCtx.fillStyle = covertGrad;
      targetCtx.fill();

      if (!isFarWing) {
        targetCtx.beginPath();
        targetCtx.moveTo(shoulderX + 4, shoulderY + 5);
        targetCtx.quadraticCurveTo(
          (shoulderX + wristX) * 0.54 + 5,
          (shoulderY + wristY) * 0.54 + 4,
          rootBackX - 5,
          rootBackY - 3
        );
        targetCtx.strokeStyle = 'rgba(248, 236, 196, 0.78)';
        targetCtx.lineWidth = 2.6;
        targetCtx.lineCap = 'round';
        targetCtx.stroke();
      }

      targetCtx.restore();
    }

    function syncCanvasGeometry() {
      const wrapRect = monogramImg.getBoundingClientRect();
      const canvasRect = peacockCanvas.getBoundingClientRect();
      if (!wrapRect.width || !wrapRect.height || !canvasRect.width || !canvasRect.height) {
        return null;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(canvasRect.width * dpr);
      const targetH = Math.round(canvasRect.height * dpr);
      if (peacockCanvas.width !== targetW || peacockCanvas.height !== targetH) {
        peacockCanvas.width = targetW;
        peacockCanvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sx = wrapRect.width / 1200;
      const sy = wrapRect.height / 970;
      return {
        s: sx,
        rx: wrapRect.left - canvasRect.left + 920 * sx,
        ry: wrapRect.top - canvasRect.top + 85 * sy
      };
    }

    function drawPeacockFrame(now) {
      if (!sprites) return;
      const geom = syncCanvasGeometry();
      if (!geom) return;
      const { s, rx, ry } = geom;

      ctx.clearRect(0, 0, peacockCanvas.width, peacockCanvas.height);

      let u = 1;
      let fadeAlpha = 1;
      let xOff = 0;
      let yOff = 0;
      let bodyRot = 0;
      let headCompRot = 0;
      let legExt = 1;
      let legAngle = 0;
      let legCompress = 1;
      let flapPhase = 0;
      let wingFold = 1;
      let wingAlpha = 0;
      let bodyAlpha = 1;
      let cushionDy = 0;
      let perchShadowAlpha = 1;

      let idleBlend = 1;

      if (!reducedMotion) {
        if (flightStartMs === null) {
          flightStartMs = now;
        }
        if (!schedulersInit) {
          schedulersInit = true;
          const settleAt = flightStartMs + FLIGHT_DURATION_MS;
          nextGazeChangeMs = settleAt + 180;
          gazeStartMs = nextGazeChangeMs;
          nextBlinkMs = settleAt + 520;
        }
        const elapsed = Math.max(0, now - flightStartMs);
        u = clamp(elapsed / FLIGHT_DURATION_MS, 0, 1);

        if (u < 1) {
          // Single smooth fly-in from upper-right -> landing flare -> permanent Bansuri perch
          const p = 1 - Math.pow(1 - u, 1.85);
          const oneMinusP = 1 - p;
          xOff = oneMinusP * oneMinusP * 500 + 2 * oneMinusP * p * 190;
          yOff = oneMinusP * oneMinusP * -270 + 2 * oneMinusP * p * -110;

          fadeAlpha = smoothstep(0.0, 0.14, u);
          flapPhase =
            elapsed * 0.0175 + Math.sin(u * Math.PI) * 1.4 - smoothstep(0.38, 0.54, u) * 0.85;
          yOff += (1 - smoothstep(0.78, 0.94, u)) * Math.sin(flapPhase) * -5.5;

          const flareIn = smoothstep(0.52, 0.74, u);
          const flareOut = smoothstep(0.82, 0.95, u);
          const pitchDeg = -11.0 * (1 - flareIn) + 14.0 * flareIn * (1 - flareOut);
          bodyRot = (pitchDeg * Math.PI) / 180;
          headCompRot = -bodyRot * 0.62 - 0.04 * (1 - flareOut);

          const legDeploy = smoothstep(0.62, 0.88, u);
          legExt = lerp(0.70, 1.0, legDeploy);
          legAngle = lerp(0.72, 0.0, legDeploy);

          if (u >= 0.89) {
            const touchT = (u - 0.89) / 0.11;
            const bounce = Math.sin(touchT * Math.PI) * Math.exp(-touchT * 1.4);
            cushionDy = bounce * 4.2;
            legCompress = 1 - bounce * 0.08;
          }

          wingFold = smoothstep(0.83, 0.97, u);
          wingAlpha = 1 - smoothstep(0.89, 0.97, u);
          bodyAlpha = lerp(0.95, 1.0, smoothstep(0.82, 0.96, u));
          perchShadowAlpha = smoothstep(0.80, 0.96, u);
          idleBlend = smoothstep(0.92, 1.0, u);
        }
      }

      const tSec = now * 0.001;
      const breathPhase = Math.sin(tSec * 1.85);
      const tailBreeze = Math.sin(tSec * 1.15) * 0.012 * idleBlend;

      let greetingLift = 0;
      if (now < greetingEndMs) {
        const gP = clamp((greetingEndMs - now) / 1450, 0, 1);
        greetingLift = Math.sin(gP * Math.PI) * 0.065;
      }

      if (idleBlend > 0) updateIdleSchedulers(now);
      const gaze = idleBlend > 0 ? currentGazePose(now) : { rot: 0, tx: 0, ty: 0 };

      const isBlinking = now < blinkEndMs && u > 0.92;
      const breatheY = breathPhase * 0.85 * idleBlend + cushionDy;
      const breatheScale = 1 + breathPhase * 0.0075 * idleBlend;

      ctx.save();
      ctx.globalAlpha = fadeAlpha;
      ctx.translate(rx + xOff * s, ry + yOff * s);
      ctx.scale(s, s);

      // Ambient perch contact shadow right under Bansuri claws
      if (perchShadowAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= 0.24 * perchShadowAlpha;
        ctx.fillStyle = '#33200a';
        ctx.beginPath();
        ctx.ellipse(82, 206, 20, 4.2, 0.04, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 1. Far wing (behind torso during flight)
      if (wingAlpha > 0.01 && sprites.body) {
        ctx.save();
        ctx.translate(BODY_PIVOT.x, BODY_PIVOT.y + breatheY);
        ctx.rotate(bodyRot + tailBreeze - greetingLift * 0.4);
        ctx.translate(-BODY_PIVOT.x, -BODY_PIVOT.y);
        drawWatercolorWing(ctx, WING_PIVOT.x, WING_PIVOT.y, flapPhase + 0.14, wingFold, true, wingAlpha);
        ctx.restore();
      }

      // 2. Legs (planted feet at perch anchor ~(84, 208), tucked neatly in flight)
      if (sprites.legs) {
        ctx.save();
        const footAnchorX = 84;
        const footAnchorY = 208;
        if (u < 0.88) {
          ctx.translate(HIP_PIVOT.x, HIP_PIVOT.y);
          ctx.rotate(bodyRot * 0.5 + legAngle);
          ctx.scale(1, legExt);
          ctx.translate(-HIP_PIVOT.x, -HIP_PIVOT.y);
        } else {
          ctx.translate(footAnchorX, footAnchorY);
          ctx.scale(1, legCompress);
          ctx.translate(-footAnchorX, -footAnchorY);
        }
        ctx.drawImage(sprites.legs, 0, 0);
        ctx.restore();
      }

      // 3. Peacock torso + jeweled tail train
      if (sprites.body) {
        ctx.save();
        ctx.globalAlpha *= bodyAlpha;
        ctx.translate(BODY_PIVOT.x, BODY_PIVOT.y + breatheY);
        ctx.rotate(bodyRot + tailBreeze - greetingLift * 0.45);
        ctx.scale(breatheScale, breatheScale);
        ctx.translate(-BODY_PIVOT.x, -BODY_PIVOT.y);
        ctx.drawImage(sprites.body, 0, 0);
        ctx.restore();
      }

      // 4. Organic horizon-stabilized & curiously turning head + natural sapphire blink
      if (sprites.head) {
        ctx.save();
        ctx.translate(BODY_PIVOT.x, BODY_PIVOT.y + breatheY);
        ctx.rotate(bodyRot - greetingLift * 0.35);
        ctx.translate(-BODY_PIVOT.x, -BODY_PIVOT.y);

        ctx.translate(COLLAR_HEAD_PIVOT.x + gaze.tx * idleBlend, COLLAR_HEAD_PIVOT.y + gaze.ty * idleBlend);
        ctx.rotate(headCompRot + gaze.rot * idleBlend + greetingLift);
        ctx.translate(-COLLAR_HEAD_PIVOT.x, -COLLAR_HEAD_PIVOT.y);
        ctx.drawImage(sprites.head, 0, 0);

        if (isBlinking) {
          const bElapsed = 1 - clamp((blinkEndMs - now) / 145, 0, 1);
          const lidShut = Math.sin(bElapsed * Math.PI);
          ctx.save();
          ctx.fillStyle = '#1b5f7a';
          ctx.beginPath();
          ctx.ellipse(EYE_POS.x, EYE_POS.y - (1 - lidShut) * 1.4, 3.6, Math.max(0.8, lidShut * 3.8), -0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }

      // 5. Foreground near wing overlapping shoulder joint seamlessly
      if (wingAlpha > 0.01) {
        ctx.save();
        ctx.translate(BODY_PIVOT.x, BODY_PIVOT.y + breatheY);
        ctx.rotate(bodyRot + tailBreeze - greetingLift * 0.4);
        ctx.translate(-BODY_PIVOT.x, -BODY_PIVOT.y);
        drawWatercolorWing(ctx, WING_PIVOT.x, WING_PIVOT.y, flapPhase, wingFold, false, wingAlpha);
        ctx.restore();
      }

      ctx.restore();
    }

    function tick(now) {
      rafId = null;
      if (!isPanelVisible) return;
      drawPeacockFrame(now);
      if (!reducedMotion) {
        lastStamp = now;
        rafId = requestAnimationFrame(tick);
      }
    }

    function ensureLoop() {
      if (rafId || !sprites || !isPanelVisible) return;
      if (reducedMotion) {
        drawPeacockFrame(performance.now());
        return;
      }
      rafId = requestAnimationFrame(tick);
    }

    Promise.all([
      loadImg('./assets_clean/peacock-body.webp'),
      loadImg('./assets_clean/peacock-legs.webp'),
      loadImg('./assets_clean/peacock-head.webp')
    ]).then(([body, legs, head]) => {
      if (!body || !head) return;
      sprites = { body, legs, head };
      if (!monogramImg.complete) {
        monogramImg.addEventListener('load', () => ensureLoop(), { once: true });
      }
      ensureLoop();
    });

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isPanelVisible = Boolean(entry && entry.isIntersecting);
          if (isPanelVisible) {
            // Adjust pause delta cleanly if paused mid-idle
            if (flightStartMs !== null && lastStamp > 0) {
              const paused = performance.now() - lastStamp;
              if (paused > 300) {
                nextGazeChangeMs += paused;
                gazeStartMs += paused;
                nextBlinkMs += paused;
              }
            }
            ensureLoop();
          } else if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
        },
        { rootMargin: '200px 0px' }
      );
      obs.observe(panel1);
    }

    window.addEventListener('resize', () => {
      if (sprites) drawPeacockFrame(performance.now());
    });
  }
  setupLogoPeacockAnimation();

  // Articulated continuous sitting-and-standing camel on the bottom golden scrollwork of Panel 1 monogram
  function setupLogoCamelAnimation() {
    const camelCanvas = document.getElementById('p1-logo-camel-canvas');
    const monogramImg = document.querySelector('.p1-monogram');
    const panel1 = document.querySelector('.panel-1');
    if (!camelCanvas || !monogramImg || !panel1) return;
    const ctx = camelCanvas.getContext('2d');
    if (!ctx) return;

    const loadImg = (src) =>
      new Promise((resolve) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = async () => {
          try { if (img.decode) await img.decode(); } catch {}
          resolve(img);
        };
        img.onerror = () => resolve(null);
        img.src = src;
      });

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const easeInOutSine = (t) => -(Math.cos(Math.PI * clamp(t, 0, 1)) - 1) / 2;

    // 214x252 sprite joint pivots (origin 446, 676 in 1200x970)
    const FL_HIP = { x: 72, y: 179, kneeX: 66, kneeY: 207 };
    const FR_HIP = { x: 98, y: 179, kneeX: 102, kneeY: 207 };
    const BL_HIP = { x: 146, y: 179, kneeX: 152, kneeY: 207 };
    const BR_HIP = { x: 172, y: 179, kneeX: 174, kneeY: 207 };
    const BODY_PIVOT = { x: 104, y: 149 };
    const HEAD_PIVOT = { x: 64, y: 164 };

    let parts = null;
    let rafId = null;
    let isPanelVisible = true;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let startMs = null;

    function syncGeom() {
      const wrapRect = monogramImg.getBoundingClientRect();
      const cRect = camelCanvas.getBoundingClientRect();
      if (!wrapRect.width || !wrapRect.height || !cRect.width || !cRect.height) return null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(cRect.width * dpr);
      const th = Math.round(cRect.height * dpr);
      if (camelCanvas.width !== tw || camelCanvas.height !== th) {
        camelCanvas.width = tw;
        camelCanvas.height = th;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sx = wrapRect.width / 1200;
      const sy = wrapRect.height / 970;
      return {
        s: sx,
        rx: wrapRect.left - cRect.left + 446 * sx,
        ry: wrapRect.top - cRect.top + 676 * sy
      };
    }

    // Two-joint knee-folding renderer: splits thigh (y=170..209) + lower shin/hoof (y=206..245) around knee
    function drawArticulatedLeg(img, joint, thighAngle, shinRelAngle) {
      if (!img) return;
      const splitY = joint.kneeY;
      const imgW = img.width, imgH = img.height;

      ctx.save();
      ctx.translate(joint.x, joint.y);
      ctx.rotate(thighAngle);
      ctx.translate(-joint.x, -joint.y);

      // Upper thigh segment
      ctx.drawImage(img, 0, 168, imgW, splitY - 165, 0, 168, imgW, splitY - 165);

      // Lower shin + hoof folded cleanly at knee
      ctx.save();
      ctx.translate(joint.kneeX, joint.kneeY);
      ctx.rotate(shinRelAngle);
      ctx.translate(-joint.kneeX, -joint.kneeY);
      ctx.drawImage(img, 0, splitY - 2, imgW, imgH - (splitY - 2), 0, splitY - 2, imgW, imgH - (splitY - 2));
      ctx.restore();

      ctx.restore();
    }

    function drawFrame(now) {
      if (!parts) return;
      const g = syncGeom();
      if (!g) return;
      const { s, rx, ry } = g;
      ctx.clearRect(0, 0, camelCanvas.width, camelCanvas.height);

      let frontFold = 0; // 0 = standing straight, 1 = kneeled folded front legs
      let hindFold = 0;  // 0 = standing straight, 1 = folded hind haunches settled on ground
      let bodyRot = 0;
      let headRot = 0;
      let parasolLag = 0;

      if (!reducedMotion) {
        if (startMs === null) startMs = now;
        // 8.8s realistic continuous camel Sit -> Rest Seated -> Stand -> Rest Standing cycle
        const CYCLE_MS = 8800;
        const cMs = (now - startMs) % CYCLE_MS;
        if (cMs < 1700) {
          // 1. Standing tall & calm look
          headRot = Math.sin(cMs * 0.0028) * 0.04;
        } else if (cMs < 2650) {
          // 2. Front knees kneel first (camel authentic sit sequence!)
          frontFold = easeInOutSine((cMs - 1700) / 950);
          bodyRot = -0.095 * Math.sin(frontFold * Math.PI * 0.65);
          headRot = 0.11 * frontFold;
        } else if (cMs < 3600) {
          // 3. Hind quarters fold forward & settle onto the golden track
          frontFold = 1;
          hindFold = easeInOutSine((cMs - 2650) / 950);
          bodyRot = -0.095 * (1 - hindFold);
          headRot = 0.11 * (1 - hindFold * 0.65);
          parasolLag = Math.sin(hindFold * Math.PI) * 0.035;
        } else if (cMs < 5900) {
          // 4. Resting serenely crouched on gold rail (head glances & slow breath!)
          frontFold = 1;
          hindFold = 1;
          const rT = (cMs - 3600) / 2300;
          headRot = 0.04 + Math.sin(rT * Math.PI * 2) * 0.065;
          parasolLag = Math.sin(rT * Math.PI * 2 - 0.5) * 0.015;
        } else if (cMs < 6850) {
          // 5. Rear legs push pelvis upright first (back-first camel rise!)
          frontFold = 1;
          hindFold = 1 - easeInOutSine((cMs - 5900) / 950);
          bodyRot = -0.105 * (1 - hindFold);
          headRot = 0.095 * (1 - hindFold);
          parasolLag = Math.sin((1 - hindFold) * Math.PI) * -0.03;
        } else if (cMs < 7850) {
          // 6. Forelegs straighten pushing torso & red parasol smoothly up to standing!
          frontFold = 1 - easeInOutSine((cMs - 6850) / 1000);
          hindFold = 0;
          bodyRot = -0.105 * frontFold + Math.sin((1 - frontFold) * Math.PI) * 0.03;
          headRot = 0.095 * frontFold;
        } else {
          // 7. Tall standing finish
          headRot = Math.sin((cMs - 7850) * 0.003) * 0.03;
        }
      }

      // Compute seamless body lowering so front chest drops on frontFold and haunches lower on hindFold -> avg ~ 51 units crouch
      const bellyDrop = frontFold * 23 + hindFold * 29;
      const breathBob = Math.sin(now * 0.0024) * (frontFold > 0.8 ? 0.65 : 0.9);
      const yBody = bellyDrop + breathBob;

      ctx.save();
      ctx.translate(rx, ry);
      ctx.scale(s, s);

      // Clip cleanly at the top edge of the golden scrollwork rim (y <= 242) so folded knees tuck smoothly behind rim!
      ctx.beginPath();
      ctx.rect(-30, -30, 274, 273);
      ctx.clip();

      // Contact shadow widens & darkens gently as camel lowers belly onto the golden rim
      const sitAmount = 0.5 * (frontFold + hindFold);
      ctx.save();
      ctx.globalAlpha = 0.18 + sitAmount * 0.16;
      ctx.fillStyle = '#5c2614';
      ctx.beginPath();
      ctx.ellipse(115, 240, 52 + sitAmount * 18, 3.2 + sitAmount * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Rotate & drop camel body assembly gracefully
      ctx.save();
      ctx.translate(BODY_PIVOT.x, BODY_PIVOT.y + yBody);
      ctx.rotate(bodyRot);
      ctx.translate(-BODY_PIVOT.x, -BODY_PIVOT.y);

      // Fold kinematics: front knees bend forward (+0.78 rad) & lower shins tuck backward (-1.78 rad) under chest;
      // Hind thighs fold forward/up (-0.90 rad) & lower hind shins tuck forward/down (+1.72 rad)!
      const flThigh = frontFold * 0.78;
      const flShin  = frontFold * -1.82;
      const frThigh = frontFold * 0.74;
      const frShin  = frontFold * -1.78;
      const blThigh = hindFold * -0.88;
      const blShin  = hindFold * 1.72;
      const brThigh = hindFold * -0.92;
      const brShin  = hindFold * 1.76;

      // Far legs
      drawArticulatedLeg(parts.fr, FR_HIP, frThigh, frShin);
      drawArticulatedLeg(parts.bl, BL_HIP, blThigh, blShin);

      // Saddle torso + ornate red chhatri parasol
      ctx.save();
      ctx.translate(BODY_PIVOT.x, BODY_PIVOT.y);
      ctx.rotate(parasolLag);
      ctx.translate(-BODY_PIVOT.x, -BODY_PIVOT.y);
      ctx.drawImage(parts.body, 0, 0);
      ctx.restore();

      // Near legs
      drawArticulatedLeg(parts.fl, FL_HIP, flThigh, flShin);
      drawArticulatedLeg(parts.br, BR_HIP, brThigh, brShin);

      // Balanced counter-leaning neck & head
      ctx.save();
      ctx.translate(HEAD_PIVOT.x, HEAD_PIVOT.y);
      ctx.rotate(headRot);
      ctx.translate(-HEAD_PIVOT.x, -HEAD_PIVOT.y);
      ctx.drawImage(parts.head, 0, 0);
      ctx.restore();

      ctx.restore();
      ctx.restore();
    }

    function tick(now) {
      rafId = null;
      if (!isPanelVisible) return;
      drawFrame(now);
      if (!reducedMotion) rafId = requestAnimationFrame(tick);
    }

    function ensureLoop() {
      if (rafId || !parts || !isPanelVisible) return;
      if (reducedMotion) { drawFrame(performance.now()); return; }
      rafId = requestAnimationFrame(tick);
    }

    Promise.all([
      loadImg('./assets_clean/camel-body.webp'),
      loadImg('./assets_clean/camel-head.webp'),
      loadImg('./assets_clean/camel-legs-fl.webp'),
      loadImg('./assets_clean/camel-legs-fr.webp'),
      loadImg('./assets_clean/camel-legs-bl.webp'),
      loadImg('./assets_clean/camel-legs-br.webp')
    ]).then(([body, head, fl, fr, bl, br]) => {
      if (!body || !head) return;
      parts = { body, head, fl, fr, bl, br };
      if (!monogramImg.complete) monogramImg.addEventListener('load', () => ensureLoop(), { once: true });
      ensureLoop();
    });

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          isPanelVisible = Boolean(entries[0] && entries[0].isIntersecting);
          if (isPanelVisible) ensureLoop();
          else if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        },
        { rootMargin: '200px 0px' }
      );
      obs.observe(panel1);
    }

    window.addEventListener('resize', () => { if (parts) drawFrame(performance.now()); });
  }
  setupLogoCamelAnimation();

  // Haldi bowl tap -> yellow Haldi color smoke billowing from behind the courtyard fences
  const smokeCanvas = document.getElementById('p3-smoke-canvas');
  const sCtx = smokeCanvas ? smokeCanvas.getContext('2d') : null;
  const smokePuffs = [];
  let smokeAnimId = null;

  function syncSmokeCanvasSize() {
    if (!smokeCanvas) return;
    const rect = smokeCanvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const targetW = Math.round(rect.width * Math.min(window.devicePixelRatio || 1, 2));
    const targetH = Math.round(rect.height * Math.min(window.devicePixelRatio || 1, 2));
    if (smokeCanvas.width !== targetW || smokeCanvas.height !== targetH) {
      smokeCanvas.width = targetW;
      smokeCanvas.height = targetH;
    }
  }

  const HALDI_SMOKE_COLORS = [
    [255, 224, 52],
    [250, 186, 12],
    [244, 152, 8],
    [255, 238, 108]
  ];

  // Pre-bake 4 multi-octave fractal Brownian motion (fBm) wispy organic Haldi smoke textures (zero circular blobs!)
  const haldiCloudBrushes = (() => {
    const brushes = [];
    if (typeof document === 'undefined') return brushes;
    const S = 96;
    const hash2 = (ix, iy, seed) => {
      const n = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
      return n - Math.floor(n);
    };
    const vNoise = (x, y, seed) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
      const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    const fbm = (x, y, seed) => (
      vNoise(x, y, seed) * 0.54 +
      vNoise(x * 2.1 + 3.1, y * 2.1 + 1.7, seed) * 0.27 +
      vNoise(x * 4.3 + 7.2, y * 4.3 + 5.4, seed) * 0.13 +
      vNoise(x * 8.7 + 2.4, y * 8.7 + 9.1, seed) * 0.06
    );

    for (let bIdx = 0; bIdx < 4; bIdx++) {
      const c = document.createElement('canvas');
      c.width = S;
      c.height = S;
      const bCtx = c.getContext('2d');
      if (!bCtx) continue;
      const img = bCtx.createImageData(S, S);
      const data = img.data;
      const seed = bIdx * 11 + 3;
      const [baseR, baseG, baseB] = HALDI_SMOKE_COLORS[bIdx % HALDI_SMOKE_COLORS.length];

      for (let py = 0; py < S; py++) {
        for (let px = 0; px < S; px++) {
          const nx = (px - S * 0.5) / (S * 0.48);
          const ny = (py - S * 0.5) / (S * 0.48);
          const dist = Math.hypot(nx, ny);
          const idx = (py * S + px) * 4;
          if (dist >= 1.0) { data[idx + 3] = 0; continue; }

          const turb = fbm((px / S) * 4.6, (py / S) * 4.6, seed);
          const crest = fbm((px / S) * 3.1 + 5.2, (py / S) * 3.1 - 2.3, seed + 5);
          // Irregular wispy edge & internal cottony smoke turbulence fade
          const radialFade = Math.pow(1 - dist, 1.45);
          const wisp = Math.max(0, (turb * 1.42 - 0.18) * radialFade);
          const alpha = Math.min(255, Math.round(wisp * 238));
          if (alpha <= 1) { data[idx + 3] = 0; continue; }

          // Directional sunlight highlights on upper crests, deep saffron-amber folds on bottom trails
          const lit = crest * 0.65 - ny * 0.28 + nx * 0.12;
          const r = Math.min(255, Math.max(0, Math.round(baseR + lit * 26 - (1 - turb) * 24)));
          const g = Math.min(255, Math.max(0, Math.round(baseG + lit * 34 - (1 - turb) * 36)));
          const b = Math.min(255, Math.max(0, Math.round(baseB + lit * 42)));
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = alpha;
        }
      }
      bCtx.putImageData(img, 0, 0);
      brushes.push(c);
    }
    return brushes;
  })();

  let haldiBurnUntil = 0;
  let lastHaldiTick = 0;

  function emitHaldiCanisterStep(now, burstLead = false) {
    // 4 canisters tucked cleanly behind left/right stone courtyard fences & carved chairs (z-index behind fence/chairs!)
    const canisters = [
      { x: 0.19, y: 0.79, dir: 1 },
      { x: 0.10, y: 0.81, dir: 0.65 },
      { x: 0.81, y: 0.785, dir: -1 },
      { x: 0.90, y: 0.805, dir: -0.65 }
    ];
    const burnLeft = Math.max(0, (haldiBurnUntil - now) / 5400);
    const intensity = burstLead ? 1.0 : Math.min(1, 0.35 + burnLeft * 0.85);
    const perNozzle = burstLead ? 3 : (Math.random() < (0.55 * intensity) ? 1 : 0);

    canisters.forEach((cn, cIdx) => {
      for (let k = 0; k < perNozzle && smokePuffs.length < 210; k++) {
        const upAngle = (Math.random() - 0.5) * 0.0024;
        const speedMul = burstLead ? (0.85 + k * 0.22) : 1;
        smokePuffs.push({
          x: cn.x + (Math.random() - 0.5) * 0.02,
          y: cn.y + (Math.random() - 0.5) * 0.015,
          vx: cn.dir * (0.0008 + Math.random() * 0.0022) + upAngle,
          vy: -(0.0036 + Math.random() * 0.0034) * speedMul,
          drag: 0.988,
          vDrag: 0.992,
          gravity: -0.000007,
          sway: 0.00095 + Math.random() * 0.00085,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.024,
          radius: 10 + Math.random() * 8,
          grow: 0.32 + Math.random() * 0.24,
          peakAlpha: (0.28 + Math.random() * 0.14) * intensity,
          age: burstLead ? (6 + k * 4) : 0,
          maxAge: 155 + Math.floor(Math.random() * 65),
          rgb: HALDI_SMOKE_COLORS[(cIdx + Math.floor(Math.random() * 4)) % HALDI_SMOKE_COLORS.length],
          brushIdx: (cIdx + Math.floor(Math.random() * 4)) % 4,
          isMote: false
        });
      }
      if ((burstLead || Math.random() < 0.38 * intensity) && smokePuffs.length < 220) {
        smokePuffs.push({
          x: cn.x + (Math.random() - 0.5) * 0.03,
          y: cn.y - Math.random() * 0.02,
          vx: cn.dir * (0.001 + Math.random() * 0.004) + (Math.random() - 0.5) * 0.003,
          vy: -(0.0042 + Math.random() * 0.005),
          drag: 0.985,
          vDrag: 0.990,
          gravity: 0.000035,
          sway: 0.0011,
          phase: Math.random() * Math.PI * 2,
          rot: 0,
          spin: 0,
          radius: 1.4 + Math.random() * 2.1,
          grow: 0,
          peakAlpha: 0.72 + Math.random() * 0.24,
          age: 2,
          maxAge: 92 + Math.floor(Math.random() * 40),
          rgb: HALDI_SMOKE_COLORS[Math.floor(Math.random() * HALDI_SMOKE_COLORS.length)],
          brushIdx: 0,
          isMote: true
        });
      }
    });
  }

  function renderHaldiSmoke(now = performance.now()) {
    if (!sCtx || !smokeCanvas) {
      smokeAnimId = null;
      return;
    }
    syncSmokeCanvasSize();
    const w = smokeCanvas.width;
    const h = smokeCanvas.height;
    const dtScale = lastHaldiTick ? Math.min(2.2, Math.max(0.5, (now - lastHaldiTick) / 16.67)) : 1;
    lastHaldiTick = now;

    // Continuously burn & feed fresh organic wispy Haldi smoke for ~5.4 seconds per tap!
    if (now < haldiBurnUntil) {
      emitHaldiCanisterStep(now, false);
    }

    sCtx.clearRect(0, 0, w, h);

    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const p = smokePuffs[i];
      p.age += dtScale;
      if (p.age >= p.maxAge) {
        smokePuffs.splice(i, 1);
        continue;
      }
      const prog = p.age / p.maxAge;
      if (p.drag) p.vx *= Math.pow(p.drag, dtScale);
      p.vy *= Math.pow(p.vDrag || 0.992, dtScale);
      if (p.gravity) p.vy += p.gravity * dtScale;
      // Gentle swirling thermal curl as plumes rise behind chairs & foliage
      p.x += (p.vx + Math.sin(p.age * 0.065 + p.phase) * p.sway) * dtScale;
      p.y += (p.vy + Math.cos(p.age * 0.052 + p.phase) * (p.sway * 0.35)) * dtScale;
      p.rot += p.spin * dtScale;
      if (p.grow) {
        p.radius += p.grow * Math.max(0.14, 1 - prog * 0.8) * dtScale;
      }

      const fadeIn = Math.min(1, p.age / 12);
      const fadeOut = Math.pow(1 - prog, 1.45);
      const alpha = p.peakAlpha * fadeIn * fadeOut;

      const px = p.x * w;
      const py = p.y * h;
      const pr = p.radius * (w / 460);
      const [r, g, b] = p.rgb;

      if (p.isMote) {
        sCtx.save();
        sCtx.globalAlpha = Math.min(0.92, alpha * 1.35);
        sCtx.fillStyle = `rgb(${r},${g},${b})`;
        sCtx.beginPath();
        sCtx.arc(px, py, Math.max(1.1, pr), 0, Math.PI * 2);
        sCtx.fill();
        sCtx.restore();
      } else {
        const brush = haldiCloudBrushes[p.brushIdx % Math.max(1, haldiCloudBrushes.length)];
        sCtx.save();
        sCtx.globalAlpha = alpha;
        sCtx.translate(px, py);
        sCtx.rotate(p.rot);
        // Slightly elongate rising smoke plume organically as it curls skyward
        const dW = pr * 2.55;
        const dH = pr * (2.25 + prog * 0.55);
        if (brush) {
          sCtx.drawImage(brush, -dW * 0.5, -dH * 0.5, dW, dH);
        }
        sCtx.restore();
      }
    }

    if (smokePuffs.length > 0 || now < haldiBurnUntil) {
      smokeAnimId = requestAnimationFrame(renderHaldiSmoke);
    } else {
      smokeAnimId = null;
      lastHaldiTick = 0;
    }
  }

  function spawnHaldiFenceSmoke(durationMs = 5600) {
    if (!sCtx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    syncSmokeCanvasSize();
    const now = performance.now();
    haldiBurnUntil = Math.max(haldiBurnUntil, now + durationMs);
    emitHaldiCanisterStep(now, true);
    renderHaldiSmoke(now);
  }

  // Auto-release a long welcoming Haldi smoke burn behind chairs/fences when Panel 3 enters view
  const p3PanelForSmoke = document.querySelector('.panel-3');
  if (p3PanelForSmoke && 'IntersectionObserver' in window) {
    let p3AutoFired = false;
    const p3SmokeObs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && !p3AutoFired) {
        p3AutoFired = true;
        spawnHaldiFenceSmoke(3800);
      }
    }, { threshold: 0.35 });
    p3SmokeObs.observe(p3PanelForSmoke);
  }

  document.querySelectorAll('.p3-bowl-hotspot').forEach((bowlBtn) => {
    bowlBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      spawnHaldiFenceSmoke();
    });
  });

  // Panel 3 interactive orange border marigolds: tap Haldi scene or an orange blossom -> it falls & regrows!
  function setupHaldiBorderMarigolds() {
    const panel3 = document.querySelector('.panel-3');
    const btns = [...document.querySelectorAll('.p3-mg-btn')];
    if (!panel3 || btns.length === 0) return;

    const states = btns.map((btn) => ({ btn, busy: false }));
    let nextIdx = 0;

    const dropFlower = (st) => {
      if (!st || st.busy) return false;
      st.busy = true;
      const el = st.btn;
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        st.busy = false;
        return true;
      }

      const startRect = el.getBoundingClientRect();
      const panelRect = panel3.getBoundingClientRect();
      const fallDist = Math.max(120, panelRect.bottom - startRect.bottom - 18);
      const tStart = performance.now();
      const durationMs = 1550;
      const swayDir = startRect.left < panelRect.left + panelRect.width * 0.5 ? 1 : -1;

      const stepFall = (now) => {
        const u = Math.min(1, (now - tStart) / durationMs);
        const y = u * u * fallDist;
        const x = Math.sin(u * Math.PI * 3.1) * 14 * swayDir + swayDir * u * 18;
        const rot = u * (260 * swayDir);
        const opacity = u > 0.78 ? Math.max(0, 1 - (u - 0.78) / 0.22) : 1;

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
        el.style.opacity = opacity.toFixed(3);

        if (u < 1) {
          requestAnimationFrame(stepFall);
        } else {
          // Pause briefly on floor petals, then smoothly regrow fresh orange marigold back in its vine spot
          el.style.opacity = '0';
          el.style.transform = 'none';
          setTimeout(() => {
            el.style.opacity = '';
            el.classList.remove('is-regrowing');
            void el.offsetWidth;
            el.classList.add('is-regrowing');
            setTimeout(() => {
              el.classList.remove('is-regrowing');
              st.busy = false;
            }, 740);
          }, 420);
        }
      };
      requestAnimationFrame(stepFall);
      return true;
    };

    btns.forEach((btn, idx) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropFlower(states[idx]);
      });
    });

    panel3.addEventListener('click', (e) => {
      if (e.target.closest('.p3-bowl-hotspot')) return;
      for (let k = 0; k < states.length; k++) {
        const pick = states[(nextIdx + k) % states.length];
        if (!pick.busy) {
          nextIdx = (nextIdx + k + 1) % states.length;
          dropFlower(pick);
          break;
        }
      }
    });
  }
  setupHaldiBorderMarigolds();

  // Panel 4 Wedding Mandap continuous Pushpa Varsha flower shower
  const p4FlowerCanvas = document.getElementById('p4-flower-canvas');
  const p4Ctx = p4FlowerCanvas ? p4FlowerCanvas.getContext('2d') : null;
  const mandapPetals = [];
  let p4ShowerInView = false;
  let p4ShowerAnim = null;

  const MANDAP_PETAL_COLORS = [
    '#d94f64', '#eb758b', '#f6afc0', '#f7f1de', '#f2ae30', '#e5882a'
  ];

  function triggerMandapPetalsBurst(count = 14) {
    if (!p4Ctx || !p4FlowerCanvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < count && mandapPetals.length < 88; i++) {
      mandapPetals.push({
        x: 0.42 + Math.random() * 0.18,
        y: 0.64 + Math.random() * 0.08,
        vx: (Math.random() - 0.5) * 0.0024,
        vy: 0.0014 + Math.random() * 0.0018,
        size: 4.2 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.1,
        flip: Math.random() * Math.PI * 2,
        vFlip: 0.06 + Math.random() * 0.07,
        swayAmp: 0.0008 + Math.random() * 0.0009,
        phase: Math.random() * Math.PI * 2,
        color: MANDAP_PETAL_COLORS[Math.floor(Math.random() * MANDAP_PETAL_COLORS.length)],
        ephemeral: true
      });
    }
  }

  function createMandapPetal(fromTop = true) {
    const x = Math.random() < 0.68 ? 0.22 + Math.random() * 0.56 : 0.06 + Math.random() * 0.88;
    const y = fromTop
      ? (Math.random() < 0.6 ? 0.60 + Math.random() * 0.08 : 0.02 + Math.random() * 0.14)
      : 0.05 + Math.random() * 0.88;
    return {
      x,
      y,
      vx: (Math.random() - 0.5) * 0.0009,
      vy: 0.0012 + Math.random() * 0.0015,
      size: 4 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.08,
      flip: Math.random() * Math.PI * 2,
      vFlip: 0.05 + Math.random() * 0.06,
      swayAmp: 0.0006 + Math.random() * 0.0007,
      phase: Math.random() * Math.PI * 2,
      color: MANDAP_PETAL_COLORS[Math.floor(Math.random() * MANDAP_PETAL_COLORS.length)]
    };
  }

  if (p4Ctx && p4FlowerCanvas && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let i = 0; i < 42; i++) {
      mandapPetals.push(createMandapPetal(false));
    }

    const syncP4CanvasSize = () => {
      const r = p4FlowerCanvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(r.width * dpr);
      const th = Math.round(r.height * dpr);
      if (p4FlowerCanvas.width !== tw || p4FlowerCanvas.height !== th) {
        p4FlowerCanvas.width = tw;
        p4FlowerCanvas.height = th;
      }
    };

    const renderP4Shower = () => {
      if (!p4ShowerInView) {
        p4ShowerAnim = null;
        return;
      }
      syncP4CanvasSize();
      const w = p4FlowerCanvas.width;
      const h = p4FlowerCanvas.height;
      const scale = w / 440;
      p4Ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < mandapPetals.length; i++) {
        const p = mandapPetals[i];
        p.phase += 0.045;
        p.flip += p.vFlip;
        p.rot += p.vRot;
        p.x += p.vx + Math.sin(p.phase) * p.swayAmp;
        p.y += p.vy;

        if (p.y > 0.96) {
          if (p.ephemeral) {
            mandapPetals.splice(i, 1);
            i--;
            continue;
          }
          Object.assign(p, createMandapPetal(true));
        }

        const fadeBottom = p.y > 0.88 ? Math.max(0, (0.96 - p.y) / 0.08) : 1;
        const alpha = 0.86 * fadeBottom;
        if (alpha <= 0.01) continue;

        p4Ctx.save();
        p4Ctx.globalAlpha = alpha;
        p4Ctx.translate(p.x * w, p.y * h);
        p4Ctx.rotate(p.rot);
        p4Ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(p.flip)));
        p4Ctx.fillStyle = p.color;
        p4Ctx.beginPath();
        p4Ctx.moveTo(-p.size * scale, 0);
        p4Ctx.quadraticCurveTo(0, -p.size * 0.85 * scale, p.size * scale, 0);
        p4Ctx.quadraticCurveTo(0, p.size * 0.65 * scale, -p.size * scale, 0);
        p4Ctx.fill();
        p4Ctx.restore();
      }

      p4ShowerAnim = requestAnimationFrame(renderP4Shower);
    };

    const p4El = document.querySelector('.panel-4');
    if ('IntersectionObserver' in window && p4El) {
      const obs = new IntersectionObserver((entries) => {
        p4ShowerInView = entries.some((entry) => entry.isIntersecting);
        if (p4ShowerInView && !p4ShowerAnim) {
          p4ShowerAnim = requestAnimationFrame(renderP4Shower);
        }
      }, { rootMargin: '160px 0px' });
      obs.observe(p4El);
    } else {
      p4ShowerInView = true;
      p4ShowerAnim = requestAnimationFrame(renderP4Shower);
    }
  }

  // Photorealistic curved Bezier candle-style fire for Panel 4 standing brass lamps & step diyas + tap-to-grow cycle
  function setupMandapLampFire() {
    const lampCanvas = document.getElementById('p4-lamp-canvas');
    const panel4 = document.querySelector('.panel-4');
    const btnLeft = document.getElementById('p4-lamp-left');
    const btnRight = document.getElementById('p4-lamp-right');
    if (!lampCanvas || !panel4) return;
    const ctx = lampCanvas.getContext('2d');
    if (!ctx) return;

    const FLAME_SPOTS = [
      // Left big brass lamp (two wicks)
      { xCqw: 22.89, yCqw: 160.85, baseW: 1.05, baseH: 3.15, phase: 0.4, lampSide: 'left' },
      { xCqw: 28.00, yCqw: 161.05, baseW: 1.05, baseH: 3.15, phase: 2.1, lampSide: 'left' },
      // Right big brass lamp (two wicks)
      { xCqw: 72.22, yCqw: 161.05, baseW: 1.05, baseH: 3.15, phase: 1.3, lampSide: 'right' },
      { xCqw: 77.22, yCqw: 161.05, baseW: 1.05, baseH: 3.15, phase: 3.8, lampSide: 'right' },
      // 4 subtle step diyas
      { xCqw: 34.22, yCqw: 152.10, baseW: 0.72, baseH: 2.05, phase: 0.9, lampSide: null },
      { xCqw: 31.67, yCqw: 162.30, baseW: 0.72, baseH: 2.05, phase: 2.9, lampSide: null },
      { xCqw: 65.56, yCqw: 152.20, baseW: 0.72, baseH: 2.05, phase: 1.7, lampSide: null },
      { xCqw: 65.00, yCqw: 162.50, baseW: 0.72, baseH: 2.05, phase: 4.5, lampSide: null }
    ];

    const growUntil = { left: 0, right: 0 };
    const embers = [];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let inView = false;
    let rafId = null;

    function triggerLampCycle(side, normX, normY) {
      const now = performance.now();
      growUntil[side] = now + 1700;
      const btn = side === 'left' ? btnLeft : btnRight;
      if (btn) {
        btn.classList.remove('is-flaring');
        void btn.offsetWidth;
        btn.classList.add('is-flaring');
      }
      if (!reducedMotion) {
        for (let i = 0; i < 10; i++) {
          embers.push({
            xCqw: normX + (Math.random() - 0.5) * 4.5,
            yCqw: normY - Math.random() * 1.4,
            vx: (Math.random() - 0.5) * 0.045,
            vy: -(0.065 + Math.random() * 0.08),
            r: 0.16 + Math.random() * 0.18,
            life: 48 + Math.floor(Math.random() * 24),
            phase: Math.random() * 6.28
          });
        }
      }
      ensureLoop();
    }

    if (btnLeft) {
      btnLeft.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerLampCycle('left', 25.4, 159.8);
      });
    }
    if (btnRight) {
      btnRight.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerLampCycle('right', 74.7, 160.0);
      });
    }

    function drawOrganicCandleFlame(fx, fy, wPx, hPx, swayX, flickerScale, growBoost, nowSec, spotPhase) {
      const h = hPx * flickerScale * growBoost;
      const w = wPx * (0.94 + 0.08 * flickerScale) * (1 + (growBoost - 1) * 0.55);
      const tipX = fx + swayX * h * 0.16;
      const tipY = fy - h;

      // 1. Warm diffuse candle halo bathing lamp rim in golden light
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const haloR = h * (2.5 + (growBoost - 1) * 2.1);
      const halo = ctx.createRadialGradient(fx, fy - h * 0.42, 0, fx, fy - h * 0.42, haloR);
      halo.addColorStop(0, `rgba(255, 224, 132, ${(0.24 + (growBoost - 1) * 0.25).toFixed(3)})`);
      halo.addColorStop(0.45, `rgba(255, 148, 36, ${(0.12 + (growBoost - 1) * 0.15).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(255, 100, 12, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(fx, fy - h * 0.42, haloR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Sculpted outer saffron-amber S-curved Bezier teardrop flame
      const fGrad = ctx.createLinearGradient(fx, fy, tipX, tipY);
      fGrad.addColorStop(0, 'rgba(255, 126, 20, 0.72)');
      fGrad.addColorStop(0.38, 'rgba(255, 198, 52, 0.92)');
      fGrad.addColorStop(0.85, 'rgba(255, 145, 26, 0.85)');
      fGrad.addColorStop(1, 'rgba(255, 92, 10, 0)');

      const bulgeY = fy - h * 0.34;
      const neckY = fy - h * 0.74;
      const wave2 = Math.sin(nowSec * 9.5 + spotPhase * 1.9) * w * 0.12;

      ctx.beginPath();
      ctx.moveTo(fx, fy + h * 0.05);
      ctx.bezierCurveTo(fx - w * 1.05, bulgeY, fx - w * 0.52 + wave2, neckY, tipX, tipY);
      ctx.bezierCurveTo(fx + w * 0.58 + wave2, neckY, fx + w * 1.05, bulgeY, fx, fy + h * 0.05);
      ctx.closePath();
      ctx.fillStyle = fGrad;
      ctx.fill();

      // 3. Incandescent bright white-gold inner core teardrop
      const coreH = h * 0.62;
      const coreW = w * 0.46;
      const coreTipX = fx + swayX * h * 0.07;
      const cGrad = ctx.createLinearGradient(fx, fy - h * 0.05, coreTipX, fy - coreH);
      cGrad.addColorStop(0, 'rgba(255, 255, 245, 0.95)');
      cGrad.addColorStop(0.6, 'rgba(255, 244, 178, 0.92)');
      cGrad.addColorStop(1, 'rgba(255, 206, 84, 0)');

      ctx.beginPath();
      ctx.moveTo(fx, fy - h * 0.04);
      ctx.bezierCurveTo(fx - coreW * 1.15, fy - h * 0.25, fx - coreW * 0.35, fy - h * 0.5, coreTipX, fy - coreH);
      ctx.bezierCurveTo(fx + coreW * 0.35, fy - h * 0.5, fx + coreW * 1.15, fy - h * 0.25, fx, fy - h * 0.04);
      ctx.closePath();
      ctx.fillStyle = cGrad;
      ctx.fill();

      // 4. Subtle dark sapphire-violet real candle wick cup at base
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(42, 68, 128, 0.42)';
      ctx.beginPath();
      ctx.ellipse(fx, fy - h * 0.04, w * 0.48, h * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    function syncSize() {
      const r = panel4.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(r.width * dpr);
      const th = Math.round(r.height * dpr);
      if (lampCanvas.width !== tw || lampCanvas.height !== th) {
        lampCanvas.width = tw;
        lampCanvas.height = th;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return r.width / 100; // 1cqw in CSS px
    }

    function render(now) {
      rafId = null;
      const cqw = syncSize();
      if (!cqw) return;
      ctx.clearRect(0, 0, lampCanvas.width, lampCanvas.height);

      const t = now * 0.001;
      for (const spot of FLAME_SPOTS) {
        let boost = 1;
        if (spot.lampSide && now < growUntil[spot.lampSide]) {
          const p = 1 - Math.max(0, (growUntil[spot.lampSide] - now) / 1700);
          // Smooth realistic single cycle swell up to 1.44x and back to 1.0x
          boost = 1 + 0.44 * Math.sin(Math.pow(p, 0.68) * Math.PI);
        }
        const n1 = Math.sin(t * 7.2 + spot.phase);
        const n2 = Math.sin(t * 13.7 + spot.phase * 1.7);
        const n3 = Math.cos(t * 4.3 + spot.phase * 0.6);
        const swayX = (n1 * 0.5 + n2 * 0.25 + n3 * 0.25) * 0.85;
        const flicker = 1 + (n1 * 0.06 + n2 * 0.045);

        drawOrganicCandleFlame(
          spot.xCqw * cqw,
          spot.yCqw * cqw,
          spot.baseW * cqw,
          spot.baseH * cqw,
          swayX,
          flicker,
          boost,
          t,
          spot.phase
        );
      }

      // Draw gentle rising candle embers from tapped lamps
      for (let i = embers.length - 1; i >= 0; i--) {
        const em = embers[i];
        em.life -= 1;
        if (em.life <= 0) { embers.splice(i, 1); continue; }
        em.phase += 0.16;
        em.xCqw += em.vx + Math.sin(em.phase) * 0.025;
        em.yCqw += em.vy;
        const a = Math.min(1, em.life / 18) * 0.9;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.fillStyle = '#ffe588';
        ctx.beginPath();
        ctx.arc(em.xCqw * cqw, em.yCqw * cqw, em.r * cqw, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (inView && !reducedMotion) rafId = requestAnimationFrame(render);
    }

    function ensureLoop() {
      if (rafId || (!inView && embers.length === 0)) return;
      rafId = requestAnimationFrame(render);
    }

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          inView = Boolean(entries[0] && entries[0].isIntersecting);
          if (inView) ensureLoop();
          else if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
        },
        { rootMargin: '160px 0px' }
      );
      obs.observe(panel4);
    } else {
      inView = true;
      ensureLoop();
    }
  }
  setupMandapLampFire();

  // Disable browser touch/pointer blue focus glow everywhere; enable gold focus indicator only on real keyboard Tab navigation
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') document.documentElement.classList.add('kbd-nav');
  }, { passive: true });
  window.addEventListener('pointerdown', () => {
    document.documentElement.classList.remove('kbd-nav');
  }, { passive: true });

  // Panel 6 Photo Gallery & Countdown Living Atmospheric Ceremony Canvas
  function setupGalleryCountdownAnimations() {
    const panel6 = document.querySelector('.panel-6');
    const canvas = document.getElementById('p6-ceremony-canvas');
    if (!panel6 || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const particles = [];
    const PETAL_PALETTE = ['#e5768b', '#f2a1b2', '#fbeed3', '#f4c45c'];
    for (let i = 0; i < 20; i++) {
      particles.push({
        type: 'petal',
        x: Math.random(),
        y: Math.random() * 0.65,
        vx: (Math.random() - 0.5) * 0.0005,
        vy: 0.00055 + Math.random() * 0.00075,
        size: 3.6 + Math.random() * 3.8,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.04,
        phase: Math.random() * Math.PI * 2,
        color: PETAL_PALETTE[i % PETAL_PALETTE.length]
      });
    }
    for (let i = 0; i < 14; i++) {
      particles.push({
        type: 'mote',
        x: i < 4 ? (i % 2 === 0 ? 0.08 + Math.random() * 0.14 : 0.78 + Math.random() * 0.14) : Math.random(),
        y: i < 4 ? 0.03 + Math.random() * 0.14 : 0.10 + Math.random() * 0.62,
        vy: -(0.00018 + Math.random() * 0.00028),
        size: 1.8 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2
      });
    }
    // 3 distant egrets/birds soaring gently over the sunlit Mandalay hills above the Countdown river
    const birds = [
      { x: 0.18, y: 0.76, speed: 0.00022, flapOff: 0.0, scale: 0.9 },
      { x: 0.23, y: 0.75, speed: 0.00022, flapOff: 1.4, scale: 0.75 },
      { x: 0.72, y: 0.78, speed: -0.00018, flapOff: 2.6, scale: 0.85 }
    ];
    // Gold pagoda sunbeam coordinates atop the Mandalay hills on page-7-bg
    const PAGODA_GLINTS = [
      { x: 0.22, y: 0.818 },
      { x: 0.29, y: 0.795 },
      { x: 0.685, y: 0.764 }
    ];
    const sparks = [];

    const spawnBurst = (nx, ny, count = 10) => {
      for (let i = 0; i < count && sparks.length < 64; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 0.0008 + Math.random() * 0.0024;
        sparks.push({
          x: nx,
          y: ny,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s - 0.0008,
          life: 1.0,
          decay: 0.02 + Math.random() * 0.015,
          size: 2.2 + Math.random() * 3.0,
          color: Math.random() < 0.6 ? '#f3bf55' : '#e6788d'
        });
      }
    };

    window.pulseCountdownSparks = () => {
      if (!inView) return;
      spawnBurst(0.75, 0.685, 5);
    };

    document.querySelectorAll('.gallery-item').forEach((item) => {
      item.addEventListener('click', () => {
        const r = item.getBoundingClientRect();
        const pr = panel6.getBoundingClientRect();
        if (pr.width && pr.height) {
          spawnBurst((r.left + r.width * 0.5 - pr.left) / pr.width, (r.top + r.height * 0.5 - pr.top) / pr.height, 14);
        }
      });
    });

    if (cdRow) {
      cdRow.addEventListener('click', (e) => {
        e.stopPropagation();
        cdRow.classList.remove('is-celebrating');
        void cdRow.offsetWidth;
        cdRow.classList.add('is-celebrating');
        spawnBurst(0.5, 0.685, 18);
        setTimeout(() => cdRow.classList.remove('is-celebrating'), 760);
      });
    }

    let inView = false;
    let rafId = null;

    const syncSize = () => {
      const r = panel6.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(r.width * dpr);
      const th = Math.round(r.height * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      return true;
    };

    const drawFrame = (now) => {
      if (!inView) {
        rafId = null;
        return;
      }
      if (!syncSize()) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      const w = canvas.width;
      const h = canvas.height;
      const sc = w / 460;
      const t = now * 0.001;
      ctx.clearRect(0, 0, w, h);

      // 1. River wave highlights & twinkling water sparkles below Countdown (y=0.86..0.98)
      ctx.save();
      for (let r = 0; r < 10; r++) {
        const rx = ((0.14 + (r * 0.083) + Math.sin(t * 0.9 + r) * 0.025) % 0.9) * w;
        const ry = (0.875 + (r % 5) * 0.021) * h;
        const rw = (14 + (r % 3) * 8) * sc;
        const glow = 0.25 + 0.42 * (0.5 + 0.5 * Math.sin(t * 2.2 + r * 1.1));
        ctx.fillStyle = `rgba(255, 246, 206, ${glow.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rw, 1.5 * sc, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2. Hilltop golden pagoda sunbeam glints
      PAGODA_GLINTS.forEach((pt, idx) => {
        const twinkle = Math.max(0, Math.sin(t * 2.6 + idx * 2.1));
        if (twinkle < 0.15) return;
        const gx = pt.x * w, gy = pt.y * h;
        const rad = (5 + twinkle * 7) * sc;
        ctx.save();
        ctx.globalAlpha = twinkle * 0.72;
        ctx.strokeStyle = '#fff3b8';
        ctx.lineWidth = 1.4 * sc;
        ctx.beginPath();
        ctx.moveTo(gx - rad, gy); ctx.lineTo(gx + rad, gy);
        ctx.moveTo(gx, gy - rad); ctx.lineTo(gx, gy + rad);
        ctx.stroke();
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath();
        ctx.arc(gx, gy, 2.0 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 3. Peaceful riverside birds flying softly over hills
      birds.forEach((b) => {
        b.x += b.speed;
        if (b.speed > 0 && b.x > 0.94) b.x = 0.08;
        if (b.speed < 0 && b.x < 0.08) b.x = 0.92;
        const bx = b.x * w;
        const by = (b.y + Math.sin(t * 1.4 + b.flapOff) * 0.004) * h;
        const wing = Math.sin(t * 5.2 + b.flapOff) * 3.8 * b.scale * sc;
        const span = 6.5 * b.scale * sc;
        ctx.save();
        ctx.strokeStyle = 'rgba(72, 62, 54, 0.56)';
        ctx.lineWidth = 1.35 * sc;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - span, by - wing);
        ctx.quadraticCurveTo(bx - span * 0.45, by - Math.abs(wing) - 1.5 * sc, bx, by);
        ctx.quadraticCurveTo(bx + span * 0.45, by - Math.abs(wing) - 1.5 * sc, bx + span, by - wing);
        ctx.stroke();
        ctx.restore();
      });

      // 4. Floating Lotus Petals & Golden Dust Bokeh across Photo Gallery & Countdown
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.phase += 0.032;
        if (p.type === 'mote') {
          p.y += p.vy;
          if (p.y < 0.02) p.y = 0.72;
          const pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(p.phase * 1.6));
          const px = (p.x + Math.sin(p.phase * 0.7) * 0.012) * w;
          const py = p.y * h;
          const pr = p.size * sc;
          ctx.save();
          const grad = ctx.createRadialGradient(px, py, 0, px, py, pr * 2.2);
          grad.addColorStop(0, `rgba(255, 240, 174, ${(pulse * 0.92).toFixed(2)})`);
          grad.addColorStop(0.5, `rgba(246, 198, 92, ${(pulse * 0.38).toFixed(2)})`);
          grad.addColorStop(1, 'rgba(246, 198, 92, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, pr * 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          p.x += p.vx + Math.sin(p.phase) * 0.00045;
          p.y += p.vy;
          p.rot += p.vRot;
          if (p.y > 0.74) {
            p.y = 0.02;
            p.x = 0.06 + Math.random() * 0.88;
          }
          ctx.save();
          ctx.globalAlpha = 0.74;
          ctx.translate(p.x * w, p.y * h);
          ctx.rotate(p.rot);
          ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.phase)));
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * sc, p.size * 0.58 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 5. Ephemeral Tick & Tap Celebration Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.00004;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x * w, sp.y * h, sp.size * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      canvas.dataset.particlesDrawn = String(particles.length + birds.length + sparks.length);
      rafId = requestAnimationFrame(drawFrame);
    };

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver((entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView && !rafId) rafId = requestAnimationFrame(drawFrame);
      }, { rootMargin: '180px 0px' });
      obs.observe(panel6);
    } else {
      inView = true;
      rafId = requestAnimationFrame(drawFrame);
    }
  }
  setupGalleryCountdownAnimations();

  // Interactive Sangeet terrace lantern spotlight & instrument notes (never pauses videos)
  const panel2El = document.querySelector('.panel-2');
  const p2GlowEl = document.getElementById('p2-glow-overlay');
  if (panel2El) {
    const updateGlow = (clientX, clientY) => {
      if (!p2GlowEl) return;
      const r = panel2El.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const gx = Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100));
      const gy = Math.max(0, Math.min(100, ((clientY - r.top) / r.height) * 100));
      p2GlowEl.style.setProperty('--gx', `${gx.toFixed(1)}%`);
      p2GlowEl.style.setProperty('--gy', `${gy.toFixed(1)}%`);
      panel2El.classList.add('is-lit');
    };
    panel2El.addEventListener('pointermove', (e) => updateGlow(e.clientX, e.clientY));
    panel2El.addEventListener('pointerleave', () => panel2El.classList.remove('is-lit'));
    panel2El.addEventListener('click', (e) => {
      updateGlow(e.clientX, e.clientY);
      if (p2BgLoop) p2BgLoop.ensurePlaying();
      const couplePair = chromaLoopPairs.get('p2-couple-canvas');
      if (couplePair) couplePair.ensurePlaying();
    });
  }

  const getInstrumentNotePoint = (btn, e) => {
    if (e.clientX || e.clientY) return { x: e.clientX, y: e.clientY };
    const r = btn.getBoundingClientRect();
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.45 };
  };

  // ==================== SCROLL REVEAL CHOREOGRAPHY ====================
  const revealTargets = [
    ...document.querySelectorAll('.invite-panel, .p6-countdown-bridge, .p7-header, #countdown-row')
  ];
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && revealTargets.length) {
    document.documentElement.classList.add('has-scroll-reveal');
    if ('IntersectionObserver' in window) {
      const revealObs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            entry.target.classList.add('is-inview');
            revealObs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08 });
      revealTargets.forEach((t) => revealObs.observe(t));
    } else {
      revealTargets.forEach((t) => t.classList.add('is-inview'));
    }
  }

  const spawnInstrumentRipple = (btn, e) => {
    const clip = panel2El ? panel2El.querySelector('.panel-scene-clip') : null;
    if (!clip || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const clipRect = clip.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    const cx = (e.clientX || e.clientY)
      ? e.clientX - clipRect.left
      : btnRect.left + btnRect.width * 0.5 - clipRect.left;
    const cy = (e.clientX || e.clientY)
      ? e.clientY - clipRect.top
      : btnRect.top + btnRect.height * 0.5 - clipRect.top;
    const ring = document.createElement('span');
    ring.className = 'p2-sound-ripple';
    ring.style.left = `${cx}px`;
    ring.style.top = `${cy}px`;
    clip.appendChild(ring);
    const cleanup = () => ring.remove();
    ring.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 950);
  };

  const p2SitarBtn = document.getElementById('p2-sitar-btn');
  if (p2SitarBtn) {
    p2SitarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playSitarPluck();
      spawnInstrumentRipple(p2SitarBtn, e);
      const pt = getInstrumentNotePoint(p2SitarBtn, e);
      spawnMusicNotes(pt.x, pt.y, 8);
    });
  }

  const p2TablaBtn = document.getElementById('p2-tabla-btn');
  if (p2TablaBtn) {
    p2TablaBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playTablaHit();
      spawnInstrumentRipple(p2TablaBtn, e);
      const pt = getInstrumentNotePoint(p2TablaBtn, e);
      spawnMusicNotes(pt.x, pt.y, 8);
    });
  }
})();
