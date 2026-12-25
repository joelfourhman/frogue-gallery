import assert from 'node:assert/strict';
import { RepaintGarden, REPAINT_CAP, REPAINT_MARK_CAP, repaintTargets, drawRepaintProp } from '../src/repaint.js';
import { PIGMENTS } from '../src/logic.js';

const game = floor => ({ campaign: { floor }, runBiome: floor ? 'reeds' : 'swamp', options: {},
  world: { w: 6200, h: 1500 }, sfx() {}, player: { x: 0, y: 0 }, enemies: [] });
const atPart = (prop, index, pigment, a = 0) => {
  const p = prop.parts[index];
  return { kind: 'swipe', x: prop.x + p.x - Math.cos(a) * 74,
    y: prop.y + p.y - Math.sin(a) * 74, a, range: 74, pigment };
};
const gardens = [new RepaintGarden(game(0)), new RepaintGarden(game(1))];
const types = new Set();
for (const garden of gardens) for (const kind of new Set(garden.props.map(p => p.kind))) {
  types.add(kind);
  const p = garden.props.find(p => p.kind === kind), [a, b] = [0, p.parts.length - 1];
  const red = atPart(p, a, 'red'), blue = atPart(p, b, 'blue');
  assert.deepEqual(repaintTargets(p, red), [a]); assert.deepEqual(repaintTargets(p, blue), [b]);
  garden.onStroke(red); garden.onStroke(blue);
  assert.equal(p.parts[a].pigment, 'red'); assert.equal(p.parts[b].pigment, 'blue', `${kind} retains a mixed palette`);
  assert(p.marks.some(m => m.part === a && m.kind === 'swipe'));
  assert.equal(garden.onStroke(blue), 0, 'held unchanged stroke is quiet');
  garden.onStroke(atPart(p, b, 'blue', Math.PI / 2));
  assert(p.marks.some(m => m.part === b && m.a === Math.PI / 2), 'direction leaves a different visible stripe');
  garden.onStroke(atPart(p, a, 'dry'));
  assert.equal(p.parts[a].pigment, 'dry'); assert.equal(p.parts[b].pigment, 'blue');
  assert(!p.marks.some(m => m.part === a), 'eraser removes only the touched part detail');
  garden.onStroke({ kind: 'splash', x: p.x, y: p.y, a: 0, range: 60, pigment: 'green' });
  assert(p.parts.every(part => part.pigment === 'green'));
  assert(p.marks.some(m => m.kind === 'splash'), 'splash keeps speckles, not stroke stripes');
  for (let n = 0; n < 120; n++) garden.onStroke(atPart(p, n % p.parts.length, n % 2 ? 'blue' : 'red', n * Math.PI / 4));
  assert(p.marks.length <= REPAINT_MARK_CAP);
}
assert.equal(types.size, 6, 'all scenery kinds are editable');

// Trace the actual clipped paint surfaces rather than counting decorative
// colors elsewhere in the garden. Track nested rotations like Canvas does.
function paintFaces(prop) {
  const faces = [], stack = [];
  const colors = new Set(['#d4d6c3', ...Object.values(PIGMENTS).map(p => p.color)]);
  const inks = new Set(Object.values(PIGMENTS).map(p => p.light));
  let angle = 0, face = null, curves = 0;
  const ctx = new Proxy({
    save() { stack.push({ angle, face }); },
    restore() { ({ angle, face } = stack.pop()); },
    rotate(a) { angle += a; },
    beginPath() { curves = 0; },
    bezierCurveTo() { curves++; },
    quadraticCurveTo() { curves++; },
    clip() {
      if (!colors.has(this.fillStyle)) return;
      face = { color: this.fillStyle, curves, stripes: [], dots: 0 };
      faces.push(face);
    },
    stroke() { if (face && inks.has(this.strokeStyle)) face.stripes.push(angle); },
    arc() { if (face && inks.has(this.fillStyle)) face.dots++; }
  }, { get: (o, k) => k in o ? o[k] : () => {} });
  drawRepaintProp(ctx, prop, .65);
  assert.equal(stack.length, 0, 'piece shading restores canvas state');
  return faces;
}
for (const floor of [0, 1]) {
  const garden = new RepaintGarden(game(floor));
  for (const prop of garden.props.slice(0, 4)) {
    const color = i => ['red', 'blue', 'green'][i % 3];
    for (let i = 0; i < prop.parts.length; i++) garden.onStroke(atPart(prop, i, color(i), i * Math.PI / 8));
    garden.update(.2);
    const faces = paintFaces(prop);
    assert.equal(faces.length, prop.parts.length);
    for (const [i, face] of faces.entries()) {
      assert(face.curves > 0, prop.kind + ' uses a shaped outline to clip every editable piece');
      assert.equal(face.color, PIGMENTS[color(i)].color, 'each piece shows its own paint');
      assert(face.stripes.length && face.stripes.every(a => Math.abs(a - i * Math.PI / 8) < 1e-7),
        'local tilts preserve the angle of each brushstroke');
    }
    garden.onStroke(atPart(prop, 0, 'dry'));
    const erased = paintFaces(prop);
    assert.equal(erased[0].color, '#d4d6c3');
    assert.equal(erased[0].stripes.length, 0);
    assert.equal(erased[1].color, PIGMENTS.blue.color);
    garden.onStroke({ kind: 'splash', x: prop.x, y: prop.y, range: 60, a: 0, pigment: 'green' });
    assert(paintFaces(prop).every(f => f.dots > 0 && f.color === PIGMENTS.green.color), 'speckles stay inside their paint surface');
  }
}
const mushrooms = gardens[0].props.find(p => p.kind === 'mushrooms');
const notes = []; gardens[0].game.sfx = (name, options) => notes.push({ name, options });
gardens[0].update(1); gardens[0].onStroke(atPart(mushrooms, 0, 'green'));
assert(notes.some(n => n.name === 'garden-note' && n.options.note === 0 && n.options.pig === 'green'));
const snapshot = JSON.stringify(gardens[0].props), texts = [];
const ctx = new Proxy({ fillText: text => texts.push(text) }, {
  get: (o, k) => k in o ? o[k] : () => {}, set: (o, k, v) => { o[k] = v; return true; },
});
const random = Math.random;
Math.random = () => { throw Error('Creative drawing cannot consume combat RNG'); };
try { gardens[0].draw(ctx, { x: 0, y: 0, w: 6200, h: 1500, scale: 1 }, 1); }
finally { Math.random = random; }
assert.equal(JSON.stringify(gardens[0].props), snapshot);
assert.equal(texts.length, 0, 'creative scenery reacts visually without completion captions');
assert(gardens.every(g => g.props.length === REPAINT_CAP));

// A mixed palette grows one patch per live hue. Record only colored petals,
// separate from the stones themselves and the clipped stripes above them.
const patch = new RepaintGarden(game(0)), stone = patch.props[3];
const petals = [], flight = [], cluster = patch.clusters[0];
let inFlight = false;
const gardenCtx = new Proxy({
  translate(x, y) { if (x === cluster.x && y === cluster.y) inFlight = true; },
  ellipse(x, y, rx, ry) {
    assert([x, y, rx, ry].every(Number.isFinite));
    if (inFlight) flight.push(this.fillStyle);
    else if (Object.values(PIGMENTS).some(p => p.light === this.fillStyle)) petals.push([this.fillStyle, x, y]);
  }
}, { get: (o, k) => k in o ? o[k] : () => {} });
function sprigs(now) {
  petals.length = 0;
  drawRepaintProp(gardenCtx, stone, now);
  return new Set(petals.map(p => p[0]));
}
assert.equal(sprigs(0).size, 0);
patch.onStroke(atPart(stone, 0, 'red')); patch.onStroke(atPart(stone, 2, 'blue'));
assert.deepEqual(sprigs(1), new Set([PIGMENTS.red.light, PIGMENTS.blue.light]));
const young = JSON.stringify(petals);
patch.update(1); sprigs(1);
assert.notEqual(JSON.stringify(petals), young, 'new flowers unfurl with the existing paint pulse');
patch.onStroke(atPart(stone, 1, 'blue')); patch.onStroke(atPart(stone, 2, 'dry'));
assert.equal(sprigs(1).size, 2, 'blue still grows while a blue stone remains');
patch.onStroke(atPart(stone, 1, 'dry'));
assert.deepEqual(sprigs(1), new Set([PIGMENTS.red.light]));
patch.onStroke(atPart(stone, 0, 'dry'));
assert.equal(sprigs(1).size, 0, 'dry leaves no lingering flowers');
const nearby = { x: 0, y: 400, w: 600, h: 600, scale: 1 };
for (const [i, pigment] of ['red', 'blue', 'green', 'blue'].entries()) {
  const p = patch.props[i];
  patch.onStroke({ kind: 'splash', x: p.x, y: p.y, range: 40, a: 0, pigment });
}
patch.update(.35);
assert.equal(patch.completedClusters, 1);
const beforeFlight = JSON.stringify(patch.props);
patch.draw(gardenCtx, nearby, 1);
for (const key of ['red', 'blue', 'green']) assert(flight.includes(PIGMENTS[key].light), 'butterflies carry the painted palette');
assert.equal(JSON.stringify(patch.props), beforeFlight);
inFlight = false; flight.length = 0;
patch.draw(gardenCtx, { ...nearby, x: -5000 }, 1);
assert.equal(flight.length, 0, 'offscreen gardens are culled');
patch.update(3); patch.draw(gardenCtx, nearby, 4);
assert.equal(flight.length, 0, 'butterflies leave after the one-time cluster bloom');

// Only the final victory restores untouched scenery, without rewriting art.
const finalGame = game(0), finalGarden = new RepaintGarden(finalGame), fills = [];
const colorCtx = new Proxy({}, {
  get: (o, k) => k in o ? o[k] : () => {},
  set: (o, k, v) => { o[k] = v; if (k === 'fillStyle') fills.push(v); return true; },
});
const fullView = { x: 0, y: 0, w: 6200, h: 1500, scale: 1 };
const blankData = JSON.stringify(finalGarden.props);
finalGarden.draw(colorCtx, fullView, 1);
assert(fills.includes('#d4d6c3'), 'untouched parts remain gray during the journey');
finalGame.state = 'end'; finalGame.endKind = 'victory'; finalGame.campaign.complete = true;
fills.length = 0; finalGarden.draw(colorCtx, fullView, 1);
assert(!fills.includes('#d4d6c3'), 'the final victory returns color to every untouched part');
for (const pigment of ['red', 'blue', 'green']) assert(fills.includes(PIGMENTS[pigment].color));
assert.equal(JSON.stringify(finalGarden.props), blankData, 'victory color is a read-only presentation fallback');
const owned = { ...finalGarden.props.find(p => p.kind === 'stones'), parts: [{ x: 0, y: 0, rx: 16, ry: 11, pigment: 'blue' }] };
fills.length = 0; drawRepaintProp(colorCtx, owned, 1, true);
assert(fills.includes(PIGMENTS.blue.color) && !fills.includes(PIGMENTS.red.color), 'personal blue paint overrides the natural red fallback');
finalGame.campaign.complete = false; fills.length = 0; finalGarden.draw(colorCtx, fullView, 1);
assert(fills.includes('#d4d6c3'), 'an intermediate boss victory cannot restore the whole swamp');

export function testCreativePaintGame(Game, makeCanvas) {
  const g = new Game(makeCanvas()); g._beginExpedition();
  const p = g.studio.garden.props.find(p => p.kind === 'mushrooms');
  const original = JSON.stringify(g.save), tuning = JSON.stringify(g.tuning), hp = g.player.hp;
  g.studio.onStroke(atPart(p, 0, 'red')); g.studio.onStroke(atPart(p, 2, 'blue'));
  assert.equal(p.parts[0].pigment, 'red'); assert.equal(p.parts[2].pigment, 'blue');
  assert.equal(JSON.stringify(g.save), original); assert.equal(JSON.stringify(g.tuning), tuning); assert.equal(g.player.hp, hp);
  g._beginExpedition(); assert(g.studio.garden.props.every(prop => prop.parts.every(part => part.pigment === 'dry') && !prop.marks.length));
}
console.log('Creative painting: six part palettes, direction stripes, splash speckles, local erasing, cap notes and bounded quiet rendering PASS');
