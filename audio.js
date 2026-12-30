'use strict';

(function (root) {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) { try { ctx = new AudioCtx(); } catch { return null; } }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, duration, type = 'triangle', gainPeak = 0.045, slideTo = null) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  const audio = {
    isMuted: () => muted,
    setMuted(val) {
      muted = Boolean(val);
      if (muted && ctx && ctx.state === 'running') { try { ctx.suspend().catch(() => {}); } catch {} }
    },
    release() {
      if (!ctx) return;
      const target = ctx;
      ctx = null;
      try {
        if (typeof target.close === 'function') target.close().catch(() => {});
        else if (typeof target.suspend === 'function') target.suspend().catch(() => {});
      } catch {}
    },
    wall() { tone(260, 0.03, 'triangle', 0.025); },
    paddle() { tone(360, 0.045, 'triangle', 0.045, 420); },
    armor() { tone(290, 0.04, 'square', 0.035); },
    brick(combo) { tone(440 + Math.min(8, combo) * 45, 0.055, 'square', 0.042); },
    blast() { tone(220, 0.14, 'sawtooth', 0.06, 90); },
    perk() { tone(620, 0.08, 'triangle', 0.05, 880); },
    stage() {
      tone(440, 0.07, 'square', 0.045);
      setTimeout(() => tone(554, 0.07, 'square', 0.045), 65);
      setTimeout(() => tone(659, 0.1, 'square', 0.05), 130);
    },
    miss() { tone(190, 0.16, 'sawtooth', 0.06, 85); },
    countdown(beat) { tone(beat <= 1 ? 660 : 440, 0.07, 'triangle', 0.045); }
  };

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('pagehide', () => audio.release());
  }

  root.BounceGridAudio = audio;
})(typeof globalThis !== 'undefined' ? globalThis : window);
