import assert from 'node:assert/strict';
import {
  guardianContact, inPaintedClearing, makeTuning, SILT_WYRM, WARDEN, UMBRA_WYRM, umbrStep,
  umbrDualPartner, umbrSurfacePoint,
} from '../src/logic.js';
import { drawReedsSignals } from '../src/reeds-art.js';

export function testGuardianPaint(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g.options.shake = false;
  g._beginExpedition();
  // Exercise the actual held-input path. The visible strokes, damage and hue
  // used to disagree, with a faster display dealing far more damage.
  const h = g.heron, p = g.player;
  h._intro = 0;
  g.enemies.length = 0;
  g.world.collideCircle = (x, y) => [x, y];
  for (const hz of [30, 60, 120, 144]) {
    h.hp = h.maxHp; h.hue.red = 0; h.stateT = 999;
    p.swipeT = g.paint.swipeCd = 0;
    p.pigment = 'red'; p.iframes = 99;
    let strokes = 0;
    g.paint.onStroke = () => strokes++;
    for (let i = 0; i < hz; i++) {
      p.x = h.x - 65; p.y = h.y - 45;
      const v = g._view();
      g.input.mouse.x = (h.x - v.x) * v.scale;
      g.input.mouse.y = (p.y - v.y) * v.scale;
      g.input.mouse.lDown = true;
      g._updateExpedition(1 / hz);
    }
    assert.equal(strokes, 5);
    assert.equal(h.maxHp - h.hp, 55, 'exactly five red hits at ' + hz + ' Hz');
    assert.equal(h.hue.red, 75);
  }
  const t = makeTuning();
  const frog = { x: h.x - 65, y: h.y - 45, aimA: Math.PI };
  assert.equal(guardianContact(h, frog, t, 'swipe'), null, 'a backwards swipe misses');
  assert(guardianContact(h, frog, t, 'splash'), 'a radial splash ignores aim');
  for (const y of [0, -50, -140, -262]) {
    assert(guardianContact(h, { x: h.x - 76, y: h.y + y, aimA: 0 }, t, 'swipe'), 'feet, legs, chest and head take paint');
  }

  // Crossing into the next arena cancels even a committed dive. Walking
  // back to the clearing preserves the optional bird's remaining health.
  g._beginExpedition();
  g.input.mouse.lDown = false;
  const mid = g.midHeron;
  const sky = g.studio.studies.find(s => s.id === 'borrowed-sky');
  // Painting all sides of the sky study should be possible even after
  // the frog has visited the bird and then withdrawn from the clearing.
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const point = { x: sky.x + 120 * Math.cos(a), y: sky.y + 76 * Math.sin(a) };
    assert(!inPaintedClearing(point, g.world.w, true));
  }
  Object.assign(g.player, { x: sky.x, y: sky.y });
  g._updateExpedition(1 / 60);
  assert(!mid._active, 'painting A Borrowed Sky does not wake the optional heron');
  Object.assign(mid, { _active: true, _intro: 0, state: 'dive', stateT: 0, diveFrom: mid.x, targetX: 5200 });
  mid.hp -= 30;
  Object.assign(g.player, { x: 5200, y: mid.y });
  g._updateExpedition(1 / 60);
  assert(!mid._active && mid.state === 'idle' && mid._intro > 0);
  assert.equal(g.player.hp, t.maxHp);
  g.player.x = mid.x;
  g._updateExpedition(1 / 60);
  assert(mid._active && mid.hp === mid.maxHp - 30);

  for (const [floor, spec] of [[1, SILT_WYRM], [2, WARDEN], [3, UMBRA_WYRM]]) {
    g._beginExpedition(false, { campaignFloor: floor });
    const b = g.heron, player = g.player;
    b._intro = 0; b.phase = b.umbra ? 'dual-telegraph' : 'telegraph'; b.phaseT = 0.15;
    const circles = [];
    g._drawBossMarker = (ctx, zone) => circles.push({ ...zone });
    g.lantern.lit = false;
    drawReedsSignals(g, g.ctx, g._view());
    assert.equal(circles.length, b.umbra ? 2 : 1);
    assert(circles.every(zone => zone.r === spec.strikeReach && zone.y === b.y && zone.progress > 0.8));
    assert(spec.strikeDmg * (spec.deepStrikeMult || 1) < t.maxHp);
    player.x = b.x - 60; player.y = b.y; player.aimA = 0;
    assert.equal(g._paintGuardians('swipe'), false, 'no paint during windup');
    assert.equal(g._paintGuardians('splash'), false);
    b.phase = b.warden ? 'mawOpen' : 'surfaced';
    player.pigment = 'red';
    assert(g._paintGuardians('swipe'));
    assert(g._paintGuardians('splash'));
    assert.equal(b.maxHp - b.hp, 33);
    assert.equal(b.hue.red, 45);
    if (!b.umbra) continue;
    player.x = 6500; player.y = 120;
    for (const hold of [0, 1.2]) {
      g._awakenHoldT = hold;
      g.cam.y = b.y;
      g._updateCamera(1 / 60);
      const view = g._view();
      assert((player.y - view.y) * view.scale >= 100, 'frog stays in view on the far bank');
    }
    player.x = b.x - 60; player.y = b.y;
    b.hp = b.maxHp * 0.3;
    assert.equal(g._paintGuardians('swipe'), false, 'darkness protects against both actions');
    assert.equal(g._paintGuardians('splash'), false);
    const [partner] = umbrSurfacePoint(b, umbrDualPartner(b), g.world.w);
    assert.equal(circles[1].x, partner);
    player.x = partner - 72; g.lantern.lit = true;
    assert(g._paintGuardians('swipe'), 'second head takes paint');
    assert.equal(b._hitX, partner);
    Object.assign(b.hue, { red: 90, blue: 90, green: 60 });
    player.pigment = 'green'; player.hp = 4;
    const hp = b.hp;
    player.splashCharge = 1; g.paint.trySplash([]);
    assert(g._paintGuardians('splash') && b.awakened);
    assert.equal(g._bloom.x, partner);
    assert.equal(b.hp, hp - 1, 'Moss stays at one damage on a twin splash');
    assert.equal(player.hp, 5);
    b.phase = 'transit'; b.phaseT = 0;
    umbrStep(b, 1 / 60, { worldW: g.world.w }, t, 0);
    assert.equal(b.phaseT, UMBRA_WYRM.dualTelegraph, 'full warning while awakened');
    const sounds = [];
    g.sfx = name => sounds.push(name);
    const stones = g.world.restSpots.slice(-2);
    for (const s of stones) {
      g.lantern.fuel = 0; g.lantern.lit = false;
      for (let i = 0; i < 200; i++) g._updateLantern(1 / 60, s);
      assert.equal(g.lantern.fuel, 1);
      g._updateLantern(1 / 60, { x: -100, y: -100 });
    }
    assert.deepEqual(sounds, ['wickCatch', 'wickCatch'], 'no audio spam on a full wick');
    b.hp = 0; b.sinking = 2.6;
    let masks = 0;
    g._drawReedsLight = () => masks++;
    g._drawAll();
    assert.equal(masks, 0, 'the final darkness lifts before the recap');
  }
  console.log('GUARDIAN PAINT PASSED at 30, 60, 120 and 144 Hz, including warnings and both maws.');
}
