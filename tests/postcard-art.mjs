import assert from 'node:assert/strict';
import { FieldStudio, drawPostcard } from '../src/studio.js';
import { freshSave, migrateSave, normalizeSketchbook, STUDIO } from '../src/logic.js';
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
const first = render(page);
assert.deepEqual(render(page), first);
for (const key of ['koi', 'petals', 'caps', 'strokes']) {
  assert.notDeepEqual(render({ ...page, [key]: key === 'strokes' ? [] : undefined }), first);
}
render({ ...page, biome: 'reeds', studies: ['lantern-garden', 'echo-pool'],
  strokes: Array(STUDIO.strokeCap).fill([1000, 0, 1000, 0, 3, 30]) });
