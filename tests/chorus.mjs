import assert from 'node:assert/strict';
import { CHORUS, STUDIO, chorusLanding, chorusTouches, guardianContact, studyNode, freshSave } from '../src/logic.js';
import { spawnEnemy } from '../src/enemies.js';

function finishChoir(g) {
  const pond = g.studio.studies.find(s => s.id === 'rain-choir');
  for (const color of pond.colors) {
    const node = studyNode(pond);
    g.player.x = node.x - 40; g.player.y = node.y;
    for (let j = 0; j < STUDIO.coats; j++) {
      assert(!g.studio.froglet);
      g.studio.onStroke({ kind: 'swipe', x: g.player.x, y: g.player.y, a: 0, range: 74, pigment: color });
    }
  }
  assert.equal(pond.step, 3);
  assert(g.studio.froglet && g.studio.unlocked, 'works even if First Light was skipped');
}

export function testChorus(Game, makeCanvas) {
  for (const hz of [30, 60, 120, 144]) {
    const g = new Game(makeCanvas());
    g.save = freshSave(); g._beginExpedition();
    finishChoir(g);
    const p = g.player, s = g.studio;
    g.enemies = []; g.spawnT = 999;
    p.pigment = 'red'; p.aimA = 0;
    g.input.keys.add('d'); g.input.kb.add(' '); g.input.mouse.lDown = true;
    g._updateExpedition(1 / hz); g.input.endFrame();
    const drop = s.froglet.drop;
    assert(drop && drop.x > p.x + 180 && drop.pigment === 'red');
    g._drawAll();
    const bug = spawnEnemy('beetle', drop.x, drop.y, g.tuning);
    const moth = spawnEnemy('moth', drop.x, drop.y, g.tuning);
    const far = spawnEnemy('beetle', drop.x + 122, drop.y, g.tuning);
    const original = [bug.hp, moth.hp, far.hp];
    const cooldown = g.paint.splashCd;
    assert(!chorusTouches(drop, { ...bug, burrower: true, phase: 'recover' }));
    assert(!chorusTouches(drop, { ...bug, _practice: true }));
    g.enemies = [bug, moth, far];
    p.pigment = 'green'; p.hopDir = [-1, 0]; g._hopStart = false;
    g.input.mouse.lDown = false;
    const count = s.seen;
    for (let i = 0; i < hz; i++) {
      if (i / hz < CHORUS.flight - .05) assert.equal(bug.hp, original[0]);
      s.update(1 / hz);
    }
    assert.equal(bug.status?.type, 'burn');
    assert(bug.hp < original[0]);
    assert.deepEqual([moth.hp, far.hp], original.slice(1));
    assert.equal(s.seen, count, 'the reply never forges a player stroke');
    assert.equal(g.paint.splashCd, cooldown);
    assert.equal(s.froglet.drop, null);
    assert.equal(g.paint.trails.filter(t => t.ring && t.r === CHORUS.radius).length, 1);
    g._hopStart = true; p.hopT = .18;
    s.update(.01); assert(!s.froglet.drop, 'a plain hop is quiet');
    p.pigment = 'dry'; g.input.mouse.lDown = true;
    s.update(.01); assert(!s.froglet.drop, 'an eraser cannot fire a drop');
    p.pigment = 'blue'; s.update(.01); assert(s.froglet.drop);
    g._endRun('victory'); g._campChoice = 'power';
    assert(g._descendCampaign());
    assert(g.studio.froglet && !g.studio.froglet.drop, 'only the singer travels through camp');
    g._beginExpedition();
    assert(!g.studio.froglet, 'start each journey fresh');
  }

  const g = new Game(makeCanvas());
  g._beginExpedition(false, { campaignFloor: 1 });
  const h = g.heron;
  const drop = { x: h.x, y: h.y, pigment: 'blue' };
  const hp = h.hp;
  h._intro = 0; h.phase = 'burrowed';
  assert(!g._paintGuardians('echo', drop, 'blue'));
  h.phase = 'surfaced';
  assert(!g._paintGuardians('echo', { ...drop, x: h.x + CHORUS.radius + 31 }, 'blue'));
  assert(g._paintGuardians('echo', drop, 'blue'));
  assert.equal(h.hp, hp - g.tuning.swipeDamage, 'echo strength is a single swipe');
  const apex = { ...h, hp: 1, maxHp: 200, wyrm: false, umbra: true };
  assert(!guardianContact(apex, drop, g.tuning, 'echo', g.world.w, false));
  assert(guardianContact(apex, drop, g.tuning, 'echo', g.world.w, true));
  assert.equal(chorusLanding({ x: 10, y: 400, hopDir: [-1, 0], pigment: 'blue' }, g.world).x, 0);
  console.log('Rain Choir froglet, delayed color, camp carry and exposed guardians PASS');
}
