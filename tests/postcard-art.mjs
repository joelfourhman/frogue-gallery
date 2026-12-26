import assert from 'node:assert/strict';
import { FieldStudio, drawPostcard } from '../src/studio.js';
import { CLEARING, PIGMENTS, clearingFlower, makeTuning, freshSave, migrateSave, normalizeSketchbook, STUDIO } from '../src/logic.js';
import { OpeningEncounter } from '../src/encounter.js';
import { SaveSys } from '../src/save.js';

const save = freshSave();
const studio = new FieldStudio({
  save, options: {}, world: { w: 5400, h: 1500 }, runSeed: 7284, runBiome: 'swamp',
  sfx() {}, _tutorialActive: () => false,
});
const [flower, caps] = studio.garden.props;
function archive() {
  const original = SaveSys.save;
  try {
    SaveSys.save = () => true; // Leave the enclosing smoke run's storage untouched.
    studio.archive('unfinished');
  } finally { SaveSys.save = original; }
}
studio.onStroke({ kind: 'swipe', pigment: 'red', x: 260, y: 750, a: -.32, range: 74 });
studio.onStroke({ kind: 'splash', pigment: 'green', x: caps.x, y: caps.y, a: 0, range: 32 });
archive();
const page = save.sketchbook[0];
assert.deepEqual(page.studies, [], 'free painting can make a postcard before the first study');
assert.deepEqual(page.koi, ['red', 'green']);
assert.deepEqual(page.petals, flower.parts.map(p => p.pigment));
assert.ok(page.petals.includes('dry') && page.petals.includes('red'));
assert.deepEqual(page.caps, ['green', 'green', 'green']);
assert.deepEqual(migrateSave(JSON.parse(JSON.stringify(save))).sketchbook[0], page);

studio.onStroke({ kind: 'splash', pigment: 'dry', x: flower.x, y: flower.y, a: 0, range: 32 });
archive();
assert.ok(page.petals.includes('red'), 'the archived palette is a snapshot');
assert.equal(save.sketchbook[0].petals, undefined, 'erased artwork is absent on the next filing');
for (const invalid of ['red', [], ['blue'], Array(7).fill('red'), Array(6).fill('dry'), Array(6).fill('unknown')]) {
  const [clean] = normalizeSketchbook([{ ...page, petals: invalid, caps: invalid }]);
  assert.ok(!clean.petals && !clean.caps);
  assert.deepEqual(clean.strokes, page.strokes, 'a bad optional palette never discards the page');
}

// Observe the actual drawing commands without a DOM. Every view of the same
// print must use the same paths and inks, including the early koi.
function render(p) {
  const events = [];
  let depth = 0;
  const ctx = new Proxy({
    save() { depth++; }, restore() { depth--; },
    createLinearGradient() { return { addColorStop() {} }; },
    fill() { if (typeof this.fillStyle === 'string') events.push(this.fillStyle); },
  }, { get: (target, key) => target[key] ?? ((...args) => {
    assert.ok(args.every(x => typeof x !== 'number' || Number.isFinite(x)));
    events.push([key, ...args]);
  }) });
  drawPostcard(ctx, p, 0, 0, 1000, 600);
  assert.equal(depth, 0);
  return events;
}
const visit = render({ ...page, petals: ['green','blue','dry','red','dry','dry'] });
assert(visit.includes('#21364a'), 'the three-color butterfly visits the printed lily');
const first = render(page);
assert(!first.includes('#21364a'), 'a single pigment does not attract the butterfly');
assert.deepEqual(render(page), first);
for (const key of ['koi', 'petals', 'caps', 'strokes']) {
  assert.notDeepEqual(render({ ...page, [key]: key === 'strokes' ? [] : undefined }), first);
}
render({ ...page, biome: 'reeds', studies: ['lantern-garden', 'echo-pool'],
  strokes: Array(STUDIO.strokeCap).fill([1000, 0, 1000, 0, 3, 30]) });

// A replay may have a different bell and a partially grown garden. Only
// finishing all three rounds should replace the previous illustration.
const game = studio.game;
Object.assign(game, {
  tuning: makeTuning(), enemies: [], input: { mouse: {} }, _triggerBloom() {},
  player: { x: CLEARING.x, y: CLEARING.y, alive: true, hp: 10, maxHp: 10 },
});
game.world.collideCircle = (x, y) => [x, y];
const encounter = game.encounter = new OpeningEncounter(game);
const inks = [[], ['red'], ['blue'], ['green'], ['red', 'blue'], ['green', 'blue'],
  ['red', 'green'], ['red', 'blue', 'green']];
const blooms = [];
function ring(pigment) {
  encounter.update(1);
  assert.ok(encounter.onStroke({ kind: 'swipe', x: CLEARING.x - 48, y: CLEARING.y, a: 0, range: 74, pigment }));
}
for (const pigment of ['red', 'blue', 'green']) {
  ring(pigment);
  for (let i = 0; i < 5 && encounter.phase === 'fight'; i++) {
    for (const bug of encounter.members) if (bug.hp > 0) {
      bug.clearingInks = new Set(inks[blooms.length % inks.length]);
      blooms.push(clearingFlower(bug.clearingInks).ink);
      bug.hp = 0;
    }
    encounter.update(.5);
  }
  archive();
  if (pigment !== 'green') assert.equal(save.sketchbook[0].clearing, undefined);
}
const complete = save.sketchbook[0];
assert.equal(blooms.length, 12);
assert.deepEqual(complete.clearing, { bell: 'green', flowers: blooms });
assert.deepEqual(migrateSave(JSON.parse(JSON.stringify(save))).sketchbook[0].clearing, complete.clearing);
ring('blue');
archive();
assert.deepEqual(save.sketchbook[0].clearing, complete.clearing);
encounter.finishedGarden.flowers[0].ink = '#000000';
assert.deepEqual(complete.clearing.flowers, blooms, 'saved colors do not alias the live flower objects');
for (const clearing of [
  { bell: 'dry', flowers: blooms }, { bell: 'blue', flowers: [] },
  { bell: 'green', flowers: [...blooms, blooms[0]] }, { bell: 'red', flowers: ['#000000'] },
  { bell: 'green', flowers: ['url(x)'] }, { bell: 'blue', flowers: 'blue' },
]) {
  assert.deepEqual(normalizeSketchbook([{ ...page, clearing }])[0], page, 'invalid gardens leave the original card intact');
}
assert.equal(normalizeSketchbook([{ ...complete, biome: 'reeds' }])[0].clearing, undefined);
for (const studies of [[], ['first-light'], studio.studies.map(s => s.id)]) {
  const plain = render({ ...complete, studies, clearing: undefined });
  const withArch = render({ ...complete, studies });
  const inkCount = (events, color) => events.filter(event => event === color).length;
  for (const ink of new Set(blooms)) {
    const count = inkCount(blooms, ink) * 5 + Number(ink === PIGMENTS.green.color);
    assert.equal(inkCount(withArch, ink) - inkCount(plain, ink), count, 'five petals per bloom plus the final bell');
  }
}
