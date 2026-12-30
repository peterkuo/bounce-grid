import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Engine = require('../engine.js');

test('daily brick layouts are deterministic across runs', () => {
  const a = Engine.createInitialState({ mode: 'daily', seed: '2026-12-30' });
  const b = Engine.createInitialState({ mode: 'daily', seed: '2026-12-30' });
  assert.equal(a.bricks.length, b.bricks.length);
  assert.deepEqual(a.bricks.map(x => x.type), b.bricks.map(x => x.type));
});

test('paddle edge hit produces sharper rebound angle than center hit', () => {
  const s = Engine.startRun(Engine.createInitialState(), { mode: 'endless', seed: 'angle-test' });
  s.paddleX = 180;
  s.balls = [{ x: 210, y: Engine.PADDLE_Y - Engine.BALL_R + 1, vx: 0, vy: 280 }];
  Engine.stepFixed(s, Engine.FIXED_DT);
  assert.ok(s.balls[0].vy < 0, 'Ball should bounce upward');
  assert.ok(s.balls[0].vx > 100, 'Right-edge hit should bounce sharply right');
});

test('adjacent blast bricks chain-detonate safely via BFS queue without crashing', () => {
  const s = Engine.startRun(Engine.createInitialState(), { mode: 'endless', seed: 'blast-test' });
  s.bricks = [
    { id: 1, r: 2, c: 3, x: 140, y: 100, w: 40, h: 18, type: 'blast', hp: 1, maxHp: 1 },
    { id: 2, r: 2, c: 4, x: 184, y: 100, w: 40, h: 18, type: 'blast', hp: 1, maxHp: 1 },
    { id: 3, r: 2, c: 5, x: 228, y: 100, w: 40, h: 18, type: 'std', hp: 1, maxHp: 1 },
    { id: 4, r: 3, c: 3, x: 140, y: 122, w: 40, h: 18, type: 'std', hp: 1, maxHp: 1 },
    { id: 5, r: 0, c: 0, x: 10, y: 44, w: 40, h: 18, type: 'std', hp: 1, maxHp: 1 }
  ];
  s.balls = [{ x: 160, y: 118, vx: 0, vy: -280 }];
  Engine.stepFixed(s, Engine.FIXED_DT);
  assert.equal(s.bricks.length, 1, 'Chained blast bricks should clear all 4 connected bricks safely, leaving distant brick');
});
