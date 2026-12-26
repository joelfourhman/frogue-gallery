import assert from 'node:assert/strict';
import { OWL, paintMoon, normalizeSketchbook, migrateSave, lanternState, UMBRA_WYRM } from '../src/logic.js';

const stroke = { kind: 'swipe', x: OWL.x - 100, y: OWL.y, a: 0, range: 74, pigment: 'red' };
for (const change of [{ x: 0 }, { a: Math.PI }, { kind: 'hop' }, { pigment: 'dry' },
  { range: 0 }, { x: NaN }, { pigment: 'gold' }]) {
  assert.equal(paintMoon([], { ...stroke, ...change }), false);
}
for (const hues of [['red', 'blue', 'green'], ['green', 'red', 'blue'], ['blue', 'green', 'red']]) {
  const colors = [];
  for (const pigment of hues) {
    assert(paintMoon(colors, { ...stroke, pigment }));
    assert(!paintMoon(colors, { ...stroke, pigment }));
  }
  assert.deepEqual(colors, hues);
}

export function testOwl(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  for (let campaignFloor = 0; campaignFloor < 3; campaignFloor++) {
    g._beginExpedition(false, { campaignFloor });
    assert(!g.studio.owl);
  }
  g._beginExpedition(false, { campaignFloor: 3 });
  const s = g.studio, owl = s.owl, p = g.player, h = g.heron;
  assert(h.umbra);
  assert(s.garden.props.every(q => Math.hypot(OWL.x - q.x, OWL.y - q.y) > 90));
  p.x = g.cam.x = stroke.x; p.y = g.cam.y = stroke.y;
  s.onStroke(stroke); s.onStroke(stroke); s.onStroke({ ...stroke, pigment: 'green' });
  s.update(.1); g._drawAll();
  assert(!owl.bonded);
  s.onStroke({ ...stroke, kind: 'splash', pigment: 'blue' });
  s.onStroke(stroke);
  assert(owl.bonded && owl.hue === 'blue');
  const page = migrateSave(JSON.parse(JSON.stringify(g.save))).sketchbook.find(q => q.id === s.id);
  assert.equal(page.owl, 'blue');
  for (const change of [{ biome: 'reeds' }, { owl: 'dry' }, { owl: ['blue'] }]) {
    assert.equal(normalizeSketchbook([{ ...page, ...change }])[0].owl, undefined);
  }
  g.options.shake = false;
  p.x = 6450; p.y = 1240;
  s.update(.1);
  assert.equal(owl.t, 0);
  assert.equal(owl.x, p.x - 49);
  h._intro = 0;
  const threshold = h.maxHp * UMBRA_WYRM.deepDarkPhase;
  g.lantern = lanternState(0);
  h.hp = threshold + 1; g._updateUmbra(1 / 60);
  assert(!owl.spent && !g.lantern.lit, 'save the spark for the deep dark');
  h.hp = threshold; g.lantern = lanternState(.1, false); g._updateUmbra(1 / 60);
  assert(!owl.spent && !g.lantern.lit, 'do not override the player shutter');
  g.lantern = lanternState(.00001, true); g._updateUmbra(1 / 60);
  assert(owl.spent && g.lantern.lit);
  assert.equal(g.lantern.fuel, OWL.fuel);
  assert(g._lanternEasedR > 80 && g.lantern.lightFactor > 0);
  g.lantern = lanternState(0); g._updateUmbra(1 / 60);
  assert(!g.lantern.lit && g.lantern.fuel === 0, 'one spark per friend');
  g._beginExpedition(false, { campaignFloor: 3 });
  assert(!g.studio.owl.bonded && !g.studio.owl.spent);
  console.log('Lantern owl, three-color moon, portrait and single deep-dark rescue PASS');
}
