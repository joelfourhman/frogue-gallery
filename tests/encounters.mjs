import assert from 'node:assert/strict';
import { spawnEnemy } from '../src/enemies.js';
import { REEDS_BESTIARY } from '../src/logic.js';

export function testEncounters(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g.options.shake = false;
  g._beginExpedition();
  g.save.flags.firstOrb = false;
  const sounds = [];
  g.sfx = key => sounds.push(key);
  for (let i = 0; i < 12; i++) {
    g.orbs.push({ x: g.player.x, y: g.player.y, color: 'red', t: 0 });
    g._updateOrbs(0);
  }
  const total = g.collected.red;
  assert.equal(g.stock.red, g.tuning.capacity, 'a streak cannot overfill a jar');
  assert.equal(g.runOrbs, 12);
  assert(total > 12 * g.tuning.pickupValue, 'the tally includes bonus pigment');
  assert.equal(sounds.filter(key => key.startsWith('pickup')).length, 12);
  assert.equal(g._floats.length, 12, 'full jars still show every gain');
  assert(g.banners.some(b => /bonus pigment/i.test(b.text) && !/score/i.test(b.text)));
  g._endRun('victory');
  g._campChoice = 'heart';
  assert(g._descendCampaign());
  assert.equal(g.runOrbs, 12, 'the pause summary keeps the count across a rest');
  assert.equal(g.collected.red, total, 'the pigment value is distinct from the count');

  const p = g.player, frame = 1 / 60;
  const leech = () => spawnEnemy('leech', p.x, p.y, g.tuning);
  const fallen = leech(), rider = leech();
  p.iframes = 0;
  fallen.hp = 0;
  rider.status = { type: 'freeze', t: 1 };
  g.enemies = [fallen, rider];
  g._bestiaryTick(frame, p);
  assert(!p.leechAttached, 'a lethal stroke or stun prevents a new latch');
  rider.status = null;
  g.enemies = [rider];
  g._bestiaryTick(frame, p);
  assert(rider.clinging && p.leechFactor() < 1);
  rider.status = { type: 'freeze', t: 1 };
  rider.update(frame, p, g.tuning, g.world, g.now);
  assert.equal(rider._drainAcc, 0, 'a frozen rider cannot drain health');
  rider.status = null;
  const other = leech();
  g.enemies.push(other);
  p.leechCd = 0;
  g._bestiaryTick(frame, p);
  assert(!other.clinging, 'a second leech cannot stack on an existing rider');
  p.pigment = 'red';
  p.splashCharge = 1;
  g.input.mouse.rReleased = true;
  g._updateExpedition(frame);
  g.input.mouse.rReleased = false;
  assert(rider.dead && !g.enemies.includes(rider));
  assert(!rider.clinging && !p.leechAttached && p.leechCd > 0);
  assert.equal(p.leechFactor(), 1, 'killing the rider releases the slowdown immediately');

  // Clip the outer edge of a ripple, then let the same serpent wind up again.
  const snake = spawnEnemy('serpent', p.x + g.tuning.swipeRange + 5, p.y, g.tuning);
  g.enemies = [snake];
  const step = dt => snake.update(dt, p, g.tuning, g.world, g.now);
  step(snake.phaseT);
  assert.equal(snake.phase, 'telegraph');
  p.pigment = 'dry';
  p.aimA = 0;
  assert(g.paint.trySwipe(g.enemies).includes(snake));
  g._bestiarySwipe(p);
  step(frame);
  assert.equal(snake.phase, 'recover');
  assert.equal(snake.phaseT, REEDS_BESTIARY.serpentReCooldown);
  step(snake.phaseT);
  step(snake.phaseT);
  assert.equal(snake.phase, 'telegraph');
  step(snake.phaseT);
  assert(snake.phase === 'surface' && snake.striking, 'one painted ripple cancels only one strike');

  g._beginExpedition();
  assert.equal(g.runOrbs, 0, 'a fresh journey starts with zero drops');
}
