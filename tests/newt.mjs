import assert from 'node:assert/strict';
import { EchoNewt, drawNewt } from '../src/newt.js';
import { STUDIO, studyNode, normalizeSketchbook, migrateSave } from '../src/logic.js';

const view = { x: 0, y: 0, w: 1280, h: 800, scale: 1 };
const splash = { kind: 'splash', x: 450, y: 410, a: 0, range: 58, pigment: 'green' };

function record(newt, frame = view) {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (_, op) => (...args) => {
      assert(args.every(v => typeof v !== 'number' || Number.isFinite(v)));
      calls.push([op, ...args]);
    },
    set: (_, op, value) => { calls.push([op, value]); return true; },
  });
  if (!newt) drawNewt(ctx);
  else { newt.draw(ctx, frame); newt.reveal(ctx, frame); }
  assert.equal(calls.filter(([op]) => op === 'save').length, calls.filter(([op]) => op === 'restore').length);
  return calls;
}

assert(record().some(([op]) => op === 'fill'), 'the still portrait needs no game or clock');
for (const hz of [30, 60, 120, 144]) {
  const forward = { x: 710, y: 435, pigment: 'dry' };
  const props = [{ x: 551, y: 412, pigment: 'blue' }, { x: 310, y: 310, pigment: 'dry' },
    { x: 870, y: 421, pigment: 'dry' }, forward];
  const g = { world: { w: 6000, h: 1500 }, options: {}, studio: { garden: { props } },
    heron: { _intro: 3.2 }, _lanternSprite: {}, lantern: Object.freeze({ lit: false, fuel: 0 }),
    player: { x: 450, y: 410, alive: true, aimA: 0 } };
  const visitor = new EchoNewt(g.player);
  const tick = seconds => { for (let i = 0; i < hz * seconds; i++) visitor.update(g, 1 / hz); };
  const before = JSON.stringify(props);
  tick(1);
  assert.equal(visitor.echo.target, forward, 'awakening points past colored scenery to a bare plant ahead');
  const count = visitor.echo.steps.length;
  assert(count >= 3 && count <= 8);
  const distant = record(visitor, { ...view, x: 1800 });
  assert(!distant.some(([op]) => ['fill', 'stroke', 'drawImage'].includes(op)), 'art and light are culled together');
  const live = record(visitor);
  assert.deepEqual(record(visitor), live, 'drawing cannot advance an echo');
  assert.equal(live.filter(([op]) => op === 'drawImage').length, count + 2);
  tick(2.5);
  assert(!visitor.echo, 'the last footprint and its glow expire together');
  visitor.onStroke(g, { ...splash, kind: 'swipe' });
  visitor.onStroke(g, { ...splash, kind: 'hop' });
  visitor.onStroke(g, { ...splash, pigment: 'dry' });
  assert(!visitor.echo);
  for (let i = 0; i < 100; i++) visitor.onStroke(g, splash);
  assert.equal(visitor.echo.steps.length, count, 'splashing replaces the trail');
  assert.deepEqual(visitor.echo.steps.slice(0, 3).map(s => s.ink.id), ['green', 'red', 'blue']);
  assert.equal(JSON.stringify(props), before, 'footprints never paint their destination');
  forward.pigment = 'blue'; tick(.1);
  assert(!visitor.echo, 'once painted, the destination stops sparkling');
  g.options.shake = false;
  visitor.onStroke(g, splash); tick(.1);
  const quiet = record(visitor);
  tick(1);
  assert.deepEqual(record(visitor), quiet, 'motion off keeps a steady trail and portrait');
  g.studio.garden.props = [];
  visitor.onStroke(g, splash);
  assert.equal(visitor.echo.steps.length, 0);
  const lights = record(visitor).filter(([op]) => op === 'drawImage');
  assert.equal(lights.length, 1, 'no bare scenery leaves a single local pool of light');
  assert(lights[0][4] > 200);
  g.heron._intro = 0;
  assert.equal(record(visitor).length, 0, 'the guardian hides body, prints and mask immediately');
  tick(.1);
  visitor.onStroke(g, splash);
  assert(!visitor.echo, 'a guardian splash cannot recall the trail');
}

export function testNewt(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  for (const floor of [1, 2]) {
    g._beginExpedition(false, { campaignFloor: floor });
    const s = g.studio, p = g.player, pond = s.studies.find(q => q.id === 'echo-pool');
    for (const pigment of pond.colors) {
      const n = studyNode(pond);
      p.x = n.x - 45; p.y = n.y;
      for (let i = 0; i < STUDIO.coats; i++) {
        assert(!s.newt);
        s.onStroke({ kind: 'swipe', x: p.x, y: p.y, a: 0, range: 74, pigment });
      }
    }
    assert.equal(pond.step, 3);
    assert.equal(!!s.newt, floor === 2, 'only the Hollow Echo Pool wakes the newt');
    const page = g.save.sketchbook.find(q => q.id === s.id);
    assert.deepEqual(page.studies, ['echo-pool'], 'completing the pond immediately files its postcard');
    assert.equal(page.newt, floor === 2 ? true : undefined, 'Sunken Reeds and Hollow share a pond, only Hollow has the portrait');
    const loaded = migrateSave(JSON.parse(JSON.stringify(g.save))).sketchbook.find(q => q.id === s.id);
    assert.deepEqual(loaded, page, 'the portrait survives a save round trip');
    if (floor === 2) {
      for (const invalid of [{ newt: 1 }, { newt: 'true' }, { biome: 'swamp' }, { biome: 'blackReeds' },
        { studies: ['lantern-garden'] }, { studies: [] }]) {
        const [clean] = normalizeSketchbook([{ ...page, ...invalid }]);
        assert.equal(clean.newt, undefined, 'only a true flag on a Reeds Echo Pool print is valid');
        assert.deepEqual(clean.strokes, page.strokes);
      }
    }
  }
  const s = g.studio, p = g.player;
  s.update(1); g._drawAll();
  s.update(3);
  assert(!s.newt.echo);
  p.pigment = 'blue'; p.splashCharge = 1;
  const seen = s.seen;
  g.paint.trySplash([]);
  s.update(.5);
  assert(s.newt.echo?.steps.length, 'a charged splash recalls the trail');
  assert.equal(s.seen, seen + 1, 'only the actual splash gets recorded');
  g._beginExpedition();
  assert(!g.studio.newt, 'a new run has a fresh pool');
  console.log('Echo Pool newt, charged footprints, saved portrait and guardian clearance PASS');
}
