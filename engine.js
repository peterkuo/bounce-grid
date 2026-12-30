'use strict';

(function (root) {
  const FIXED_DT = 1 / 60;
  const W = 360;
  const H = 480;
  const PADDLE_Y = 442;
  const PADDLE_H = 10;
  const BASE_PADDLE_W = 72;
  const BALL_R = 6;
  const COLS = 8;
  const BRICK_W = 40;
  const BRICK_H = 18;
  const BRICK_GAP = 4;
  const GRID_OX = (W - (COLS * BRICK_W + (COLS - 1) * BRICK_GAP)) / 2;
  const GRID_OY = 44;

  function hashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str ?? 'bounce-grid');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }

  function createRng(seedValue) {
    let a = typeof seedValue === 'number' ? (seedValue >>> 0) || 1 : hashSeed(seedValue);
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function todaySeed(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function buildStage(state) {
    const rng = state._rng;
    const rows = Math.min(7, 4 + Math.floor((state.stage - 1) / 2));
    state.bricks = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < COLS; c++) {
        // Symmetrical minimalist brick patterns
        const symC = c < COLS / 2 ? c : COLS - 1 - c;
        if (r > 0 && (symC + r + state.stage) % 5 === 0 && rng() < 0.35) continue;
        const roll = rng();
        let type = 'std';
        let hp = 1;
        if (r === 0 || (state.stage >= 2 && roll > 0.78)) {
          type = 'armor';
          hp = 2;
        } else if (roll < 0.11) {
          type = 'blast';
          hp = 1;
        }
        state.bricks.push({
          id: state.nextId++,
          r, c,
          x: GRID_OX + c * (BRICK_W + BRICK_GAP),
          y: GRID_OY + r * (BRICK_H + BRICK_GAP),
          w: BRICK_W,
          h: BRICK_H,
          type,
          hp,
          maxHp: hp
        });
      }
    }
    if (state.bricks.length === 0) {
      state.bricks.push({ id: state.nextId++, r: 0, c: 3, x: GRID_OX + 3 * (BRICK_W + BRICK_GAP), y: GRID_OY, w: BRICK_W, h: BRICK_H, type: 'std', hp: 1, maxHp: 1 });
    }
  }

  function launchBall(state) {
    const speed = 290 + Math.min(110, (state.stage - 1) * 18);
    const angle = -Math.PI / 2 + (state._rng() - 0.5) * 0.5;
    state.balls = [{
      x: state.paddleX,
      y: PADDLE_Y - BALL_R - 2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed
    }];
  }

  function createInitialState(options = {}) {
    const mode = options.mode === 'daily' ? 'daily' : 'endless';
    const seed = options.seed ? String(options.seed) : (mode === 'daily' ? todaySeed() : `B${Math.floor(Math.random() * 1e9).toString(36)}`);
    const state = {
      status: 'idle',
      mode,
      seed,
      targetScore: Number(options.targetScore) > 0 ? Math.floor(Number(options.targetScore)) : 0,
      w: W,
      h: H,
      paddleX: W / 2,
      paddleW: BASE_PADDLE_W,
      moveDir: 0,
      wideTimer: 0,
      pierceTimer: 0,
      lives: 3,
      stage: 1,
      score: 0,
      broken: 0,
      combo: 0,
      maxCombo: 0,
      countdown: 0,
      bricks: [],
      balls: [],
      perks: [],
      events: [],
      nextId: 1,
      _rng: createRng(seed)
    };
    buildStage(state);
    launchBall(state);
    return state;
  }

  function startRun(state, options = {}) {
    const mode = options.mode || state.mode || 'endless';
    const seed = options.seed
      ? String(options.seed)
      : (mode === 'daily' ? todaySeed() : `B${Math.floor(Math.random() * 1e9).toString(36)}`);
    const next = createInitialState({
      mode,
      seed,
      targetScore: options.targetScore !== undefined ? options.targetScore : state.targetScore
    });
    next.status = 'playing';
    next.events.push({ type: 'start' });
    return next;
  }

  function pauseGame(state) {
    if (state.status !== 'playing') return false;
    state.status = 'paused';
    state.moveDir = 0;
    return true;
  }

  function resumeGame(state, withCountdown = true) {
    if (state.status !== 'paused') return false;
    if (withCountdown) {
      state.status = 'countdown';
      state.countdown = 1.35;
      state.events.push({ type: 'countdown', beat: 3 });
    } else {
      state.status = 'playing';
    }
    return true;
  }

  function destroyBrick(state, brickIdx) {
    const first = state.bricks[brickIdx];
    if (!first) return;
    const queue = [first];
    const removedIds = new Set([first.id]);
    let head = 0;

    while (head < queue.length) {
      const b = queue[head++];
      state.broken += 1;
      state.combo += 1;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      state.score += (b.maxHp * 20) + Math.min(50, (state.combo - 1) * 5);

      if (state._rng() < 0.16 && state.perks.length < 2) {
        const types = ['W', 'M', 'P'];
        const pType = types[Math.floor(state._rng() * types.length)];
        state.perks.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, type: pType, vy: 120 });
      }

      if (b.type === 'blast') {
        state.events.push({ type: 'blast' });
        for (const nb of state.bricks) {
          if (!removedIds.has(nb.id) && Math.abs(nb.r - b.r) <= 1 && Math.abs(nb.c - b.c) <= 1) {
            removedIds.add(nb.id);
            queue.push(nb);
          }
        }
      } else {
        state.events.push({ type: 'brick', combo: state.combo });
      }
    }

    state.bricks = state.bricks.filter(b => !removedIds.has(b.id));
  }

  function applyPerk(state, type) {
    state.events.push({ type: 'perk', perk: type });
    if (type === 'W') {
      state.wideTimer = 10;
      state.paddleW = 108;
    } else if (type === 'P') {
      state.pierceTimer = 6;
    } else if (type === 'M' && state.balls.length > 0 && state.balls.length < 6) {
      const src = state.balls[0];
      const spd = Math.hypot(src.vx, src.vy) || 300;
      for (const offset of [-0.32, 0.32]) {
        const ang = Math.atan2(src.vy, src.vx) + offset;
        state.balls.push({ x: src.x, y: src.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd });
      }
    }
  }

  function stepFixed(state, dt = FIXED_DT) {
    state.events = [];
    if (state.status === 'idle' || state.status === 'paused' || state.status === 'gameover') return state;

    if (state.status === 'countdown') {
      const prevBeat = Math.ceil(state.countdown / 0.45);
      state.countdown = Math.max(0, state.countdown - dt);
      const nextBeat = Math.ceil(state.countdown / 0.45);
      if (state.countdown <= 0) state.status = 'playing';
      else if (nextBeat < prevBeat) state.events.push({ type: 'countdown', beat: nextBeat });
      return state;
    }

    if (state.wideTimer > 0) {
      state.wideTimer = Math.max(0, state.wideTimer - dt);
      if (state.wideTimer === 0) state.paddleW = BASE_PADDLE_W;
    }
    if (state.pierceTimer > 0) state.pierceTimer = Math.max(0, state.pierceTimer - dt);

    const halfW = state.paddleW / 2;
    state.paddleX = Math.max(halfW + 6, Math.min(W - halfW - 6, state.paddleX + state.moveDir * 320 * dt));

    // Update falling perks
    for (let i = state.perks.length - 1; i >= 0; i--) {
      const p = state.perks[i];
      p.y += p.vy * dt;
      if (p.y >= PADDLE_Y - 10 && p.y <= PADDLE_Y + PADDLE_H + 8 && Math.abs(p.x - state.paddleX) <= halfW + 10) {
        applyPerk(state, p.type);
        state.perks.splice(i, 1);
      } else if (p.y > H + 16) {
        state.perks.splice(i, 1);
      }
    }

    // Update balls
    for (let bi = state.balls.length - 1; bi >= 0; bi--) {
      const ball = state.balls[bi];
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Wall bounce
      if (ball.x - BALL_R < 0) { ball.x = BALL_R; ball.vx = Math.abs(ball.vx); state.events.push({ type: 'wall' }); }
      else if (ball.x + BALL_R > W) { ball.x = W - BALL_R; ball.vx = -Math.abs(ball.vx); state.events.push({ type: 'wall' }); }
      if (ball.y - BALL_R < 0) { ball.y = BALL_R; ball.vy = Math.abs(ball.vy); state.events.push({ type: 'wall' }); }

      // Paddle bounce
      if (ball.vy > 0 && ball.y + BALL_R >= PADDLE_Y && ball.y - BALL_R <= PADDLE_Y + PADDLE_H && Math.abs(ball.x - state.paddleX) <= halfW + BALL_R) {
        const hitNorm = Math.max(-1, Math.min(1, (ball.x - state.paddleX) / halfW));
        const maxAngle = (62 * Math.PI) / 180;
        const angle = -Math.PI / 2 + hitNorm * maxAngle;
        const spd = Math.min(430, Math.hypot(ball.vx, ball.vy) * 1.015);
        ball.vx = Math.cos(angle) * spd;
        ball.vy = Math.sin(angle) * spd;
        ball.y = PADDLE_Y - BALL_R - 0.5;
        state.combo = 0;
        state.events.push({ type: 'paddle' });
      }

      // Brick collisions
      for (let i = state.bricks.length - 1; i >= 0; i--) {
        const b = state.bricks[i];
        const nearX = Math.max(b.x, Math.min(ball.x, b.x + b.w));
        const nearY = Math.max(b.y, Math.min(ball.y, b.y + b.h));
        const dx = ball.x - nearX;
        const dy = ball.y - nearY;
        if (dx * dx + dy * dy <= BALL_R * BALL_R) {
          if (state.pierceTimer <= 0) {
            if (Math.abs(dx) > Math.abs(dy)) ball.vx = -ball.vx;
            else ball.vy = -ball.vy;
            // Prevent shallow infinite horizontal loops
            if (Math.abs(ball.vy) < 70) ball.vy = ball.vy < 0 ? -90 : 90;
          }
          b.hp -= 1;
          if (b.hp <= 0) destroyBrick(state, i);
          else state.events.push({ type: 'armor' });
          break;
        }
      }

      if (ball.y - BALL_R > H) {
        state.balls.splice(bi, 1);
      }
    }

    // Check lost ball
    if (state.balls.length === 0) {
      state.lives -= 1;
      state.combo = 0;
      state.perks = [];
      state.wideTimer = 0;
      state.pierceTimer = 0;
      state.paddleW = BASE_PADDLE_W;
      if (state.lives <= 0) {
        state.status = 'gameover';
        state.events.push({ type: 'gameover' });
      } else {
        launchBall(state);
        state.events.push({ type: 'miss' });
      }
      return state;
    }

    // Stage clear
    if (state.bricks.length === 0) {
      state.stage += 1;
      state.score += 250;
      state.perks = [];
      buildStage(state);
      launchBall(state);
      state.events.push({ type: 'stage', stage: state.stage });
    }

    return state;
  }

  const api = {
    FIXED_DT,
    W,
    H,
    PADDLE_Y,
    PADDLE_H,
    BALL_R,
    hashSeed,
    todaySeed,
    createInitialState,
    startRun,
    pauseGame,
    resumeGame,
    stepFixed
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BounceGridEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
