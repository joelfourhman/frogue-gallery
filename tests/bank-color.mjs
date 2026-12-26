import assert from 'node:assert/strict';
import { newBankColors, paintBanks, revealProgress, CLEARING } from '../src/logic.js';
import { mulberry32 } from '../src/math.js';
import { World } from '../src/world.js';

for (const width of [5400, 6000, 7200]) {
  const colors = newBankColors(width);
  const first = paintBanks(colors, width, 260, .009);
  assert(first > 0 && first < .02);
  assert(colors[0] > colors[1] && colors[1] > colors[2] && !colors[3]);
  assert.equal(colors.at(-1), 0);
  for (let x = 0; x <= width; x += 40) paintBanks(colors, width, x, .009);
  assert(colors.every(x => x > 0 && x <= 1));
  for (let x = 0; x <= width; x += 300) paintBanks(colors, width, x, 1);
  assert(colors.every(x => x === 1));
}

// A whole fight at the bell cannot color the far shore.
const w = new World(mulberry32(7), 7);
const bell = CLEARING.x;
for (let i = 0; i < 240; i++) w.restoreColor(.009, bell);
const earned = revealProgress(w.worldColorSat());
assert(earned > .1 && earned < .25);
assert.equal(w.bankColors.at(-1), 0);
const sheet = w._paintedWater();
assert.equal(w._bankDirty, false);
w.restoreColor(.025, bell);
assert.equal(w._bankDirty, false, 'stationary splashes on a finished bank skip mask work');
w.restoreColor(.025, 2200);
assert(w._bankDirty && revealProgress(w.worldColorSat()) > earned);
assert.equal(w._paintedWater(), sheet, 'one wash reused for the whole journey');
w.restoreColor(1);
assert.equal(w.worldColorSat(), 1, 'a departing guardian can still fill the whole region');
console.log('Local color, bounded redraw and guardian restoration PASS');
