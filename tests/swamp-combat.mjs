import assert from 'node:assert/strict';
import { drawAttackWarning, spawnEnemy } from '../src/enemies.js';
import { makeTuning } from '../src/logic.js';
import { Player } from '../src/player.js';

const world = { collideCircle: (x, y) => [x, y] };

function warning(e, p) {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, method) => (...args) => calls.push([method, ...args]) });
  drawAttackWarning(ctx, e, p);
  return calls;
}

function checkDart(hz, speedScale, reach, inside) {
  const tuning = makeTuning(), p = new Player(200, 200, tuning);
  const fly = spawnEnemy('mosquito', p.x, p.y, tuning);
  fly.speed *= speedScale;
  // Start just inside or just outside the rounded end of the painted lane.
  const gap = reach + fly.r + p.r + 2 + (inside ? -0.1 : 0.1);
  fly.x -= gap * 0.6; fly.y -= gap * 0.8;
  const x = fly.x, y = fly.y;
  fly.update(1 / hz, p, tuning, world, 0);
  assert.equal(fly.flight, 'tell');
  const [, endX, endY] = warning(fly, p).find(([method]) => method === 'lineTo');
  assert(Math.abs(Math.hypot(endX - x, endY - y) - reach) < 1e-7);
  for (let i = 1; i <= hz && fly.flight !== 'recover'; i++) {
    fly.update(1 / hz, p, tuning, world, i / hz);
    if (i / hz <= 0.6) assert.equal(p.hp, p.maxHp);
  }
  assert.equal(fly.flight, 'recover');
  assert(Math.hypot(fly.x - endX, fly.y - endY) < 1e-7, 'dart stops at its warning tip');
  assert.equal(p.maxHp - p.hp, inside ? 4 : 0, 'final fraction of a dart can hit');
  p.x = fly.x; p.y = fly.y; p.iframes = 0;
  fly.update(1 / hz, p, tuning, world, 1.1);
  assert.equal(p.maxHp - p.hp, inside ? 4 : 0, 'recovery is harmless');
}

export function testSwampCombat(Game, makeCanvas) {
  for (const hz of [30, 60, 120, 144]) {
    const tuning = makeTuning(), p = new Player(100, 100, tuning);
    const close = spawnEnemy('mosquito', 110, 100, tuning);
    for (let i = 0; i <= 0.6 * hz; i++) close.update(1 / hz, p, tuning, world, i / hz);
    assert.equal(p.hp, p.maxHp, 'an overlapping fly cannot hit during its warning');
    close.update(1 / hz, p, tuning, world, 0.6 + 1 / hz);
    assert.equal(p.maxHp - p.hp, 4, 'close contact hits once the dart actually moves');
    for (const inside of [true, false]) {
      checkDart(hz, 1, 39.6, inside);
      checkDart(hz, 1.25, 49.5, inside);
    }
  }

  for (const [difficulty, groundHp, flyHp, damage] of [
    ['gentle', 58, 26, 5], ['normal', 68, 30, 6], ['bold', 92, 41, 8],
  ]) {
    const game = new Game(makeCanvas());
    game.options.difficulty = difficulty;
    game._beginExpedition();
    const p = game.player;
    for (const z of game.zones) {
      game._spawnZoneElite(p, z);
      const enemy = game.enemies.at(-1);
      assert(enemy.elite && enemy.hp === enemy.maxHp);
      assert.equal(enemy.hp, enemy.kind === 'mosquito' ? flyHp : groundHp);
      if (enemy.kind !== 'toad') continue;
      enemy.x = p.x + 85; enemy.y = p.y;
      const arc = warning(enemy, p).find(([method]) => method === 'arc');
      assert.deepEqual(arc.slice(1, 4), [enemy.x, enemy.y, enemy.r + p.r + 2]);
      enemy.status = { type: 'dizzy' };
      assert.deepEqual(warning(enemy, p), [], 'no contact warning while stunned');
      enemy.status = null;
      enemy.x = p.x + arc[3] + 0.2;
      enemy.update(1 / 60, p, game.tuning, world, 1);
      assert.equal(p.hp, p.maxHp, 'outside the contact ring is safe');
      enemy.x = p.x + arc[3] - 0.2;
      enemy.update(1 / 60, p, game.tuning, world, 2);
      assert.equal(p.maxHp - p.hp, damage);
      assert(p.alive, 'a full-health frog survives one contact on every difficulty');
      assert.deepEqual(warning(enemy, p), [], 'no warning during the contact cooldown');
    }
  }
}
