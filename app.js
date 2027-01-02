'use strict';

(() => {
  const Engine = globalThis.BounceGridEngine;
  const AudioFx = globalThis.BounceGridAudio;
  const el = id => document.getElementById(id);

  const STORAGE = {
    lang: 'bounce-grid.language',
    theme: 'bounce-grid.theme',
    muted: 'bounce-grid.muted',
    bestEndless: 'bounce-grid.best.endless',
    bestDailyPrefix: 'bounce-grid.best.daily.',
    recent: 'bounce-grid.recent'
  };

  const language = el('language');
  const dialog = document.querySelector('dialog');
  const toast = el('toast');
  let toastTimer = 0;

  function showToast(message, durationMs = 1800) {
    if (!toast) return;
    clearTimeout(toastTimer);
    toast.textContent = String(message ?? '');
    if (typeof toast.showPopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      try { toast.showPopover(); } catch {}
    }
    toast.classList.add('show');
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      if (typeof toast.hidePopover === 'function') {
        try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
      }
    }, durationMs);
  }

  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(STORAGE.lang)); } catch {}
  el('version').textContent = RELEASE;
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    language.add(new Option(text.name, code));
  }

  function currentT() {
    const code = choice || detectLanguage(navigator.languages, navigator.language);
    return { code, t: messages[code] || messages.en };
  }
  function readStore(key, fallback = '') {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; }
  }
  function writeStore(key, val) { try { localStorage.setItem(key, String(val)); } catch {} }

  let theme = readStore(STORAGE.theme, 'geo') === 'lcd' ? 'lcd' : 'geo';
  let muted = readStore(STORAGE.muted, '0') === '1';
  AudioFx.setMuted(muted);

  function getBest(mode, seed) {
    const key = mode === 'daily' ? STORAGE.bestDailyPrefix + seed : STORAGE.bestEndless;
    return Math.max(0, parseInt(readStore(key, '0'), 10) || 0);
  }
  function saveBest(mode, seed, score) {
    if (score > getBest(mode, seed)) {
      const key = mode === 'daily' ? STORAGE.bestDailyPrefix + seed : STORAGE.bestEndless;
      writeStore(key, score);
      return true;
    }
    return false;
  }
  function getRecentRuns() {
    try { const arr = JSON.parse(readStore(STORAGE.recent, '[]')); return Array.isArray(arr) ? arr.slice(0, 5) : []; } catch { return []; }
  }
  function logRun(entry) {
    const list = getRecentRuns();
    list.unshift(entry);
    try { localStorage.setItem(STORAGE.recent, JSON.stringify(list.slice(0, 5))); } catch {}
  }

  const urlParams = new URLSearchParams(location.search);
  const rawMode = urlParams.get('mode');
  const paramMode = rawMode === 'daily' ? 'daily' : (rawMode === 'endless' ? 'endless' : '');
  const paramSeed = urlParams.get('seed') || '';
  const paramTarget = Math.max(0, parseInt(urlParams.get('target') || '0', 10) || 0);

  let state = Engine.createInitialState({
    mode: paramMode || (paramSeed ? 'daily' : 'endless'),
    seed: paramSeed || undefined,
    targetScore: paramTarget
  });
  let isNewBest = false;
  const keysHeld = { left: false, right: false };

  globalThis.webAppCanReload = () => state.status === 'idle' || state.status === 'gameover';

  function applyTheme() {
    document.body.dataset.theme = theme;
    el('themeToggle').textContent = theme === 'lcd' ? 'LCD' : 'GEO';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme === 'lcd' ? '#d9dfc9' : '#f5f3ec');
  }
  function applyMuteUI() {
    el('muteBtn').setAttribute('aria-pressed', String(muted));
    el('iconSoundOn').hidden = muted;
    el('iconSoundOff').hidden = !muted;
  }

  function renderRecentRuns() {
    const { t } = currentT();
    const listEl = el('recentList');
    const emptyEl = el('recentEmpty');
    const runs = getRecentRuns();
    listEl.textContent = '';
    emptyEl.hidden = runs.length > 0;
    for (const r of runs) {
      const li = document.createElement('li');
      const left = document.createElement('span');
      left.className = 'recent-tag';
      left.textContent = r.mode === 'daily' ? t.daily : t.endless;
      const right = document.createElement('strong');
      right.className = 'num';
      right.dir = 'ltr';
      right.textContent = `${r.score} · S${r.stage}`;
      li.append(left, right);
      listEl.append(li);
    }
  }

  function syncUI() {
    const { t } = currentT();
    const best = Math.max(state.score, getBest(state.mode, state.seed));

    el('scoreVal').textContent = String(state.score);
    el('bestVal').textContent = String(best);
    el('stageVal').textContent = String(state.stage);
    el('livesVal').textContent = String(state.lives);

    el('mScoreVal').textContent = String(state.score);
    el('mStageVal').textContent = String(state.stage);
    el('mLivesVal').textContent = String(state.lives);

    el('modeEndless').classList.toggle('active', state.mode === 'endless');
    el('modeEndless').setAttribute('aria-pressed', String(state.mode === 'endless'));
    el('modeDaily').classList.toggle('active', state.mode === 'daily');
    el('modeDaily').setAttribute('aria-pressed', String(state.mode === 'daily'));
    el('idleModeTag').textContent = state.mode === 'daily' ? `${t.daily} · ${state.seed}` : t.endless;
    el('seedTag').textContent = state.seed;

    const banner = el('challengeBanner');
    if (state.targetScore > 0) {
      banner.hidden = false;
      el('challengeTargetVal').textContent = String(state.targetScore);
    } else {
      banner.hidden = true;
    }

    const pauseDisabled = state.status === 'idle' || state.status === 'gameover' || state.status === 'countdown';
    el('pauseBtn').disabled = pauseDisabled;
    el('pauseBtn').textContent = state.status === 'paused' ? t.resume : t.pause;
    el('mPauseBtn').disabled = pauseDisabled;

    el('stageOverlay').hidden = state.status === 'playing';
    el('panelIdle').hidden = state.status !== 'idle';
    el('panelPaused').hidden = state.status !== 'paused';
    el('panelCountdown').hidden = state.status !== 'countdown';
    el('panelGameOver').hidden = state.status !== 'gameover';

    if (state.status === 'countdown') {
      el('countdownVal').textContent = String(Math.max(1, Math.ceil(state.countdown / 0.45)));
    }
    if (state.status === 'gameover') {
      el('newBestBadge').hidden = !isNewBest;
      el('finalScoreVal').textContent = String(state.score);
      el('finalStageVal').textContent = String(state.stage);
      el('finalBrokenVal').textContent = String(state.broken);
      el('finalComboVal').textContent = `×${Math.max(1, state.maxCombo)}`;
      const out = el('targetOutcome');
      if (state.targetScore > 0) {
        out.hidden = false;
        out.textContent = state.score >= state.targetScore ? (t.targetBeaten || 'Target beaten!') : (t.targetMissed || 'Below target — try again');
      } else {
        out.hidden = true;
      }
    }
  }

  function translate() {
    const { code, t } = currentT();
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = t.appTitle || 'Bounce Grid';
    language.options[0].textContent = t.auto;
    language.value = choice || 'auto';
    for (const id of ['language', 'help', 'close']) {
      if (el(id) && t[id]) el(id).setAttribute('aria-label', t[id]);
    }
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (t[key] !== undefined) node.textContent = t[key];
    }
    const moreApps = el('moreApps');
    if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'bounce-grid', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    renderRecentRuns();
    syncUI();
  }

  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(STORAGE.lang, choice);
      else localStorage.removeItem(STORAGE.lang);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  function updateMoveDir() { state.moveDir = (keysHeld.right ? 1 : 0) - (keysHeld.left ? 1 : 0); }

  function handleStart(modeOverride = null) {
    const mode = modeOverride || state.mode;
    const seed = mode === 'daily' ? (paramSeed || Engine.todaySeed()) : undefined;
    isNewBest = false;
    state = Engine.startRun(state, { mode, seed, targetScore: mode === 'daily' ? paramTarget : 0 });
    updateMoveDir();
    syncUI();
  }

  function handleModeSwitch(newMode) {
    isNewBest = false;
    state = Engine.createInitialState({
      mode: newMode,
      seed: newMode === 'daily' ? (paramSeed || Engine.todaySeed()) : undefined,
      targetScore: newMode === 'daily' ? paramTarget : 0
    });
    syncUI();
  }

  function handlePauseToggle() {
    if (state.status === 'playing') { Engine.pauseGame(state); syncUI(); }
    else if (state.status === 'paused') { Engine.resumeGame(state, true); AudioFx.countdown(3); syncUI(); }
  }

  function onGameOver() {
    isNewBest = saveBest(state.mode, state.seed, state.score);
    logRun({ mode: state.mode, score: state.score, stage: state.stage, seed: state.seed });
    renderRecentRuns();
    syncUI();
  }

  async function handleShare() {
    const { t } = currentT();
    const displayScore = state.score > 0 ? state.score : getBest(state.mode, state.seed);
    let url = '';
    if (/^https?:$/.test(location.protocol)) {
      const u = new URL(location.origin + location.pathname);
      u.searchParams.set('mode', state.mode);
      u.searchParams.set('seed', state.seed);
      if (displayScore > 0) u.searchParams.set('target', String(displayScore));
      url = u.toString();
    }
    const title = t.appTitle || 'Bounce Grid';
    const text = displayScore > 0
      ? `${title} (${state.mode === 'daily' ? t.daily : t.endless}) — ${t.score}: ${displayScore} · S${state.stage}`
      : `${title} — ${t.tagline}`;
    const summary = url ? `${text}\n${url}` : text;
    if (typeof navigator.share === 'function') {
      try { await navigator.share(url ? { title, text, url } : { title, text }); return; } catch (err) { if (err?.name === 'AbortError') return; }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { await navigator.clipboard.writeText(summary); showToast(t.shareCopied); return; } catch {}
    }
    try {
      const area = document.createElement('textarea');
      area.value = summary;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      showToast(ok ? t.shareCopied : t.shareFailed);
    } catch { showToast(t.shareFailed); }
  }

  el('help').onclick = () => { if (state.status === 'playing') { Engine.pauseGame(state); syncUI(); } dialog.showModal(); };
  el('themeToggle').onclick = () => { theme = theme === 'geo' ? 'lcd' : 'geo'; writeStore(STORAGE.theme, theme); applyTheme(); };
  el('muteBtn').onclick = () => { muted = !muted; AudioFx.setMuted(muted); writeStore(STORAGE.muted, muted ? '1' : '0'); applyMuteUI(); };
  el('startBtn').onclick = () => handleStart();
  el('retryBtn').onclick = () => handleStart();
  el('resumeBtn').onclick = () => handlePauseToggle();
  el('overlayRestartBtn').onclick = () => handleStart();
  el('pauseBtn').onclick = () => handlePauseToggle();
  el('mPauseBtn').onclick = () => handlePauseToggle();
  el('restartBtn').onclick = () => handleStart();
  el('modeEndless').onclick = () => handleModeSwitch('endless');
  el('modeDaily').onclick = () => handleModeSwitch('daily');
  el('share').onclick = () => handleShare();
  el('overlayShareBtn').onclick = () => handleShare();

  const bindHold = (btn, side) => {
    btn.addEventListener('pointerdown', e => { e.preventDefault(); keysHeld[side] = true; updateMoveDir(); });
    const release = () => { keysHeld[side] = false; updateMoveDir(); };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
  };
  bindHold(el('btnLeft'), 'left');
  bindHold(el('btnRight'), 'right');

  const canvas = el('court');
  let dragging = false;
  function moveToClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const norm = (clientX - rect.left) / rect.width;
    const halfW = state.paddleW / 2;
    state.paddleX = Math.max(halfW + 6, Math.min(Engine.W - halfW - 6, norm * Engine.W));
  }
  canvas.addEventListener('pointerdown', e => {
    if (state.status !== 'playing') return;
    dragging = true;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    moveToClientX(e.clientX);
  });
  canvas.addEventListener('pointermove', e => {
    if (!dragging || state.status !== 'playing') return;
    moveToClientX(e.clientX);
  });
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });

  window.addEventListener('keydown', e => {
    if (dialog.open) return;
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); keysHeld.left = true; updateMoveDir(); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); keysHeld.right = true; updateMoveDir(); }
    else if (e.key === ' ' || e.key === 'Enter') {
      if (state.status === 'idle' || state.status === 'gameover') { e.preventDefault(); handleStart(); }
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (state.status === 'playing' || state.status === 'paused') { e.preventDefault(); handlePauseToggle(); }
    } else if (e.key === 'm' || e.key === 'M') { el('muteBtn').click(); }
  });
  window.addEventListener('keyup', e => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keysHeld.left = false; updateMoveDir(); }
    else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keysHeld.right = false; updateMoveDir(); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.status === 'playing') { Engine.pauseGame(state); keysHeld.left = keysHeld.right = false; syncUI(); }
  });
  window.addEventListener('blur', () => {
    if (state.status === 'playing') { Engine.pauseGame(state); keysHeld.left = keysHeld.right = false; syncUI(); }
  });

  const ctx = canvas.getContext('2d');
  function getPalette() {
    if (theme === 'lcd') {
      return { bg: '#b4c096', grid: 'rgba(30,39,27,0.08)', std: '#2c3927', armor: '#1e271b', blast: '#1e271b', inner: '#b4c096', paddle: '#1e271b', ball: '#1e271b', pierce: '#1e271b', perkBg: '#1e271b', perkTxt: '#b4c096' };
    }
    return { bg: '#1c2023', grid: null, std: '#d9534f', armor: '#d99b26', blast: '#5c7fa3', inner: '#1c2023', paddle: '#49a078', ball: '#f5f3ec', pierce: '#e7c986', perkBg: '#f5f3ec', perkTxt: '#1c2023' };
  }

  function render() {
    const pal = getPalette();
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, Engine.W, Engine.H);

    if (pal.grid) {
      ctx.fillStyle = pal.grid;
      for (let gx = 6; gx < Engine.W - 6; gx += 12) {
        for (let gy = 6; gy < Engine.H - 6; gy += 12) ctx.fillRect(gx, gy, 9, 9);
      }
    }

    // Bricks
    for (const b of state.bricks) {
      ctx.fillStyle = b.type === 'armor' ? pal.armor : (b.type === 'blast' ? pal.blast : pal.std);
      ctx.fillRect(b.x, b.y, b.w, b.h);
      if (b.type === 'armor' && b.hp > 1) {
        ctx.strokeStyle = pal.inner;
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
      } else if (b.type === 'blast') {
        ctx.strokeStyle = pal.inner;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w / 2 - 5, b.y + b.h / 2);
        ctx.lineTo(b.x + b.w / 2 + 5, b.y + b.h / 2);
        ctx.moveTo(b.x + b.w / 2, b.y + b.h / 2 - 4);
        ctx.lineTo(b.x + b.w / 2, b.y + b.h / 2 + 4);
        ctx.stroke();
      }
    }

    // Falling perks
    for (const p of state.perks) {
      ctx.fillStyle = pal.perkBg;
      ctx.fillRect(p.x - 11, p.y - 11, 22, 22);
      ctx.fillStyle = pal.perkTxt;
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.type, p.x, p.y + 1);
    }

    // Paddle
    ctx.fillStyle = pal.paddle;
    ctx.fillRect(state.paddleX - state.paddleW / 2, Engine.PADDLE_Y, state.paddleW, Engine.PADDLE_H);

    // Balls
    ctx.fillStyle = state.pierceTimer > 0 ? pal.pierce : pal.ball;
    for (const ball of state.balls) {
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, Engine.BALL_R, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  let lastTime = performance.now();
  let accumulator = 0;
  let lastUiSync = 0;

  function frame(now) {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    accumulator += rawDt;

    let changed = false;
    while (accumulator >= Engine.FIXED_DT) {
      const prevStatus = state.status;
      Engine.stepFixed(state, Engine.FIXED_DT);
      accumulator -= Engine.FIXED_DT;
      for (const ev of state.events) {
        if (ev.type === 'wall') AudioFx.wall();
        else if (ev.type === 'paddle') AudioFx.paddle();
        else if (ev.type === 'armor') AudioFx.armor();
        else if (ev.type === 'brick') AudioFx.brick(ev.combo);
        else if (ev.type === 'blast') AudioFx.blast();
        else if (ev.type === 'perk') AudioFx.perk();
        else if (ev.type === 'stage') AudioFx.stage();
        else if (ev.type === 'miss') AudioFx.miss();
        else if (ev.type === 'countdown') AudioFx.countdown(ev.beat);
        else if (ev.type === 'gameover') { AudioFx.miss(); onGameOver(); }
      }
      if (state.status !== prevStatus) changed = true;
    }

    render();
    if (changed || (state.status === 'playing' && now - lastUiSync >= 90) || state.status === 'countdown') {
      syncUI();
      lastUiSync = now;
    }
    requestAnimationFrame(frame);
  }

  applyTheme();
  applyMuteUI();
  translate();
  requestAnimationFrame(frame);
})();

;(function () {
  const fsBtn = document.getElementById('fullscreenBtn');
  const fsExitBtn = document.getElementById('fsExitBtn');
  const fsTarget = document.querySelector('.play-col, .stage-col, main');
  if (!fsBtn || !fsTarget) return;
  if (!document.fullscreenEnabled) {
    fsBtn.hidden = true;
    return;
  }
  function toggleFs() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(function () {});
    } else {
      fsTarget.requestFullscreen().catch(function () {});
    }
  }
  function syncFs() {
    const isFs = !!document.fullscreenElement;
    if (fsExitBtn) fsExitBtn.hidden = !isFs;
  }
  fsBtn.addEventListener('click', toggleFs);
  if (fsExitBtn) fsExitBtn.addEventListener('click', toggleFs);
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      toggleFs();
    }
  });
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { const ta = document.createElement('textarea'); ta.value = u; ta.setAttribute('readonly',''); ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch {} document.body.removeChild(ta); }
  });
})();

/* Retro Encyclopedia Fullscreen Max-Fill Fit v2 */
;(function () {
  function fitFsCanvas() {
    const fsEl = document.fullscreenElement;
    const all = document.querySelectorAll('canvas:not(#contactSheet)');
    if (!fsEl) {
      all.forEach(function (cv) {
        cv.style.removeProperty('width');
        cv.style.removeProperty('height');
      });
      return;
    }
    const cv = fsEl.querySelector('canvas:not(#contactSheet)');
    if (!cv) return;
    const wrap = cv.parentElement || fsEl;
    const availW = Math.max(100, wrap.clientWidth);
    const availH = Math.max(100, wrap.clientHeight);
    const cw = cv.width || 480;
    const ch = cv.height || 320;
    const scale = Math.min(availW / cw, availH / ch);
    cv.style.setProperty('width', Math.floor(cw * scale) + 'px', 'important');
    cv.style.setProperty('height', Math.floor(ch * scale) + 'px', 'important');
  }
  function scheduleFit() {
    fitFsCanvas();
    requestAnimationFrame(fitFsCanvas);
    setTimeout(fitFsCanvas, 120);
  }
  document.addEventListener('fullscreenchange', scheduleFit);
  window.addEventListener('resize', function () {
    if (document.fullscreenElement) fitFsCanvas();
  });
})();
