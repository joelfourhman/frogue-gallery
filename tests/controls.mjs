import assert from 'node:assert/strict';
import { Player } from '../src/player.js';
import { makeTuning } from '../src/logic.js';

export function testControls(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g.options.gamepad = 'auto';
  g._beginExpedition();
  g.spawnT = 999;
  const pad = { id: 'controls', axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  const tick = (count = 1, ...buttons) => {
    pad.buttons.forEach((button, i) => { button.pressed = buttons.includes(i); });
    for (let i = 0; i < count; i++) g._frame(g.last + 1000 / 60);
  };
  const original = navigator.getGamepads;
  try {
    navigator.getGamepads = () => [pad];
    g.player.pigment = 'blue';
    tick(36, 1); // B
    assert.equal(g.player.splashCharge, 1);
    g.player.hopBuffer = 0.1;
    tick(3, 1, 9); // hold B, then Start
    assert(g.paused, 'a held splash cannot immediately back out of pause');
    assert.equal(g.player.splashCharge, 0);
    assert.equal(g.player.hopBuffer, 0);
    assert.equal(g.input.mouse.rDown, false);
    tick();
    tick(3, 0); // release B in the menu, hold A to resume
    assert(!g.paused);
    assert.equal(g.player.pigment, 'blue', 'confirming Resume does not select red');
    assert.equal(g.paint.splashCd, 0, 'releasing in pause cannot fire after resume');
    tick(2, 9);
    assert(g.paused);
    tick();
    tick(2, 9);
    assert(!g.paused, 'a new Start press resumes exactly once');
    tick();
    tick(1, 9);
    tick(36, 1); // B resumes, keep holding it through a full charge interval
    assert(!g.paused);
    assert.equal(g.player.splashCharge, 0, 'Back cannot become a new held splash');
    tick();
    tick(36, 1);
    tick();
    assert(g.paint.splashCd > 0, 'a fresh press still charges and fires');

    for (const [key, sign] of [['ArrowUp', -1], ['ArrowDown', 1]]) {
      pad.axes[1] = -sign;
      tick();
      g.input._kd({ key, preventDefault() {} });
      tick();
      assert.deepEqual(g.input.moveVec(), [0, sign], key + ' overrides an opposing stick');
      g.input._ku({ key });
      tick();
      assert.deepEqual(g.input.moveVec(), [0, -sign], 'stick regains control on release');
    }
    pad.axes[1] = 0;
    tick(1, 7);
    tick(1, 7, 8); // RT held while opening sketchbook
    assert(g._bookOpen);
    tick(3, 7, 1);
    assert(!g._bookOpen && !g.input.mouse.lDown, 'RT needs a new press after leaving the book');
    tick();
    tick(1, 7);
    assert(g.input.mouse.lDown);

    navigator.getGamepads = () => [];
    tick();
    assert(!g.input.mouse.lDown);
    // Mouse fallback has no pointerlockchange event to release held inputs.
    g.input._md({ clientX: 700, clientY: 400, button: 2 });
    tick(4);
    assert(g.player.splashCharge > 0);
    g.input.kb.add('p');
    tick();
    assert(g.paused && !g.input.mouse.rDown && g.player.splashCharge === 0);
    g.input._md({ clientX: g.cw / 2, clientY: g.ch / 2 + 26, button: 0 });
    tick(2);
    assert(!g.paused && !g.input.mouse.lDown, 'clicking Resume cannot leave the brush held');
  } finally {
    if (original === undefined) delete navigator.getGamepads;
    else navigator.getGamepads = original;
  }

  const tuning = makeTuning();
  const still = { moveVec: () => [0, 0], pressed: () => false, mouse: { worldX: 60, worldY: 0 } };
  const world = { collideCircle: (x, y) => [x, y], pigmentAt: () => ({}) };
  for (const hz of [30, 60, 144, 240]) {
    const p = new Player(0, 0, tuning);
    let peak = 1;
    for (let i = 0; i < 4 * hz; i++) {
      p.update(1 / hz, still, tuning, world);
      peak = Math.max(peak, p.squash);
    }
    assert(peak > 1.02 && peak <= 1.024, 'idle breath stays subtle at ' + hz + ' Hz');
  }
}
