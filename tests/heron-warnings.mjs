import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { Player } from '../src/player.js';
import { bossStep, heronWarning, heronStrike, makeTuning, MID_HERON } from '../src/logic.js';

const tuning = makeTuning();
const view = { left: 0, right: 1200, playerX: 720 };
const moved = { left: 240, right: 1440, playerX: 380 };
function bird(mid = false) {
  return { x: 500, y: 700, hp: 100, maxHp: 100, phase: 1, state: 'idle', stateT: 0,
    summonT: 9, mid, ...(mid && { maxPhase: MID_HERON.maxPhase, contactDmg: MID_HERON.contactDmg }) };
}

// Drive a particular move, then restore the caller's seeded stream untouched.
function start(h, roll, side = 0.9) {
  const saved = Math.random;
  let first = true;
  try {
    Math.random = () => { if (!first) return side; first = false; return roll; };
    bossStep(h, 0, view, tuning, 0);
  } finally { Math.random = saved; }
}

function checkImpact(h, move, warning, damage) {
  const strike = heronStrike(h, move, 15);
  assert.deepEqual(strike, { x: warning.x, y: warning.y, r: warning.r, damage }, move);
  const p = new Player(warning.x + warning.r + 1, warning.y, tuning);
  const game = { player: p, tuning, addShake() {}, sfx() {} };
  const hit = () => Game.prototype._hitPlayerFromHeron.call(game, h, move);
  hit();
  assert.equal(p.hp, p.maxHp, move + ' cannot hurt outside the marker');
  p.x -= 2;
  hit();
  assert.equal(p.hp, p.maxHp - damage, move + ' connects just inside the marker');
  assert(p.alive, 'a full-health frog survives any one normal strike');
}

for (const mid of [false, true]) {
  const scoop = bird(mid);
  start(scoop, 0.1);
  const spot = heronWarning(scoop, 15);
  bossStep(scoop, scoop.stateT, moved);
  checkImpact(scoop, 'scoop', spot, mid ? 5 : 6);

  for (const side of [0.1, 0.9]) {
    const sweep = bird(mid);
    start(sweep, 0.5, side);
    const wing = heronWarning(sweep, 15);
    assert.equal(Math.sign(wing.x - sweep.x), side < 0.5 ? -1 : 1);
    bossStep(sweep, sweep.stateT, moved);
    checkImpact(sweep, 'sweep', wing, mid ? 4 : 5);
  }

  const dive = bird(mid);
  start(dive, 0.7);
  const landing = heronWarning(dive, 15);
  assert.equal(landing.x, view.playerX);
  bossStep(dive, dive.stateT, moved);
  bossStep(dive, 0.25, moved);
  assert.equal(heronWarning(dive, 15).x, landing.x, 'dive cannot retarget upon takeoff');
  assert(heronWarning(dive, 15).progress > landing.progress);
  assert(bossStep(dive, 0.26, moved).includes('slam'));
  assert.equal(dive.x, landing.x);
  checkImpact(dive, 'slam', landing, 6);
}

const lunge = bird();
start(lunge, 0.95);
const lane = heronWarning(lunge, 15);
assert.equal(lane.toX, view.right - 60);
bossStep(lunge, lunge.stateT, moved);
checkImpact(lunge, 'storm-lunge', lane, 6);
bossStep(lunge, 0.56, moved);
assert.equal(lunge.x, lane.toX, 'the camera cannot stretch a committed lunge');

const leap = { ...bird(), hp: 29 };
start(leap, 0.13);
const target = heronWarning(leap, 15);
bossStep(leap, leap.stateT, moved);
assert.equal(heronWarning(leap, 15).x, target.x, 'the sole landing marker stays through flight');
assert(bossStep(leap, 0.5, moved).includes('landing'));
checkImpact(leap, 'landing', target, 6);

const capped = { ...bird(true), hp: 29 };
start(capped, 0.5);
assert.equal(capped.phase, 2, 'a large hit cannot give the Painted Heron a third phase');
const interrupted = bird();
start(interrupted, 0.7);
bossStep(interrupted, interrupted.stateT, view);
bossStep(interrupted, 0.25, view);
interrupted.awakened = true;
interrupted.awakenedT = 3;
bossStep(interrupted, 0.02, view);
assert.equal(heronWarning(interrupted, 15), null);
assert.equal(interrupted.diveH, 0, 'an interrupted dive cannot leave the Heron suspended');
console.log('HERON WARNINGS PASSED: committed targets, impact radii, damage, phase caps and interruption.');
