import assert from 'node:assert/strict';
import { Dragonflies } from '../src/dragonflies.js';
import { gardenLantern, studyNode, STUDIO, LANTERN, REEDS_DARK_LANTERN, PIGMENTS } from '../src/logic.js';
import { RepaintGarden } from '../src/repaint.js';

const reed = (x, kind = 'reeds') => ({ kind, x, y: 450, seed: x / 7, pigment: 'red',
  parts: [{ pigment: 'red' }, { pigment: 'blue' }, { pigment: 'dry' }] });
const dab = { kind: 'swipe', pigment: 'red' };
const view = { x: 0, y: 0, w: 1280, h: 800, scale: 1 };
const offscreen = { ...view, x: 1600 };

function recorder() {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (_, op) => (...args) => {
      assert.ok(args.every(v => typeof v !== 'number' || Number.isFinite(v)));
      calls.push([op, ...args]);
    },
    set: (_, op, value) => { calls.push([op, value]); return true; },
  });
  return { ctx, calls };
}

for (const tuning of [LANTERN, REEDS_DARK_LANTERN]) {
  const ahead = Object.freeze({ x: 640, y: 390 }), behind = Object.freeze({ x: 150, y: 450 });
  const game = { options: {}, _lanternSprite: {}, _lanternTuning: tuning,
    lantern: Object.freeze({ lit: true, fuel: 1 }), heron: { _intro: 3.2 },
    player: { x: 300, y: 450, alive: true, r: 12, hopDir: [1, 0] },
    world: { restSpots: [ahead], fireflies: [behind, { x: 416, y: 450 }],
      ambientFireflies: [{ x: 381, y: 450 }], isValidSpawn: x => x !== 416 } };
  const visitors = new Dragonflies(game);
  const tick = n => { for (let i = 0; i < n; i++) visitors.update(1 / 60); };
  visitors.paint(reed(300, 'mushrooms'), dab);
  assert.equal(visitors.flies.length, 0);
  const lantern = reed(355, 'lanterns');
  visitors.paint(lantern, dab);
  const insect = visitors.flies[0];
  assert.equal(insect.accent, 'blue');
  tick(100);
  assert.equal(insect.target, null, 'a full wick can sit with its visitor');
  const { ctx, calls } = recorder();
  const before = JSON.stringify(visitors.flies);
  visitors.draw(ctx, offscreen); visitors.reveal(ctx, offscreen);
  assert.ok(!calls.some(([op]) => ['fill', 'drawImage'].includes(op)));
  visitors.draw(ctx, view); visitors.reveal(ctx, view);
  for (const pigment of ['red', 'blue']) assert.ok(calls.some(([, value]) => value === PIGMENTS[pigment].color));
  assert.equal(calls.filter(([op]) => op === 'drawImage').length, 1);
  assert.equal(calls.filter(([op]) => op === 'save').length, calls.filter(([op]) => op === 'restore').length);
  assert.equal(JSON.stringify(visitors.flies), before, 'rendering cannot advance the flight');
  game._hopStart = true; tick(1); game._hopStart = false; tick(120);
  assert.equal(insect.target, ahead, 'a hop favors open refills in the direction of travel');
  assert.ok(Math.hypot(insect.x - ahead.x, insect.y - ahead.y) < tuning.restSpotRadius);
  tick(240);
  assert.equal(insect.target, null);
  game.lantern = Object.freeze({ fuel: 0, lit: false });
  tick(90);
  assert.equal(insect.target, behind, 'an empty wick uses the nearest real refill, ignoring blocked or decorative lights');
  game.player.x = behind.x;
  tick(120);
  assert.equal(insect.target, null, 'the guide returns home after arrival');
  lantern.parts[1].pigment = 'dry';
  visitors.paint(lantern, { kind: 'swipe', pigment: 'dry' });
  assert.equal(visitors.flies[0], insect);
  assert.equal(insect.accent, undefined);
  lantern.pigment = lantern.parts[0].pigment = 'dry';
  visitors.paint(lantern, { kind: 'swipe', pigment: 'dry' });
  assert.equal(visitors.flies.length, 0, 'lifting the final ink dismisses the visitor');
  for (let i = 0; i < 500; i++) { visitors.paint(reed(230 + i), dab); tick(1); }
  assert.equal(visitors.flies.length, 2);
  game.options.shake = false;
  tick(1);
  const still = recorder(); visitors.draw(still.ctx, view);
  tick(90);
  const later = recorder(); visitors.draw(later.ctx, view);
  assert.deepEqual(later.calls, still.calls, 'reduced motion leaves still, perched dragonflies');
  game.heron._intro = 0;
  calls.length = 0;
  visitors.draw(ctx, view); visitors.reveal(ctx, view);
  assert.equal(calls.length, 0, 'guardians keep their own lighting and warning space');
}

// Verify the live garden hook, not just the standalone visitor animation.
for (const [floor, runBiome] of ['swamp', 'reeds', 'reeds', 'blackReeds'].entries()) {
  const garden = new RepaintGarden({ campaign: { floor }, runBiome, options: {},
    world: { w: 6000 }, player: { x: 300, y: 600, alive: true }, sfx() {} });
  if (!floor) { assert.ok(!garden.dragonflies); continue; }
  for (const prop of garden.props.slice(0, 2)) {
    const stroke = { kind: 'splash', x: prop.x, y: prop.y - 25, a: 0, range: 54, pigment: 'green' };
    assert.ok(garden.onStroke(stroke));
    garden.update(.1);
    const [fly] = garden.dragonflies.flies;
    assert.equal(fly.home, prop);
    assert.ok(fly.age > 0);
    assert.equal(garden.onStroke(stroke), 0);
    assert.equal(garden.dragonflies.flies[0], fly);
    garden.onStroke({ ...stroke, pigment: 'dry' });
    assert.equal(garden.dragonflies.flies.length, 0);
  }
}

export function testGardenLight(Game, makeCanvas) {
  assert.deepEqual(gardenLantern({ fuel: 0, lit: false }), { fuel: 1, lit: true });
  assert.deepEqual(gardenLantern({ fuel: .2, lit: false }), { fuel: 1, lit: false });
  for (const floor of [1, 2]) {
    const g = new Game(makeCanvas());
    g._beginExpedition(false, { campaignFloor: floor });
    const s = g.studio.studies.find(study => study.id === 'lantern-garden');
    g.lantern = { fuel: 0, lit: false };
    let stroke;
    for (let step = 0; step < s.colors.length; step++) {
      const n = studyNode(s);
      g.player.x = n.x - 40; g.player.y = n.y;
      stroke = { kind: 'swipe', pigment: n.pigment, x: n.x - 40, y: n.y, a: 0, range: 74 };
      for (let i = 0; i < STUDIO.coats; i++) {
        assert.equal(g.lantern.fuel, 0);
        g.studio.onStroke(stroke);
      }
    }
    assert.deepEqual(g.lantern, { fuel: 1, lit: true });
    assert.equal(g.studio.litGarden, s);
    g.lantern.fuel = .25;
    g.studio.onStroke(stroke);
    assert.equal(g.lantern.fuel, .25, 'an already complete garden cannot refill the lamp again');
    g._drawAll();
    g._beginExpedition();
    assert(!g.studio.litGarden);
  }
}
