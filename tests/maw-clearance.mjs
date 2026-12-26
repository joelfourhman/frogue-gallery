import assert from 'node:assert/strict';
import { REEDS_DARK_LANTERN, UMBRA_WYRM, umbrSurfacePoint, makeTuning } from '../src/logic.js';
import { mulberry32, TAU } from '../src/math.js';
import { Player } from '../src/player.js';
import { World } from '../src/world.js';

const dark = { reeds: true, blackReeds: true };

function checkArena(seed) {
  const world = new World(mulberry32(seed), seed % 99991, dark);
  world.prepareFinalBank();
  const frog = new Player(0, 0, makeTuning());
  const maws = Array.from({ length: UMBRA_WYRM.surfacePoints }, (_, i) => umbrSurfacePoint(null, i, world.w));
  const lamps = world.restSpots.slice(-2);
  assert.deepEqual(lamps.map(s => [s.x, s.y]), [[6300, 1000], [6900, 1000]]);

  // Moss may sprout a solid reed off-center from its soil. Try every patch
  // before checking the same collision query used by normal movement.
  for (const s of world.soil) world.splat(s.x, s.y, 'green', 10, true);
  world.update(1);
  assert(world.reeds.some(r => r.h >= 0.5), 'Moss still grows outside the arena');
  function clear(x, y) {
    const [cx, cy] = world.collideCircle(x, y, frog.r);
    assert(cx === x && cy === y, 'obstruction on seed ' + seed + ' at ' + x + ', ' + y);
  }
  for (const [x, y] of [...maws, ...lamps.map(s => [s.x, s.y])]) {
    clear(x, y);
    for (let i = 0; i < 16; i++) {
      const a = TAU * i / 16, r = REEDS_DARK_LANTERN.restSpotRadius;
      clear(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
  }
  for (const [x, y] of maws) for (const lamp of lamps) {
    for (let i = 0; i <= 64; i++) clear(x + (lamp.x - x) * i / 64, y + (lamp.y - y) * i / 64);
  }
}

export function testMawClearance(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g._beginExpedition(false, { campaignFloor: 3 });
  const rocks = g.world.obstacles.slice(), soil = g.world.soil.slice();
  g.world.prepareFinalBank();
  assert.deepEqual(g.world.obstacles, rocks);
  assert.deepEqual(g.world.soil, soil);
  // Compare against the same terrain rolls with just the arena trim skipped.
  const rng = mulberry32(17), baseline = mulberry32(17);
  const raw = new World(baseline, 17, dark), world = new World(rng, 17, dark);
  world.prepareFinalBank();
  assert.equal(rng(), baseline(), 'arena clearance consumes no terrain rolls');
  for (const key of ['obstacles', 'soil']) {
    const earlier = o => o.x < 5900;
    assert.deepEqual(world[key].filter(earlier), raw[key].filter(earlier));
  }
  for (const key of ['pads', 'veg', 'fireflies', 'restSpots']) assert.deepEqual(world[key], raw[key]);

  // Keep the splat particles and player blink off the smoke suite's stream.
  const random = Math.random;
  try {
    Math.random = mulberry32(700);
    // Two observed obstructions, then a spread of other generated layouts.
    for (const seed of [335955508, 511071753]) checkArena(seed);
    for (let seed = 1; seed <= 24; seed++) checkArena(seed);
  } finally {
    Math.random = random;
  }
}
