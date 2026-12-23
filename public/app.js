(() => {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // ==================== CEREMONIAL WEDDING SOUND ENGINE ====================
  let audioCtx = null;

  function ensureAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AC();
      } catch {
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => { });
    }
    return audioCtx;
  }

  function playChimeNote(freq, { delay = 0, duration = 0.85, gain = 0.045, type = 'triangle' } = {}) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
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
    filter.frequency.setValueAtTime(2400, t0);
    filter.frequency.exponentialRampToValueAtTime(900, t0 + duration);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(gain, t0 + 0.014);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.28, t0);

    osc.connect(filter);
    harm.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);

    osc.start(t0);
    harm.start(t0);
    osc.stop(t0 + duration + 0.03);
    harm.stop(t0 + duration + 0.03);
  }

  function playLogoChime() {
    [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((freq, i) => {
      playChimeNote(freq, { delay: i * 0.065, duration: 1.05, gain: 0.042 });
    });
  }

  const SITAR_NOTES = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33];
  let sitarStep = 0;

  function playSitarPluck() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const freq = SITAR_NOTES[sitarStep % SITAR_NOTES.length];
    sitarStep += 1;

    const t0 = ctx.currentTime;
    const main = ctx.createOscillator();
    const symp = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const amp = ctx.createGain();
    const sympGain = ctx.createGain();

    main.type = 'sawtooth';
    main.frequency.setValueAtTime(freq * 0.96, t0);
    main.frequency.exponentialRampToValueAtTime(freq, t0 + 0.075);

    symp.type = 'triangle';
    symp.frequency.setValueAtTime(freq * 2, t0);
    sympGain.gain.setValueAtTime(0.24, t0);

    filter.type = 'lowpass';
    filter.Q.setValueAtTime(4.2, t0);
    filter.frequency.setValueAtTime(3600, t0);
    filter.frequency.exponentialRampToValueAtTime(820, t0 + 1.25);

    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.linearRampToValueAtTime(0.055, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);

    main.connect(filter);
    symp.connect(sympGain);
    sympGain.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);

    main.start(t0);
    symp.start(t0);
    main.stop(t0 + 1.38);
    symp.stop(t0 + 1.38);
  }

  let tablaStep = 0;

  function playTablaHit() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const isDha = tablaStep % 2 === 0;
    tablaStep += 1;

    // Crisp dayan drum pitch ring
    const dayan = ctx.createOscillator();
    const dAmp = ctx.createGain();
    dayan.type = 'sine';
    dayan.frequency.setValueAtTime(isDha ? 330 : 370, t0);
    dayan.frequency.exponentialRampToValueAtTime(isDha ? 310 : 352, t0 + 0.24);
    dAmp.gain.setValueAtTime(0.0001, t0);
    dAmp.gain.linearRampToValueAtTime(0.075, t0 + 0.006);
    dAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
    dayan.connect(dAmp);
    dAmp.connect(ctx.destination);
    dayan.start(t0);
    dayan.stop(t0 + 0.36);

    // Warm baya bass membrane bounce on alternating strokes
    if (isDha) {
      const baya = ctx.createOscillator();
      const bAmp = ctx.createGain();
      baya.type = 'sine';
      baya.frequency.setValueAtTime(162, t0);
      baya.frequency.exponentialRampToValueAtTime(78, t0 + 0.22);
      bAmp.gain.setValueAtTime(0.0001, t0);
      bAmp.gain.linearRampToValueAtTime(0.095, t0 + 0.008);
      bAmp.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
      baya.connect(bAmp);
      bAmp.connect(ctx.destination);
      baya.start(t0);
      baya.stop(t0 + 0.34);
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
      if (typeof celebrateCenter === 'function') celebrateCenter('lotus');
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
      if (typeof celebrateCenter === 'function') celebrateCenter('rose');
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

  function renderCountdown(sec) {
    if (!cdDays || !cdHours || !cdMinutes || !cdSeconds) return;
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    cdDays.textContent = pad2(d);
    cdHours.textContent = pad2(h);
    cdMinutes.textContent = pad2(m);
    cdSeconds.textContent = pad2(s);
  }

  function startCountdown() {
    renderCountdown(remainingSeconds);
    setInterval(() => {
      remainingSeconds = Math.max(0, remainingSeconds - 1);
      renderCountdown(remainingSeconds);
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
      if (uv.x > 0.91 && uv.y > 0.86) return vec4(0.0);
      float maxRG = max(c.r, c.g);
      float screenScore = c.b - maxRG * 1.40;
      float edgeFeather = smoothstep(0.0, 0.012, uv.x) * smoothstep(1.0, 0.988, uv.x) * smoothstep(0.996, 0.97, uv.y);
      float alpha = (1.0 - smoothstep(0.20, 0.46, screenScore)) * edgeFeather;
      if (alpha < 0.02) return vec4(0.0);

      float lowTeal = 1.0 - smoothstep(0.16, 0.30, c.g);
      float edgeMask = max(1.0 - smoothstep(0.60, 0.98, alpha), smoothstep(0.10, 0.28, screenScore) * lowTeal);
      float spill = max(0.0, c.b - maxRG * 1.05) * edgeMask;
      vec3 clean = vec3(c.r + spill * 0.08, c.g + spill * 0.22, c.b - spill * 0.95);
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
      const cutX = Math.floor(w * 0.91);
      const cutY = Math.floor(h * 0.86);
      for (let i = 0; i < d.length; i += 4) {
        const pxIdx = i >> 2;
        const x = pxIdx % w;
        const y = (pxIdx / w) | 0;
        if (x > cutX && y > cutY) { d[i + 3] = 0; continue; }
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const maxRG = r > g ? r : g;
        const score = (b - maxRG * 1.40) / 255;
        if (score >= 0.46) {
          d[i + 3] = 0;
        } else if (score > 0.20) {
          const alpha = 1 - (score - 0.20) / 0.26;
          d[i + 3] = Math.round(255 * alpha);
          const spill = Math.max(0, b - maxRG * 1.05) * (1 - alpha);
          d[i + 2] = Math.max(0, Math.round(b - spill * 0.95));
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

  // ==================== TOAST & INTERACTIVE PETAL STAGE ====================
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
  const particles = [];
  const rings = [];
  let animRunning = false;

  const THEMES = {
    lotus: ['#f59db6', '#fbc2d3', '#e87898', '#e5c176'],
    marigold: ['#f5b428', '#ffcf48', '#e8931a', '#fbd864'],
    rose: ['#c93b50', '#e86f86', '#f2a2b6', '#d8a45a'],
    lantern: ['#ffd670', '#ffab40', '#ffe9a6', '#f5b44e'],
    peacock: ['#2d8a8a', '#cfa44e', '#4ab3a3', '#235e9c'],
    music: ['#ffe084', '#ffc145', '#fff2ba', '#e5a93c']
  };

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

    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      r.radius += r.speed;
      r.life -= 1;
      if (r.life <= 0) {
        rings.splice(i, 1);
        continue;
      }
      pCtx.save();
      pCtx.globalAlpha = (r.life / r.maxLife) * 0.48;
      pCtx.strokeStyle = r.color;
      pCtx.lineWidth = 1.6;
      pCtx.beginPath();
      pCtx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      pCtx.stroke();
      pCtx.restore();
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx + Math.sin(p.phase) * 0.45;
      p.y += p.vy;
      p.vy += p.gravity;
      p.rot += p.vRot;
      p.phase += 0.06;
      p.life -= 1;
      if (p.life <= 0 || p.y > petalCanvas.height + 30) {
        particles.splice(i, 1);
        continue;
      }
      const alpha = Math.min(1, p.life / 24);
      pCtx.save();
      pCtx.globalAlpha = alpha;
      pCtx.translate(p.x, p.y);
      pCtx.rotate(p.rot);
      pCtx.fillStyle = p.color;
      if (p.isNote) {
        pCtx.font = `${Math.round(p.size * 2.3)}px Georgia, serif`;
        pCtx.textAlign = 'center';
        pCtx.textBaseline = 'middle';
        pCtx.fillText(p.noteChar, 0, 0);
      } else {
        pCtx.beginPath();
        if (p.isSpark) {
          pCtx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
        } else {
          pCtx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
        }
        pCtx.fill();
      }
      pCtx.restore();
    }
    if (particles.length > 0 || rings.length > 0) {
      requestAnimationFrame(renderParticles);
    } else {
      animRunning = false;
    }
  }

  function spawnPetals(x, y, theme = 'lotus', count = 18) {
    if (!pCtx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const palette = THEMES[theme] || THEMES.lotus;
    const isSparkTheme = theme === 'lantern' || theme === 'peacock';
    const isMusicTheme = theme === 'music';
    rings.push({ x, y, radius: 4, speed: 1.5, life: 28, maxLife: 28, color: palette[0] });
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
      const speed = 1.4 + Math.random() * 3.2;
      particles.push({
        x,
        y,
        vx: isMusicTheme ? (Math.random() - 0.5) * 1.4 : Math.cos(angle) * speed,
        vy: isMusicTheme ? -(1.4 + Math.random() * 1.8) : Math.sin(angle) * speed - (isSparkTheme ? 2.2 : 1.4),
        gravity: isMusicTheme ? -0.015 : (isSparkTheme ? 0.025 : 0.075),
        size: isSparkTheme ? 3 + Math.random() * 3.5 : 5 + Math.random() * 5,
        rot: isMusicTheme ? (Math.random() - 0.5) * 0.35 : Math.random() * Math.PI * 2,
        vRot: isMusicTheme ? (Math.random() - 0.5) * 0.02 : (Math.random() - 0.5) * 0.14,
        phase: Math.random() * Math.PI * 2,
        life: 65 + Math.floor(Math.random() * 40),
        color: palette[i % palette.length],
        isSpark: isSparkTheme,
        isNote: isMusicTheme,
        noteChar: i % 2 === 0 ? '\u266A' : '\u266B'
      });
    }
    if (!animRunning) {
      animRunning = true;
      requestAnimationFrame(renderParticles);
    }
  }

  function celebrateCenter(theme = 'rose') {
    spawnPetals(window.innerWidth * 0.5, window.innerHeight * 0.42, theme, 26);
  }

  // Logo shine + ceremonial sound trigger on Panel 1 monogram & couple name
  const monogramWrap = document.getElementById('p1-monogram-wrap');
  const coupleNameEl = document.querySelector('.p1-couple-name');
  const triggerMonogramShine = () => {
    playLogoChime();
    if (!monogramWrap) return;
    monogramWrap.classList.remove('is-gleaming');
    void monogramWrap.offsetWidth;
    monogramWrap.classList.add('is-gleaming');
  };
  if (monogramWrap) {
    monogramWrap.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerMonogramShine();
      spawnPetals(e.clientX, e.clientY, 'lotus', 24);
    });
    monogramWrap.addEventListener('mouseenter', () => {
      if (audioCtx && audioCtx.state === 'running') playLogoChime();
    });
  }
  if (coupleNameEl) {
    coupleNameEl.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerMonogramShine();
      spawnPetals(e.clientX, e.clientY, 'lotus', 22);
    });
  }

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
    [255, 204, 0],
    [250, 176, 5],
    [255, 222, 34],
    [242, 154, 15]
  ];

  function renderHaldiSmoke() {
    if (!sCtx || !smokeCanvas) {
      smokeAnimId = null;
      return;
    }
    syncSmokeCanvasSize();
    const w = smokeCanvas.width;
    const h = smokeCanvas.height;
    sCtx.clearRect(0, 0, w, h);

    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const p = smokePuffs[i];
      if (p.delay > 0) {
        p.delay -= 1;
        continue;
      }
      p.age += 1;
      if (p.age >= p.maxAge) {
        smokePuffs.splice(i, 1);
        continue;
      }
      const prog = p.age / p.maxAge;
      p.x += p.vx + Math.sin(p.age * 0.065 + p.phase) * p.sway;
      p.y += p.vy * (1 - prog * 0.45);
      p.radius += p.grow * (1 - prog * 0.35);

      const fadeIn = Math.min(1, p.age / 7);
      const fadeOut = Math.pow(1 - prog, 1.15);
      const alpha = p.peakAlpha * fadeIn * fadeOut;

      const px = p.x * w;
      const py = p.y * h;
      const pr = p.radius * (w / 460);
      const [r, g, b] = p.rgb;

      if (p.isMote) {
        sCtx.save();
        sCtx.globalAlpha = alpha;
        sCtx.fillStyle = `rgb(${r},${g},${b})`;
        sCtx.beginPath();
        sCtx.arc(px, py, pr, 0, Math.PI * 2);
        sCtx.fill();
        sCtx.restore();
      } else {
        const grad = sCtx.createRadialGradient(px, py, pr * 0.05, px, py, pr);
        grad.addColorStop(0, `rgba(${r},${g},${b},${alpha.toFixed(3)})`);
        grad.addColorStop(0.42, `rgba(${r},${g},${b},${(alpha * 0.72).toFixed(3)})`);
        grad.addColorStop(0.75, `rgba(${r},${g},${b},${(alpha * 0.28).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        sCtx.fillStyle = grad;
        sCtx.beginPath();
        sCtx.arc(px, py, pr, 0, Math.PI * 2);
        sCtx.fill();
      }
    }

    if (smokePuffs.length > 0) {
      smokeAnimId = requestAnimationFrame(renderHaldiSmoke);
    } else {
      smokeAnimId = null;
    }
  }

  function spawnHaldiFenceSmoke() {
    if (!sCtx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    syncSmokeCanvasSize();
    // Vent locations along the sandstone courtyard fences (left, middle-left, middle, middle-right, right)
    const vents = [0.16, 0.34, 0.51, 0.67, 0.83];
    vents.forEach((vxPos, vIdx) => {
      for (let j = 0; j < 11; j++) {
        smokePuffs.push({
          x: vxPos + (Math.random() - 0.5) * 0.08,
          y: 0.832 + Math.random() * 0.018,
          vx: (Math.random() - 0.5) * 0.0018,
          vy: -(0.0046 + Math.random() * 0.0028),
          sway: 0.0010 + Math.random() * 0.0008,
          phase: Math.random() * Math.PI * 2,
          radius: 26 + Math.random() * 18,
          grow: 1.15 + Math.random() * 0.7,
          peakAlpha: 0.58 + Math.random() * 0.16,
          age: 0,
          maxAge: 88 + Math.floor(Math.random() * 34),
          delay: (vIdx % 3) * 2 + j * 2,
          rgb: HALDI_SMOKE_COLORS[(vIdx + j) % HALDI_SMOKE_COLORS.length],
          isMote: false
        });
      }
      for (let m = 0; m < 6; m++) {
        smokePuffs.push({
          x: vxPos + (Math.random() - 0.5) * 0.09,
          y: 0.828,
          vx: (Math.random() - 0.5) * 0.0025,
          vy: -(0.0048 + Math.random() * 0.0025),
          sway: 0.0012,
          phase: Math.random() * Math.PI * 2,
          radius: 2.2 + Math.random() * 2,
          grow: 0.01,
          peakAlpha: 0.85,
          age: 0,
          maxAge: 70 + Math.floor(Math.random() * 26),
          delay: vIdx + m * 2,
          rgb: [255, 214, 18],
          isMote: true
        });
      }
    });
    if (!smokeAnimId) {
      smokeAnimId = requestAnimationFrame(renderHaldiSmoke);
    }
  }

  document.querySelectorAll('.p3-bowl-hotspot').forEach((bowlBtn) => {
    bowlBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      spawnHaldiFenceSmoke();
      showToast('Haldi color smoke celebration!');
    });
  });

  // Panel 4 Wedding Mandap continuous Pushpa Varsha flower shower (+ surge on tap)
  const p4FlowerCanvas = document.getElementById('p4-flower-canvas');
  const p4Ctx = p4FlowerCanvas ? p4FlowerCanvas.getContext('2d') : null;
  const mandapPetals = [];
  let p4ShowerInView = false;
  let p4ShowerAnim = null;

  const MANDAP_PETAL_COLORS = [
    '#d94f64', '#eb758b', '#f6afc0', '#f7f1de', '#f2ae30', '#e5882a'
  ];

  function createMandapPetal(fromTop = true, burstOrigin = null) {
    const isBurst = !!burstOrigin;
    const x = isBurst
      ? burstOrigin.x + (Math.random() - 0.5) * 0.24
      : (Math.random() < 0.68 ? 0.22 + Math.random() * 0.56 : 0.06 + Math.random() * 0.88);
    const y = isBurst
      ? burstOrigin.y + (Math.random() - 0.5) * 0.08
      : (fromTop ? (Math.random() < 0.6 ? 0.60 + Math.random() * 0.08 : 0.02 + Math.random() * 0.14) : 0.05 + Math.random() * 0.88);
    return {
      x,
      y,
      vx: isBurst ? (Math.random() - 0.5) * 0.0028 : (Math.random() - 0.5) * 0.0009,
      vy: isBurst ? 0.0018 + Math.random() * 0.0024 : 0.0012 + Math.random() * 0.0015,
      size: 4 + Math.random() * 4.5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.08,
      flip: Math.random() * Math.PI * 2,
      vFlip: 0.05 + Math.random() * 0.06,
      swayAmp: 0.0006 + Math.random() * 0.0007,
      phase: Math.random() * Math.PI * 2,
      color: MANDAP_PETAL_COLORS[Math.floor(Math.random() * MANDAP_PETAL_COLORS.length)],
      isBurst,
      life: isBurst ? 115 + Math.floor(Math.random() * 45) : 9999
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

      let ambientCount = 0;
      for (let i = mandapPetals.length - 1; i >= 0; i--) {
        const p = mandapPetals[i];
        p.phase += 0.045;
        p.flip += p.vFlip;
        p.rot += p.vRot;
        p.x += p.vx + Math.sin(p.phase) * p.swayAmp;
        p.y += p.vy;
        if (p.isBurst) p.life -= 1;

        if (p.y > 0.96 || p.life <= 0) {
          if (p.isBurst) {
            mandapPetals.splice(i, 1);
            continue;
          } else {
            Object.assign(p, createMandapPetal(true));
          }
        }
        if (!p.isBurst) ambientCount += 1;

        const fadeBottom = p.y > 0.88 ? Math.max(0, (0.96 - p.y) / 0.08) : 1;
        const fadeBurst = p.isBurst && p.life < 22 ? p.life / 22 : 1;
        const alpha = 0.86 * fadeBottom * fadeBurst;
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
      while (ambientCount < 42) {
        mandapPetals.push(createMandapPetal(true));
        ambientCount += 1;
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

    if (p4El) {
      p4El.addEventListener('click', (e) => {
        const r = p4FlowerCanvas.getBoundingClientRect();
        const origin = {
          x: Math.max(0.18, Math.min(0.82, (e.clientX - r.left) / Math.max(1, r.width))),
          y: Math.max(0.10, Math.min(0.75, (e.clientY - r.top) / Math.max(1, r.height)))
        };
        for (let i = 0; i < 36; i++) {
          mandapPetals.push(createMandapPetal(false, origin));
        }
      });
    }
  }

  // Tap interactions across all panels + interactive props
  const panelThemes = [
    { sel: '.panel-1', theme: 'lotus', msg: null },
    { sel: '.panel-3', theme: 'marigold', msg: 'Haldi blessings showered!' },
    { sel: '.panel-4', theme: 'rose', msg: 'Pushpa Varsha flower shower!' },
    { sel: '.panel-6', theme: 'lotus', msg: null }
  ];
  panelThemes.forEach(({ sel, theme, msg }) => {
    const el = document.querySelector(sel);
    if (!el) return;
    el.addEventListener('click', (e) => {
      spawnPetals(e.clientX, e.clientY, theme, 20);
      if (msg) showToast(msg);
    });
  });

  // Haldi courtyard gust when tapping tree, umbrella, or Haldi chairs
  const p3TreeEl = document.querySelector('.p3-tree');
  const p3UmbrellaEl = document.querySelector('.p3-umbrella-wrap');
  const p3ChairRightEl = document.querySelector('.p3-chair-right');
  const triggerHaldiGust = (e) => {
    e.stopPropagation();
    spawnPetals(e.clientX, e.clientY, 'marigold', 26);
    showToast('Marigold breeze & Haldi blessings!');
    [p3TreeEl, p3UmbrellaEl].forEach((node) => {
      if (!node) return;
      node.classList.add('is-gusting');
      clearTimeout(node._gustTimer);
      node._gustTimer = setTimeout(() => node.classList.remove('is-gusting'), 1800);
    });
  };
  [p3TreeEl, p3UmbrellaEl, p3ChairRightEl].forEach((node) => {
    if (node) node.addEventListener('click', triggerHaldiGust);
  });

  // Interactive Sangeet terrace lantern spotlight & sparks (never pauses videos)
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
      spawnPetals(e.clientX, e.clientY, 'lantern', 22);
      if (p2BgLoop) p2BgLoop.ensurePlaying();
      const couplePair = chromaLoopPairs.get('p2-couple-canvas');
      if (couplePair) couplePair.ensurePlaying();
    });
  }

  const p2SitarBtn = document.getElementById('p2-sitar-btn');
  if (p2SitarBtn) {
    p2SitarBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playSitarPluck();
      spawnPetals(e.clientX, e.clientY, 'music', 8);
    });
  }

  const p2TablaBtn = document.getElementById('p2-tabla-btn');
  if (p2TablaBtn) {
    p2TablaBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playTablaHit();
      spawnPetals(e.clientX, e.clientY, 'music', 8);
    });
  }

  // Interactive peacocks & sailing boats
  document.querySelectorAll('.p1-peacock-canvas, .p5-peacock-canvas').forEach((pc) => {
    pc.addEventListener('click', (e) => {
      e.stopPropagation();
      spawnPetals(e.clientX, e.clientY, 'peacock', 24);
    });
  });

  document.querySelectorAll('.p1-boat, .p4-boat, .p6-boat, .p7-boat').forEach((boat) => {
    boat.addEventListener('click', (e) => {
      e.stopPropagation();
      spawnPetals(e.clientX, e.clientY, 'lotus', 16);
    });
  });

  const cdCelebrate = (e) => {
    spawnPetals(e.clientX || window.innerWidth * 0.5, e.clientY || window.innerHeight * 0.5, 'lantern', 16);
  };
  if (cdRow) {
    cdRow.addEventListener('click', cdCelebrate);
  }
})();
