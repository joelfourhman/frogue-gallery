import assert from 'node:assert/strict';
import { spawnEnemy } from '../src/enemies.js';
import { STORM_SURGE, WAVE_LIMIT, enemyInRange, localEnemyCount, stormSurgeFor } from '../src/logic.js';

export function testStormWaves(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g.options.shake = false;
  g._beginExpedition();
  const p = g.player, dt = 1 / 60;
  p.x = g.cam.x = 1700;
  p.iframes = 999;
  g.world.collideCircle = (x, y) => [x, y];
  const group = (x, count) => Array.from({ length: count }, () => spawnEnemy('beetle', x, p.y, g.tuning));
  const distant = group(150, STORM_SURGE.localLimit);
  g.enemies = distant.slice();
  g.spawnT = 0;
  g._spawnWave(dt);
  const incoming = g.enemies.at(-1);
  assert(incoming._wave && enemyInRange(incoming, p), 'distant zone groups leave a local slot');
  const distance = () => Math.hypot(incoming.x - p.x, incoming.y - p.y);
  const start = distance();
  g._zoneI = 1;
  for (let i = 0; i < 60; i++) g._updateExpedition(dt);
  assert(start >= 350 && distance() < start, 'a wave approaches from outside brush range');
  assert(distant.every(e => e.x === 150), 'the old encounter remains asleep');

  // Cross the same stretch repeatedly without killing anything.
  for (let i = 0; i < 80; i++) {
    p.x = g.cam.x = i % 2 ? 1700 : 3000;
    g.spawnT = 0;
    g._spawnWave(dt);
    assert(g.enemies.length <= distant.length + WAVE_LIMIT);
    assert(localEnemyCount(g.enemies, p) <= 4);
  }
  assert(distant.every(e => g.enemies.includes(e)), 'only repeatable waves are retired');

  const storm = () => (g.surge = { ...stormSurgeFor(42), leadIn: 0 });
  const ticks = n => { for (let i = 0; i < n; i++) g._updateSurge(dt); };
  g.enemies = group(p.x, STORM_SURGE.localLimit);
  g.orbs = [];
  const blocked = storm();
  ticks(60 * (STORM_SURGE.duration + 1));
  assert(blocked.done && !blocked.awarded && blocked.burst === 0);
  assert.equal(g.orbs.length, 0, 'zero arrivals cannot earn a clear');

  const beat = storm();
  ticks(60);
  assert.equal(beat.burst, 0);
  g.enemies = distant.slice();
  ticks(60 * (STORM_SURGE.burstWindow + 1));
  assert.equal(beat.burst, STORM_SURGE.burstCount, 'blocked slots retry at the normal cadence');
  assert.equal(g._surgeEnemies.length, STORM_SURGE.burstCount);
  for (const e of g._surgeEnemies) assert(enemyInRange(e, p));
  const last = g._surgeEnemies.at(-1);
  for (const e of g._surgeEnemies) if (e !== last) e.dead = true;
  ticks(1);
  assert.equal(g.orbs.length, 0, 'the last mosquito still matters');
  last.dead = true;
  ticks(60 * STORM_SURGE.duration);
  assert.equal(g.orbs.length, STORM_SURGE.orbCount, 'a complete clear pays exactly once');

  g.enemies = [];
  for (const place of [...g.studio.studies, g.midHeron, { x: g.world.w - 800, y: 750 }].filter(Boolean)) {
    p.x = place.x; p.y = place.y;
    g.spawnT = 0;
    g._spawnWave(dt);
    const quiet = storm();
    ticks(60);
    assert(!quiet.active && !quiet.awarded && g.enemies.length === 0);
    g.surge = null;
  }
  p.x = g.world.w - 950;
  const crossing = storm();
  ticks(1);
  assert.equal(crossing.burst, 1);
  p.x = g.world.w - 800;
  ticks(60 * STORM_SURGE.duration);
  assert.equal(crossing.burst, 1, 'no reinforcements enter a guardian fight');
  assert(!crossing.awarded);
}
