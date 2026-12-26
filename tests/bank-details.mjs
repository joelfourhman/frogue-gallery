import assert from 'node:assert/strict';
import { World } from '../src/world.js';

// Sample each curved edge, including the gaps between the lobes. Normalized
// art is drawn at radius 40 and scaled to match each collision circle.
const world = Object.create(World.prototype);
let px, py, samples = 0;
const path = {
  beginPath() {}, closePath() {},
  moveTo(x, y) { px = x; py = y; },
  quadraticCurveTo(cx, cy, x, y) {
    for (let i = 1; i <= 10; i++) {
      const t = i / 10, s = 1 - t;
      const r = Math.hypot(s*s*px + 2*s*t*cx + t*t*x, s*s*py + 2*s*t*cy + t*t*y);
      assert.ok(Math.abs(r - 40) <= 3.6, 'solid scenery should follow its collision circle');
      samples++;
    }
    px = x;
    py = y;
  },
};
for (const kind of [0, 1]) {
  for (let i = 0; i < 50; i++) world._bankContour(path, kind, i * 53 % 997);
}
assert.ok(samples > 5000);

const view = { x: 0, y: 0, w: 400, h: 300, scale: 2 };
world.obstacles = [
  { x: 20, y: 42, r: 22, seed: 53, kind: 0 },
  { x: 110, y: 50, r: 48, seed: 106, kind: 1 },
  { x: 321, y: 0, r: 40, seed: 159, kind: 1 },
];
function frame(now) {
  const calls = [];
  const ctx = new Proxy({}, { get: (_, op) => (...args) => {
    assert.ok(args.every(Number.isFinite));
    calls.push([op, ...args]);
  } });
  world.drawObstacles(ctx, view, 0.25);
  world._drawLilyPad(ctx, { x: 65, y: 90, r: 58 }, 0.25, now);
  assert.deepEqual(calls.filter(c => c[0] === 'translate'),
    [['translate', 20, 42], ['translate', 110, 50], ['translate', 65, 90]]);
  assert.equal(calls.filter(c => c[0] === 'save').length, calls.filter(c => c[0] === 'restore').length);
  return calls;
}
const first = frame(0);
assert.deepEqual(frame(0), first, 'a seeded scene has stable strokes');
assert.notDeepEqual(frame(2), first, 'lily pads drift with time');
