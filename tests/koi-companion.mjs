import assert from 'node:assert/strict';
import { freshSave, studyNode, STUDIO, KOI, koiTarget, fillKoiLily } from '../src/logic.js';

export function testKoiCompanion(Game, makeCanvas) {
  const inks = [];
  for (const c of ['dry', 'blue', 'blue', 'red']) assert(!fillKoiLily(inks, c));
  assert.deepEqual(inks, ['blue', 'red']);
  assert(fillKoiLily(inks, 'green'));
  assert.equal(inks.length, 0);

  const g = new Game(makeCanvas());
  g.save = freshSave();
  g._beginExpedition();
  const p = g.player, studio = g.studio, pond = studio.studies[0];
  const drop = (color, dx) => ({ x: p.x + dx, y: p.y, color, t: 0 });
  const tick = (hz, seconds) => {
    for (let i = 0; i < hz * seconds; i++) {
      studio.update(1 / hz);
      g._updateOrbs(1 / hz);
    }
  };
  g.orbs = [drop('blue', 150)];
  studio.onStroke({ kind: 'swipe', x: p.x, y: p.y, a: 0, range: 74, pigment: 'green' });
  tick(60, 2);
  assert(!studio.koi.bonded && g.runOrbs === 0, 'the guide cannot hunt before its pond wakes');
  g.orbs.length = 0;
  for (let step = 1; step <= 3; step++) {
    const node = studyNode(pond);
    p.x = node.x - 40; p.y = node.y;
    for (let i = 0; i < STUDIO.coats; i++) {
      studio.onStroke({ kind: 'swipe', x: p.x, y: p.y, a: 0, range: 74, pigment: node.pigment });
    }
    assert(pond.coats === 0 && pond.step === step);
  }
  const fish = studio.koi;
  assert(fish.bonded && fish.colors[0] === 'green');
  p.x = 1640;
  tick(60, 3);
  assert(Math.hypot(fish.x - p.x, fish.y - p.y) < 85);
  const distant = drop('green', KOI.reach + 1);
  assert.equal(koiTarget(fish, [distant, drop('red', 30)], p, g.tuning.pickupMagnet), null);
  p.hp = p.maxHp - 3;
  g.orbs = [distant, drop('blue', -194)];
  tick(60, .12);
  assert.equal(g.runOrbs, 0, 'finding the drop is not a deposit');
  let carried = false;
  for (let i = 0; i < 120; i++) {
    tick(60, 1 / 60);
    if (fish.cargo) {
      carried = true;
      assert(g.orbs.includes(fish.cargo), 'the koi transports the real object');
    }
  }
  assert(carried);
  assert.equal(g.runOrbs, 1);
  assert.equal(g.collected.blue, g.tuning.pickupValue);
  assert.deepEqual(fish.inks, ['blue']);
  const red = drop('red', 216);
  assert.equal(koiTarget(fish, [red, drop('blue', 94)], p, 70), red, 'prefer a missing hue');
  g.orbs.push(red, drop('blue', 0));
  tick(30, 2);
  assert.deepEqual(fish.inks, ['blue','red']);
  assert.equal(p.hp, p.maxHp - 3);
  g.orbs.push(drop('green', -176));
  tick(144, 1.5);
  assert.deepEqual(g.orbs, [distant]);
  assert.equal(p.hp, p.maxHp - 1);
  assert.equal(g.runOrbs, 4);
  assert.equal(g.orbStreak, 4);
  assert(studio.lily && fish.inks.length === 0);
  g._drawAll();
  tick(60, 3);
  assert(!studio.lily);
  assert.equal(fish.trail.length, 12);
  g.orbs = [drop('red', -136)];
  tick(120, 2);
  g._endRun('victory');
  g._campChoice = 'heart';
  assert(g._descendCampaign());
  assert(g.studio.koi.bonded && !g.studio.koi.cargo && !g.studio.koi.target);
  assert.deepEqual(g.studio.koi.colors, fish.colors);
  assert.deepEqual(g.studio.koi.inks, ['red']);
  assert.notEqual(g.studio.koi.colors, fish.colors);
  g.studio.update(1 / 60);
  g._drawAll();
  g._beginExpedition();
  assert.equal(g.studio.koi, null, 'a fresh expedition starts without a companion');
  console.log('Koi companion, real deliveries, duplicate colors, healing lily and camp carry PASS');
}
