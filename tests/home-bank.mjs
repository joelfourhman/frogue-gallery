import assert from 'node:assert/strict';
import { STUDIO, studyNode, CLEARING, normalizeSketchbook } from '../src/logic.js';
import { World } from '../src/world.js';
import { mulberry32 } from '../src/math.js';

export function testHomeBank(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g.input.kb.add('enter');
  g._updateTitle(0);
  const p = g.player, studio = g.studio, pond = studio.studies[0];
  const tick = n => { for (let i = 0; i < n; i++) g._updateExpedition(1 / 60); };
  const start = { x: p.x, y: p.y };
  // This seed put a boulder on the active blue node. Check the approach,
  // the other two nodes and the bell before any brush can move the frog.
  for (const seed of [961982788, 164, 238]) {
    const world = new World(mulberry32(seed), seed % 99991);
    world.prepareOpeningBank();
    for (const target of [start, ...[0, 1, 2].map(i => studyNode(pond, i)), CLEARING]) {
      for (const x of [target.x - 44, target.x]) {
        assert.deepEqual(world.collideCircle(x, target.y, p.r), [x, target.y]);
      }
    }
  }
  tick(60 * 32);
  assert.equal(p.hp, p.maxHp);
  assert.equal(g.enemies.length, 0);
  assert.equal(g.weatherActive, null);
  assert.equal(g.banners.length, 0, 'no action-independent coaching on a long visit');
  const lily = studio.garden.props[0];
  assert.equal(p.aimA, Math.atan2(lily.y - p.y, lily.x - p.x), 'Enter starts aimed at the lily until the mouse moves');
  g.paint.trySwipe([]);
  assert(lily.parts.some(part => part.pigment === p.pigment), 'even the resting aim paints a real petal');
  const koi = studio.koi;
  assert.deepEqual(koi.colors, [p.pigment]);
  tick(120);
  const target = studyNode(pond);
  assert(Math.hypot(target.x - koi.x, target.y - koi.y) < 78, 'the fish leads to the active ripple');
  assert.equal(pond.coats, 0, 'the koi cannot paint a coat');
  const lines = [], ctx = g.ctx, original = ctx.fillText;
  const read = () => {
    lines.length = 0;
    ctx.fillText = line => lines.push(line);
    try { g._drawAll(); } finally { ctx.fillText = original; }
    return lines.join(' | ');
  };
  const previous = g._usesGamepad;
  g._usesGamepad = () => true;
  assert.match(read(), /left stick/);
  p.x = target.x - 60;
  assert.match(read(), /Press X for Blue.*RT/);
  g._usesGamepad = previous;
  for (const color of ['blue', 'green', 'red']) {
    const node = studyNode(pond);
    // Stand to the right of the last node, inside the bell's outer radius.
    p.x = node.x + (color === 'red' ? 66 : -50); p.y = node.y;
    assert.match(read(), /First Light · /);
    for (let i = 0; i < STUDIO.coats; i++) studio.onStroke({
      kind: 'swipe', pigment: color, x: p.x, y: p.y, a: color === 'red' ? Math.PI : 0, range: g.tuning.swipeRange,
    });
  }
  assert.deepEqual(koi.colors, ['red', 'green', 'blue']);
  assert.equal(studio.koi, koi, 'the same fish carries all three colors');
  assert.equal(pond.step, 3);
  assert.match(read(), /brush-hop/);
  assert.equal(g.banners.length, 0, 'completion leaves the painting visible');
  assert(studio.unlocked && g.save.sketchbook.length);
  const page = g.save.sketchbook.at(-1);
  assert.equal(koi.trail.length, 12, 'one bounded trail per fish');
  assert.deepEqual(page.koi, koi.colors);
  studio.onStroke({ kind: 'splash', pigment: 'blue', x: koi.x, y: koi.y, a: 0, range: 58 });
  assert.equal(koi.colors[0], 'blue');
  assert.equal(page.koi[0], 'red', 'the postcard owns its colors');
  assert.equal(normalizeSketchbook([{ ...page, koi: ['missing'] }])[0].koi, undefined);
  assert.equal(normalizeSketchbook([{ ...page, koi: Array(4).fill('blue') }])[0].koi, undefined);
  studio.onStroke({ kind: 'splash', pigment: 'dry', x: koi.x, y: koi.y, a: 0, range: 58 });
  assert.equal(studio.koi, null, 'erasing the koi leaves the completed painting alone');
  assert.equal(pond.step, 3);

  p.x = CLEARING.x - 55; p.y = CLEARING.y;
  tick(60 * 30);
  assert.equal(g.encounter.phase, 'ready');
  assert.equal(g.enemies.length, 0, 'no roaming monsters while reading the bell');
  p.x = 1300; tick(1);
  assert(g._zoneI === 1 && g.enemies.length > 0, 'Reed Flats still starts its encounter');
  assert(Math.abs(g.runT - g._waveStartT) < .02, 'reading for a minute does not accelerate the first waves');
  p.x = 3550; tick(1);
  assert.deepEqual(g.banners.filter(b => b.place).map(b => b.text), ['Bramble Thicket'], 'a fast crossing replaces the previous place name');

  const sky = studio.studies.find(s => s.id === 'borrowed-sky');
  const coat = () => {
    const target = studyNode(sky);
    p.x = target.x - 45; p.y = target.y;
    return { kind: 'swipe', x: p.x, y: p.y, a: 0, range: 74, pigment: target.pigment };
  };
  studio.onStroke({ ...coat(), pigment: 'dry' });
  assert(!studio.sheltered(), 'incorrect or idle painting cannot keep a shield up');
  studio.onStroke(coat());
  assert(studio.sheltered());
  studio.update(.7); assert(!studio.sheltered(), 'a single coat only briefly shields the painter');
  for (let i = 1; i < STUDIO.coats; i++) studio.onStroke(coat());
  studio.update(1);
  assert(studio.sheltered(), 'finishing a color gives time to change pigments');
  g.heron._intro = 0; studio.update(.01);
  assert(!studio.sheltered(), 'a guardian battle ends the shelter');
  g.heron._intro = 10;
  studio.onStroke(coat()); p.x += 350; studio.update(.01);
  assert(!studio.sheltered(), 'cannot carry pond shelter into the next fight');
  for (let i = 0; i < 2 * STUDIO.coats - 1; i++) studio.onStroke(coat());
  assert.equal(sky.step, 3);
  assert(!studio.sheltered(), 'the completed study can never refresh shelter');
}
