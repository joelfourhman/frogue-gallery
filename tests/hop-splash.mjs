import assert from 'node:assert/strict';
import { spawnEnemy } from '../src/enemies.js';
import { CLEARING, makeTuning, PIGMENTS } from '../src/logic.js';
import { Player } from '../src/player.js';

const openGround = { collideCircle: (x, y) => [x, y] };
function dart(p, tuning) {
  const e = spawnEnemy('mosquito', p.x + 27, p.y, tuning);
  e.flight = 'dart'; e.flightT = 0.15; e.dartX = -1; e.dartY = 0;
  return e;
}

function contactChecks() {
  const t = makeTuning(), p = new Player(200, 200, t);
  const step = e => e.update(1 / 60, p, t, openGround, 1);
  const fly = changes => Object.assign(dart(p, t), changes);
  p.iframes = 0.15;
  assert.equal(step(fly()), undefined, 'passive protection earns nothing');
  p.hopT = 0.1;
  assert.equal(step(fly({ flightT: 0.002 })), 'dodge', 'the last fraction of a dart counts');
  for (const changes of [
    { flight: 'tell' }, { flight: 'recover' }, { x: p.x + 30 }, { attackCd: 0.5 },
    { _practice: true }, { status: { type: 'slow', t: 1 } }, { hp: 0 },
  ]) assert.equal(step(fly(changes)), undefined, 'requires a live, intersecting strike');
  for (const kind of ['beetle', 'toad']) {
    assert.equal(step(spawnEnemy(kind, p.x, p.y, t)), undefined, 'ordinary contact cannot charge a splash');
  }
  p.hopT = 0; p.iframes = 0;
  assert.equal(step(fly()), 'hit');
  assert.equal(p.hp, p.maxHp - 4, 'an unhopped attack still does normal damage');
}

function run(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g._beginExpedition();
  g.world.collideCircle = openGround.collideCircle;
  g.enemies = []; g.spawnT = 999; g.paint.splashCd = 1.2;
  const sounds = [];
  g.sfx = name => sounds.push(name);
  return { g, p: g.player, sounds, tick: (hz = 60) => {
    g._updateExpedition(1 / hz);
    g.input.endFrame();
  } };
}

export function testHopSplash(Game, makeCanvas) {
  contactChecks();
  for (const hz of [30, 60, 120, 144]) {
    const { g, p, sounds, tick } = run(Game, makeCanvas);
    p.x = CLEARING.x; p.y = CLEARING.y;
    assert(g.encounter.onStroke({ x: p.x - 50, y: p.y, a: 0, range: 74, kind: 'swipe', pigment: 'red' }));
    for (const e of g.encounter.members) {
      e.x = p.x + 34; e.y = p.y;
      e.clearingPhase = 'dash'; e.clearingT = 0.2; e.clearingDX = -1; e.clearingDY = 0;
    }
    if (hz === 60) {
      // A normal charge can finish on the exact frame the two bugs hit.
      p.splashCharge = 0.99;
      g.input.mouse.rDown = true;
    }
    g.input.keys.add('d'); g.input.kb.add(' ');
    tick(hz);
    assert.equal(p.hp, p.maxHp);
    assert.equal(p.splashCharge, 1);
    assert.equal(g.paint.splashCd, 0, 'a dodge cancels the current splash recovery');
    assert.deepEqual(sounds.filter(s => s === 'charge-ready'), ['charge-ready'], 'two beetles, one reward');
    assert(g.particles.pool.some(f => f.active && f.color === PIGMENTS.red.color));
    g.input._md({ button: 2, clientX: 400, clientY: 350 });
    g.input._mu({ button: 2 });
    tick(hz);
    assert.equal(p.splashCharge, 0);
    assert.equal(g.paint.splashCd, g.tuning.splashCooldown, 'the next tap fires immediately');
    assert(g.encounter.members.some(e => e.hp < e.maxHp), 'the earned splash actually paints the bugs');
    assert.equal(sounds.filter(s => s === 'charge-ready').length, 1, 'remaining frames of that hop cannot pay again');
  }

  const { g, p, sounds, tick } = run(Game, makeCanvas);
  p.pigment = 'blue';
  const hopThroughFly = () => {
    g.enemies = [dart(p, g.tuning)];
    g.input.keys.add('d'); g.input.kb.add(' '); tick(); g.input.keys.clear();
  };
  hopThroughFly();
  assert(g.particles.pool.some(f => f.active && f.color === PIGMENTS.blue.light));
  g.enemies = [];
  for (let i = 0; i < 48; i++) tick();
  assert.equal(p.splashCharge, 1, 'a hop without holding RMB stores the next splash');
  g.input.mouse.rDown = true; tick();
  g.input.mouse.rDown = false; g.input.mouse.rReleased = true; tick();
  assert.equal(g.paint.splashCd, g.tuning.splashCooldown);
  g.input.mouse.rDown = true;
  hopThroughFly();
  assert.equal(sounds.filter(s => s === 'charge-ready').length, 2, 'a later hop can earn its own charge');
  assert.equal(p.splashCharge, 1, 'a held charge also fills instantly');
  g._resetPlayInput(); tick();
  assert.equal(p.splashCharge, 0, 'losing input ownership clears the stored charge');
  assert.equal(g.paint.splashCd, 0, 'input reset never fires');
  g.heron._intro = 0;
  for (let i = 0; i < 48; i++) tick();
  hopThroughFly();
  assert.equal(p.splashCharge, 0, 'guardian battles do not grant hop rewards');
}
