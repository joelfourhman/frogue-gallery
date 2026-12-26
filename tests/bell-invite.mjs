import assert from 'node:assert/strict';
import { OpeningEncounter } from '../src/encounter.js';
import { CLEARING, makeTuning } from '../src/logic.js';

const strike = { x: CLEARING.x - 55, y: CLEARING.y, range: 74, a: 0, pigment: 'red', kind: 'swipe' };
function setup() {
  const g = {
    cw: 1280, ch: 800, runBiome: 'swamp', options: {}, input: { mouse: {} },
    player: { alive: true, x: 260, y: CLEARING.y }, studio: { studies: [{ step: 0 }] },
    world: { collideCircle: (x, y) => [x, y] }, enemies: [], tuning: makeTuning(),
    _tutorialActive: () => false, _usesGamepad: () => false, sfx() {},
  };
  return { g, bell: new OpeningEncounter(g), mouse: g.input.mouse };
}

{
  const { g, bell } = setup(), labels = [];
  const ctx = new Proxy({ fillText: text => labels.push(text) }, {
    get: (target, key) => target[key] ?? (() => {}),
  });
  const draw = () => {
    labels.length = 0;
    bell.drawWorld(ctx, { x: 0, w: 1280, scale: 1 });
    bell.drawHint(ctx);
    return labels.join(' ');
  };
  assert.equal(draw(), '', 'no second activity advertised at spawn');
  g.player.x = 819;
  assert(bell.nearby);
  assert.equal(draw(), '', 'the pond still owns its hint on the approach');
  g.studio.studies[0].step = 3;
  assert.match(draw(), /Move closer to the bell/);
  g.studio.studies[0].step = 0;
  g.player.x = 820;
  assert.match(draw(), /Move closer to the bell/);
  g.player.x = strike.x;
  assert.match(draw(), /Left-click the bell/);
  g._usesGamepad = () => true;
  assert.match(draw(), /press RT/);
  assert.doesNotMatch(draw(), /click/i);
}

for (const kind of ['swipe', 'splash']) {
  const { g, bell, mouse } = setup();
  const held = kind === 'swipe' ? 'lDown' : 'rDown';
  mouse[held] = true;
  bell.update(.1);
  g.player.x = strike.x;
  bell.update(.1);
  if (kind === 'splash') mouse.rDown = false;
  assert.equal(bell.onStroke({ ...strike, kind }), false, 'carried ' + kind + ' cannot ring the bell');
  assert.equal(bell.phase, 'ready');
  mouse[held] = false;
  bell.update(.1);
  mouse[held] = true;
  if (kind === 'splash') { bell.update(.6); mouse.rDown = false; }
  assert(bell.onStroke({ ...strike, kind }), 'fresh ' + kind + ' works on its first hit');
}

{
  const { g, bell, mouse } = setup();
  mouse.lDown = true; bell.update(.1);
  g.player.x = strike.x;
  mouse.lPressed = true;
  assert(bell.onStroke(strike), 'a release and fresh click between frames must still work');
}
console.log('Bell invitation: pond priority, controller prompt, carried paint and deliberate activation PASS');
