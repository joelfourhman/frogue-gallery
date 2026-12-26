// The victory pond borrows drawings and colors, never living entities.
import assert from 'node:assert/strict';
import { campaignRewardOffers, OWL } from '../src/logic.js';
import { Reunion } from '../src/reunion.js';

const friends = Object.freeze({
  snail: Object.freeze(['red', 'dry', 'blue']), butterfly: Object.freeze(['red', 'blue', 'green']),
  koi: Object.freeze(['green', 'red', 'blue']), newt: true, owl: 'green',
  dragonfly: Object.freeze(['red', 'blue']), froglet: true, moth: true,
});
const notes = [], held = new Uint8Array(16), mouse = { x: 640, y: 400 };
const input = { mouse, kb: new Set(), mouseMoved: false };
const g = { endT: 2, cw: 1280, input, options: {}, _gp: { connected: true, held },
  sfx: (name, options) => notes.push([name, options]) };

function draw(pond) {
  const ops = [];
  let depth = 0;
  const ctx = new Proxy({}, {
    get: (_, name) => (...args) => {
      if (name === 'save') depth++;
      if (name === 'restore') assert.ok(--depth >= 0);
      assert.ok(args.every(x => typeof x !== 'number' || Number.isFinite(x)), String(name));
      assert.notEqual(name, 'fillText');
      ops.push([name, ...args]);
    },
    set: (_, name, value) => { ops.push([name, value]); return true; },
  });
  const before = JSON.stringify(pond);
  pond.draw(g, ctx);
  assert.equal(JSON.stringify(pond), before);
  assert.equal(depth, 0);
  return ops;
}

const empty = new Reunion({ owl: false, unrelated: true });
empty.update(g);
assert.deepEqual(draw(empty), []);
for (const [name, value] of Object.entries(friends)) {
  const single = new Reunion({ [name]: value });
  assert.deepEqual(single.guests.map(v => v.kind), [name]);
  assert.ok(draw(single).length > 0);
}
const pond = new Reunion(friends);
const colors = pond.guests.map(v => v.colors.slice());
assert.equal(pond.guests.length, 8);
const portrait = draw(pond);
assert.deepEqual(draw(pond), portrait);
g.endT = .84;
assert.notDeepEqual(draw(pond), portrait);
assert.equal(notes.length, 0);
g.endT = 2;
const advance = (dt = .2) => { g.endT += dt; pond.update(g, dt); };
// A held button from the fight cannot start a wave. End buttons keep their clicks.
held[2] = 1; mouse.y = 610; mouse.lPressed = true; advance();
assert.equal(mouse.lPressed, true); assert.equal(notes.length, 0);
held.fill(0); mouse.lPressed = false; mouse.y = 82; mouse.x = 595;
input.mouseMoved = true; advance();
assert.equal(pond.focus, 3);
assert.equal(notes[0][0], 'garden-note');
input.mouseMoved = false; advance();
assert.equal(notes.length, 1);
mouse.lPressed = true; advance();
assert.equal(pond.guests[3].ink, 'green');
assert.equal(pond.guests[0].ink, 'red');
mouse.lPressed = false; advance(.17);
assert.equal(pond.guests[4].ink, 'green');
assert.equal(pond.guests[0].ink, 'red');
advance(1);
assert.ok(pond.guests.every(v => v.ink === 'green'));
assert.equal(pond.wash, null);
input.kb.add('arrowleft'); input.kb.add('1'); advance();
assert.equal(pond.focus, 2); assert.equal(pond.guests[2].ink, 'red');
assert.equal(input.kb.size, 2);
input.kb.clear(); held[15] = held[2] = 1; advance();
assert.equal(pond.focus, 3); assert.equal(pond.guests[3].ink, 'blue');
const count = notes.length;
advance(); advance();
assert.equal(pond.focus, 3); assert.equal(notes.length, count);
held.fill(0); g.options.shake = false; input.kb.add('1'); advance();
assert.ok(pond.guests.every(v => v.ink === 'red'));
const quiet = draw(pond);
input.kb.clear(); advance(60);
assert.deepEqual(draw(pond), quiet);
assert.deepEqual(pond.guests.map(v => v.colors), colors);
assert.equal(notes.length, count + 1);
console.log('Victory reunion: earned guests, brush ripple, input ownership and still portrait passed.');

export function testReunion(Game, makeCanvas) {
  const game = new Game(makeCanvas());
  game._beginExpedition();
  const step = () => {
    game._endRun('victory');
    assert.equal(game.state, 'camp');
    assert.equal(game.reunion, null);
    game._campChoice = campaignRewardOffers(game.campaign)[0].id;
    assert(game._descendCampaign());
  };
  const dab = (a, pigment) => game.studio.onStroke({ kind: 'swipe', x: 260, y: 750, a: a * Math.PI / 180, range: 74, pigment });
  dab(-35, 'red'); dab(-24, 'blue'); dab(-8, 'green');
  const wash = (prop, pigment) => game.studio.onStroke({ kind: 'splash', x: prop.x, y: prop.y, a: 0, range: 64, pigment });
  const plant = kind => game.studio.garden.props.find(p => p.kind === kind);
  wash(plant('lily'), 'dry');
  wash(plant('mushrooms'), 'green');
  step();
  assert.deepEqual(game.friends.butterfly, ['green', 'blue', 'red']);
  assert.deepEqual(game.friends.snail, ['green', 'green', 'green']);
  const wings = game.friends.butterfly;
  wash(plant('reeds'), 'blue');
  step();
  assert.equal(game.friends.dragonfly[0], 'blue');
  assert.equal(game.friends.butterfly, wings);
  game.world.mothFlower.resting = true;
  step();
  for (const hue of ['green', 'red', 'blue']) wash(OWL, hue);
  game._endRun('victory');
  game._drawAll();
  assert.equal(game.endKind, 'victory');
  const list = game.reunion.guests;
  for (const kind of ['dragonfly', 'snail', 'butterfly', 'moth', 'owl']) assert(list.some(v => v.kind === kind));
  assert(!list.some(v => v.kind === 'newt'), 'unpainted pool earns no guest');
  assert.equal(list.find(v => v.kind === 'owl').colors[0], 'blue');
  assert.equal(game.save.friends, undefined);
  game._beginExpedition();
  assert.deepEqual(game.friends, {});
  assert.equal(game.reunion, null);
  game._endRun('defeat');
  assert.equal(game.reunion, null);
}
