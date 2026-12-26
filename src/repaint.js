// Freely repaintable scenery. Color is run-local decoration, never currency,
// a puzzle requirement or collision. Fixed pools; no gameplay RNG consumption.
import { OWL, MID_HERON, PIGMENTS, strokeTouches, isGuidedMoth } from './logic.js';
import { Dragonflies } from './dragonflies.js';
import { TAU } from './math.js';
import { centerText, uiFont, paperPanel, paperEnd, INK } from './ui.js';

export const REPAINT_CAP = 64;
export const REPAINT_MARK_CAP = 8;
const KINDS = ['lily', 'mushrooms', 'flowers', 'stones'];
const DEEP_KINDS = ['lanterns', 'reeds', 'mushrooms', 'lily'];
const NATURAL_PALETTE = ['red', 'blue', 'green'];
const LILY_FLIGHT = 3.6;
const SNAIL_WALK = 43, SNAIL_BANK = 57;
const NAMES = { lily: 'water lilies', mushrooms: 'mushrooms', flowers: 'wildflowers', stones: 'smooth stones',
  lanterns: 'hanging lanterns', reeds: 'whisper reeds' };

// Both kinds of painting share the bottom of the screen. Leave the arena
// clear through the guardian's exit, and let the optional heron be bypassed.
export function paintingHintBlocked(g) {
  const mid = g.midHeron, p = g.player;
  return g.heron?._intro <= 0 ||
    (mid?._active && mid.hp > 0 && Math.hypot(mid.x - p.x, mid.y - p.y) < MID_HERON.trigger) ||
    g.enemies?.some(e => !e.dead && !isGuidedMoth(e) && Math.hypot(e.x - p.x, e.y - p.y) < 240);
}

// Fixed editable pieces follow the drawn silhouettes, not a large prop hitbox.
export function repaintParts(kind, seed = 0) {
  const part = (x, y, rx, ry) => ({ x, y, rx, ry, pigment: 'dry' });
  if (kind === 'lily') return Array.from({ length: 6 }, (_, i) => part(Math.cos(i * TAU / 6) * 14, -4 + Math.sin(i * TAU / 6) * 11, 13, 6));
  if (kind === 'mushrooms') return [-1, 0, 1].map(i => part(i * 23, i === 0 ? -16 : 0, i === 0 ? 19 : 14, i === 0 ? 12 : 9));
  if (kind === 'flowers') return Array.from({ length: 4 }, (_, i) => part((i - 1.5) * 17, -12 - Math.sin(i * 2 + seed) * 8, 10, 10));
  if (kind === 'reeds') return Array.from({ length: 5 }, (_, i) => part((i - 2) * 12, -24 - (i % 3) * 13, 5, 13));
  if (kind === 'lanterns') return [-1, 0, 1].map(i => part(2 + i * 11, -22, 5.5, 20));
  return [-1, 0, 1].map((i, n) => part(i * 20, n % 2 * 9, 16, 11));
}

export function repaintTargets(prop, stroke) {
  if (stroke.kind === 'splash') return prop.parts.map((p, i) =>
    strokeTouches(stroke, prop.x + p.x, prop.y + p.y, Math.min(p.rx, p.ry)) ? i : -1).filter(i => i >= 0);
  const dx = Math.cos(stroke.a), dy = Math.sin(stroke.a);
  let selected = -1, best = Infinity;
  for (let i = 0; i < prop.parts.length; i++) {
    const p = prop.parts[i], x = prop.x + p.x - stroke.x, y = prop.y + p.y - stroke.y;
    if (!strokeTouches(stroke, prop.x + p.x, prop.y + p.y, Math.min(p.rx, p.ry))) continue;
    const score = Math.abs(x * dy - y * dx) * 4 + Math.abs(stroke.range - x * dx - y * dy) * .12;
    if (score < best) { best = score; selected = i; }
  }
  return selected < 0 ? [] : [selected];
}

export class RepaintGarden {
  constructor(game, studies = []) {
    this.game = game;
    this.props = [];
    // Keep the last visitor of each kind, even if its plant is later erased.
    this.visitors = {};
    this.clusters = [];
    this.soundT = 0;
    const deep = game.campaign?.floor > 0 && game.campaign.floor < 4 &&
      ['reeds', 'blackReeds', 'reeds-dark'].includes(game.runBiome);
    // Every campaign floor has a bounded painting trail. Legacy standalone
    // diagnostic modes keep their original scenery and gameplay RNG stream.
    if ((!deep && game.runBiome !== 'swamp') || game.challenge || game.options.wander) return;
    this.dragonflies = deep ? new Dragonflies(game) : null;
    for (let i = 0; i < REPAINT_CAP; i++) {
      const cluster = Math.floor(i / 4), j = i % 4;
      let x = deep ? 345 + cluster * (game.world.w - 1550) / 15 + j * 38
        : cluster === 0 ? 345 + j * 48 : 870 + (cluster - 1) * 287 + j * 38;
      let y = (deep ? 630 : 750) + (j % 2 ? 1 : -1) * (66 + (cluster % 3) * 31);
      // A petal is already inside the starting swipe arc. A first click can
      // change the scene before the player has learned to move.
      if (!deep && i === 0) { x = 328; y = 728; }
      // Leave the numbered teaching ponds visually separate from free painting.
      for (const study of studies) if (Math.hypot(x - study.x, y - study.y) < 230) y += y < study.y ? -165 : 165;
      if (game.blackReeds && Math.hypot(x - OWL.x, y - OWL.y) < 155) y = OWL.y + 150;
      if (game.world.collideCircle) [x, y] = game.world.collideCircle(x, y, 28, true);
      const kind = deep ? DEEP_KINDS[j] : KINDS[j], seed = i * 1.73;
      this.props.push({ x, y, cluster, kind, pigment: 'dry', pulse: 0, seed, r: 27,
        parts: repaintParts(kind, seed), marks: [], brushA: 0, note: -1 });
      if (!this.clusters[cluster]) this.clusters.push({ x: 0, y: 0, completed: false, bloom: 0 });
      this.clusters[cluster].x += x / 4; this.clusters[cluster].y += y / 4;
    }
  }

  get paintedCount() { return this.props.reduce((sum, prop) => sum + (prop.pigment !== 'dry' ? 1 : 0), 0); }
  get completedClusters() { return this.clusters.reduce((sum, cluster) => sum + (cluster.completed ? 1 : 0), 0); }

  onStroke(stroke) {
    if (!stroke || !PIGMENTS[stroke.pigment] || !['swipe', 'splash'].includes(stroke.kind) ||
      ![stroke.x, stroke.y, stroke.a, stroke.range].every(Number.isFinite) || stroke.range < 0) return 0;
    let changed = 0, mushroom = null, bloomed = false;
    const angle = Math.round(stroke.a * 8 / Math.PI) * Math.PI / 8;
    for (const prop of this.props) {
      if (!strokeTouches(stroke, prop.x, prop.y, 70)) continue;
      let touched = false;
      const targets = repaintTargets(prop, stroke);
      for (const index of targets) {
        const part = prop.parts[index];
        const sameMark = prop.marks.some(m => m.part === index && m.kind === stroke.kind && m.pigment === stroke.pigment && m.a === angle);
        if (part.pigment === stroke.pigment && (stroke.pigment === 'dry' || sameMark)) continue;
        part.pigment = stroke.pigment; touched = true;
        if (stroke.pigment === 'dry') prop.marks = prop.marks.filter(m => m.part !== index);
        else {
          if (prop.marks.length >= REPAINT_MARK_CAP) prop.marks.shift();
          prop.marks.push({ part: index, kind: stroke.kind, pigment: stroke.pigment, a: angle });
          if (prop.kind === 'mushrooms') { mushroom = { pig: stroke.pigment, note: index }; prop.note = index; }
        }
      }
      if (prop.kind === 'lily' && targets.length) visitLily(prop, stroke.pigment);
      if (!touched) continue;
      if (prop.butterfly) {
        const b = prop.butterfly;
        this.visitors.butterfly = [b.left, b.right, b.tail];
      }
      prop.pigment = stroke.pigment === 'dry' ? prop.parts.find(p => p.pigment !== 'dry')?.pigment || 'dry' : stroke.pigment;
      if (prop.kind === 'mushrooms') {
        if (prop.pigment === 'dry') prop.snail = null;
        else {
          const snail = prop.snail ??= { caps: [], phase: 0, hello: 0 };
          for (let i = 0; i < 3; i++) snail.caps[i] = prop.parts[i].pigment;
          this.visitors.snail = snail.caps.slice();
        }
      }
      prop.pulse = 1; prop.brushA = stroke.a; changed++;
      this.dragonflies?.paint(prop, stroke);
      const fly = this.dragonflies?.flies[0];
      if (fly?.home === prop) this.visitors.dragonfly = [fly.ink, fly.accent];
    }
    if (changed) for (let i = 0; i < this.clusters.length; i++) {
      const cluster = this.clusters[i];
      let colored = true;
      for (let j = i * 4; j < i * 4 + 4; j++) if (this.props[j].pigment === 'dry') colored = false;
      if (!cluster.completed && colored) {
        cluster.completed = true; cluster.bloom = 1; bloomed = true;
      }
    }
    // The visual burst is drawn from pulse, not spawned into a particle pool.
    // Holding a color never repeats rewards, audio or effects on the same prop.
    // Existing three-note chime gives mushroom caps a little song. A cluster
    // gets one celebration per floor; erasing/repainting cannot farm it.
    if (changed && this.soundT <= 0) {
      this.game.sfx(bloomed ? 'awaken-bloom' : mushroom ? 'garden-note' : 'pickup-streak', mushroom || {});
      this.soundT = bloomed ? .65 : mushroom ? .18 : .24;
    }
    return changed;
  }

  update(dt) {
    this.dragonflies?.update(dt);
    this.soundT = Math.max(0, this.soundT - dt);
    for (const prop of this.props) {
      prop.pulse = Math.max(0, prop.pulse - dt * 1.3);
      const butterfly = prop.butterfly;
      if (butterfly) {
        butterfly.age = (butterfly.age + dt) % (LILY_FLIGHT + butterfly.rest);
        butterfly.touch = Math.max(0, butterfly.touch - dt);
      }
      const snail = prop.snail;
      if (snail && this.game.options.shake !== false) {
        // Slow down and stretch up for a look when the frog comes close.
        const dx = this.game.player.x - prop.x - SNAIL_WALK * Math.sin(snail.phase);
        const dy = this.game.player.y - prop.y - SNAIL_BANK;
        const near = Math.max(0, Math.min(1, (95 - Math.hypot(dx, dy)) / 41));
        snail.hello += (near - snail.hello) * Math.min(1, dt * 6);
        const pause = snail.hello * Math.abs(Math.cos(snail.phase));
        snail.phase = (snail.phase + dt * .56 * (1 - .74 * pause)) % TAU;
      }
    }
    for (const cluster of this.clusters) cluster.bloom = Math.max(0, cluster.bloom - dt * 0.45);
  }

  draw(ctx, view, now) {
    const restored = this.game.state === 'end' && this.game.endKind === 'victory' && this.game.campaign?.complete;
    for (const prop of this.props) {
      const margin = prop.butterfly ? 120 : prop.snail ? 96 : 65;
      if (prop.x < view.x - margin || prop.x > view.x + view.w / view.scale + margin ||
        prop.y < view.y - margin || prop.y > view.y + view.h / view.scale + margin) continue;
      drawRepaintProp(ctx, prop, now, restored);
      if (prop.butterfly) drawSwallowtail(ctx, prop, this.game.options.shake !== false);
      if (prop.snail) {
        const s = this.game.options.shake !== false ? prop.snail : null;
        const x = prop.x + (s ? SNAIL_WALK * Math.sin(s.phase) : 0);
        drawGardenSnail(ctx, prop.snail.caps, x, prop.y + SNAIL_BANK, .96, s, prop.pulse);
      }
    }
    for (let i = 0; i < this.clusters.length; i++) {
      const cluster = this.clusters[i];
      if (cluster.bloom <= 0 || cluster.x < view.x - 150 || cluster.x > view.x + view.w / view.scale + 150 ||
          cluster.y < view.y - 150 || cluster.y > view.y + view.h / view.scale + 150) continue;
      ctx.save(); ctx.globalAlpha = cluster.bloom; ctx.strokeStyle = '#f0dba2'; ctx.lineWidth = 2;
      const spread = 1 - cluster.bloom;
      ctx.beginPath(); ctx.ellipse(cluster.x, cluster.y, 38 + spread * 105, 20 + spread * 48, 0, 0, TAU); ctx.stroke();
      ctx.translate(cluster.x, cluster.y);
      for (let j = 0; j < 4; j++) drawButterfly(ctx, this.props[i * 4 + j], j, spread);
      ctx.restore();
    }
    this.dragonflies?.draw(ctx, view);
  }

  drawHint(ctx) {
    const g = this.game;
    if (paintingHintBlocked(g)) return false;
    let nearest = null, distance = 150;
    for (const prop of this.props) {
      const d = Math.hypot(prop.x - g.player.x, prop.y - g.player.y);
      if (d < distance) { nearest = prop; distance = d; }
    }
    if (!nearest) return false;
    const width = Math.min(570, g.cw - 32), x = (g.cw - width) / 2, y = g.ch - 109;
    const c = paperPanel(ctx, x, y, width, 61, { seed: 86 });
    centerText(c, `Paint the ${NAMES[nearest.kind]} any color`, g.cw / 2, y + 25, uiFont(18, { weight: 700 }), INK);
    centerText(c, nearest.kind === 'mushrooms' ? 'Paint each cap a different color and hear its note'
      : 'Hold left click: stripes · Splash: speckles · 4: erase a part', g.cw / 2, y + 47, uiFont(14), '#3b5651');
    paperEnd(ctx);
    return true;
  }
}

// Four butterflies rise once from a finished garden. The existing bloom
// timer drives the entire flight, and each pair of wings borrows its colors
// from one painted object. No particle storage or offscreen simulation.
function drawButterfly(ctx, prop, index, spread) {
  if (prop.pigment === 'dry') return;
  const primary = PIGMENTS[prop.pigment];
  let accent = primary;
  for (const p of prop.parts) {
    if (p.pigment !== 'dry' && p.pigment !== prop.pigment) { accent = PIGMENTS[p.pigment]; break; }
  }
  const angle = (index - 1.5) * .78;
  const wing = .68 + .32 * Math.cos(spread * 29 + prop.seed);
  const drift = Math.sin(spread * 8 + prop.seed);
  ctx.save();
  ctx.translate(Math.sin(angle) * (22 + spread * 102) + drift * 8,
    12 - spread * (68 + Math.cos(angle) * 65) + Math.cos(spread * 11 + index) * 6);
  ctx.rotate(angle * .65 + drift * .25);
  ctx.globalAlpha = Math.min(1, spread * 12, (1 - spread) * 3.5);
  ctx.scale(wing, 1);
  for (let d = -1; d <= 1; d += 2) {
    petal(ctx, d * 5, 3, 4.6, 3.3, d * .55, accent.color);
    petal(ctx, d * 6, -3, 7, 4.5, -d * .68, primary.light);
    petal(ctx, d * 8, -5, 2.2, 1.5, -d * .68, '#fff2c9');
  }
  petal(ctx, 0, 0, 1.4, 5, 0, '#534837');
  ctx.restore();
}

function petal(ctx, x, y, rx, ry, angle, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle, 0, TAU); ctx.fill();
}

// The left, middle and right caps dye the shell from rim to center. A
// postcard needs just those three colors, with no saved visitor or clock.
export function drawGardenSnail(ctx, caps, x, y, scale = 1, snail = null, pulse = 0) {
  const first = caps?.find(c => c !== 'dry');
  if (!first) return;
  const rim = PIGMENTS[first], coil = caps[1] === 'dry' ? rim : PIGMENTS[caps[1]];
  const core = caps[2] === 'dry' ? coil : PIGMENTS[caps[2]];
  const ink = '#303f39', cream = '#fff1bc';
  const t = snail?.phase || 0, speed = Math.cos(t), wave = Math.sin(10 * t);
  const hello = snail?.hello || 0, bounce = snail ? Math.sin(pulse * Math.PI) : 0;
  // Duck under the shell before turning around.
  const facing = speed < 0 ? -1 : 1, peek = Math.min(1, Math.abs(speed) * 6);
  ctx.save(); ctx.translate(x, y); ctx.scale(facing * scale, scale);
  ctx.lineCap = ctx.lineJoin = 'round';
  if (snail) {
    // A few pearly footprints travel with the foot. No stored trail.
    const size = Math.sqrt(Math.abs(speed));
    for (let i = 1; i <= 5; i++) {
      const r = (2.7 - .28 * i) * size;
      const dx = -18 - 6 * i, dy = -2 + Math.sin(i * 2 + t * 8);
      petal(ctx, dx, dy, r * 1.7, r, 0, (i % 3 === 0 ? core : i % 3 === 1 ? rim : coil).light);
      petal(ctx, dx - r * .4, dy - r * .3, r * .85, r * .5, 0, '#fffad6');
    }
  }
  petal(ctx, 1, -2, 21, 3, 0, 'rgba(35,60,49,.29)');
  const tail = -12 - (9 + wave) * peek;
  const head = (20 + wave) * peek, chin = -10 - wave - 6 * hello - 3 * bounce;
  ctx.beginPath(); ctx.moveTo(tail, -2);
  ctx.quadraticCurveTo(tail + 6, -8, 3, -9);
  ctx.bezierCurveTo(head - 8, -9, head - 10, chin - 7, head, chin - 7);
  ctx.bezierCurveTo(head + 10, chin - 7, head + 10, chin + 3, head + 4, chin + 6);
  ctx.quadraticCurveTo(head - 1, 3, tail, -2);
  ctx.fillStyle = '#ffce79'; ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.9; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tail + 6, -3); ctx.quadraticCurveTo(10, 0, head, chin + 6);
  ctx.strokeStyle = '#fff2ac'; ctx.lineWidth = 2.3; ctx.stroke();
  // Eyes on flexible stalks. The stalks splay out to greet a visitor.
  for (let d = -1; d <= 1; d += 2) {
    const ex = head + d * (5 + hello), ey = chin - 12 + d * (wave - 1);
    ctx.beginPath(); ctx.moveTo(head + d * 3, chin - 4); ctx.lineTo(ex, ey);
    ctx.strokeStyle = ink; ctx.lineWidth = 4.4; ctx.stroke();
    ctx.strokeStyle = '#ffce79'; ctx.lineWidth = 1.9; ctx.stroke();
    petal(ctx, head + d * 3, chin - 3.6, 2.4, 1.8, 0, '#ffce79');
    petal(ctx, ex, ey, 4.4, 4.7, 0, ink);
    petal(ctx, ex, ey, 3.1, 3.4, 0, cream);
    petal(ctx, ex + .5, ey - hello, 2, 2.4, 0, ink);
    petal(ctx, ex + 1, ey - 1 - hello, .85, .85, 0, '#fff');
    petal(ctx, head + d * 5, chin - 1, 1.8, 1.3, 0, '#df7957');
  }
  ctx.strokeStyle = ink; ctx.lineWidth = 1.55;
  ctx.beginPath(); ctx.moveTo(head - 2, chin - 1);
  ctx.quadraticCurveTo(head, chin + 2 + hello, head + 2, chin - 1); ctx.stroke();

  // The spiral keeps its handedness while the snail turns under it.
  ctx.save(); ctx.translate(-peek, -16 - 2 * bounce); ctx.scale(facing, 1);
  ctx.rotate(wave * .09 - bounce * .21);
  petal(ctx, 0, 0, 14.2, 13.6, -.3, ink);
  petal(ctx, 0, 0, 12.6, 12, -.3, rim.color);
  petal(ctx, -1, -2, 11.5, 9, -.34, rim.light);
  petal(ctx, 0, 1, 9, 9, 0, coil.color);
  petal(ctx, 1, 0, 5.9, 5.3, 0, core.color);
  ctx.beginPath(); ctx.moveTo(10, -7);
  ctx.bezierCurveTo(19, 8, -5, 18, -9, 4);
  ctx.bezierCurveTo(-13, -9, 7, -11, 7, -1);
  ctx.bezierCurveTo(7, 7, -4, 7, -3, 0);
  ctx.quadraticCurveTo(-2, -3, 1, -1);
  ctx.strokeStyle = '#34364b99'; ctx.lineWidth = 3.2; ctx.stroke();
  ctx.strokeStyle = '#ffe5a3'; ctx.lineWidth = 1.55; ctx.stroke();
  petal(ctx, -6, -8, 3.5, 1.65, -.55, '#fff9d8');
  petal(ctx, -.7, -10, 1.1, 1.1, 0, '#fff9d8');
  ctx.restore();
  if (bounce > 0) {
    // A little heart floats off the eyestalks with the mushroom note.
    ctx.translate(head + 6, chin - 20 - (1 - pulse) * 13); ctx.scale(bounce, bounce);
    ctx.beginPath(); ctx.moveTo(0, 4);
    ctx.bezierCurveTo(-12, -3, -4, -10, 0, -5);
    ctx.bezierCurveTo(4, -10, 12, -3, 0, 4);
    ctx.fillStyle = '#e9675e'; ctx.fill();
    ctx.strokeStyle = cream; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}

// One resident per lily. Read the live petals clockwise, not stripe history
// or the natural colors drawn over untouched plants at the end of the run.
function visitLily(prop, pigment) {
  let left, right, tail;
  for (const part of prop.parts) {
    const hue = part.pigment;
    if (hue === 'dry' || hue === left || hue === right) continue;
    if (!left) left = hue;
    else if (!right) right = hue;
    else { tail = hue; break; }
  }
  if (!tail) { prop.butterfly = null; return; }
  const b = prop.butterfly ??= { age: 0, touch: 0, rest: 3.5 + Math.sin(prop.seed) };
  b.left = left; b.right = right; b.tail = tail;
  // A new dab can wake a perched butterfly, even when the petal is already
  // that color. Continuous painting never resets a flight or plays a chime.
  if (pigment !== 'dry' && b.age >= LILY_FLIGHT && b.touch === 0) b.age = 0;
  b.touch = .4;
}

// Reconstruct a visitor from the saved petals. No animation clock or
// separate butterfly state needs to be kept in a postcard.
export function printSwallowtail(ctx, lily) {
  visitLily(lily, 'dry');
  if (!lily.butterfly) return;
  lily.butterfly.age = LILY_FLIGHT * .16;
  drawSwallowtail(ctx, lily, true);
}

export function drawSwallowtail(ctx, prop, motion) {
  const b = prop.butterfly, t = b.age;
  const trip = motion ? Math.min(1, t / LILY_FLIGHT) : 1;
  const a = trip * TAU, lift = Math.sin(a / 2);
  const x = 9 + 49 * lift * Math.sin(a);
  const y = -19 - lift * (66 - 6 * Math.cos(a) + 3 * Math.sin(t * 11));
  const flap = motion ? .86 + .09 * Math.cos(t * 2.5) + lift * (.26 * Math.cos(t * 23) - .15) : .88;
  const size = .72 + .42 * lift;
  ctx.save(); ctx.translate(prop.x, prop.y);
  petal(ctx, x, 2, 11 + lift * 4, 3.5, 0, 'rgba(21,53,52,.2)');
  if (lift > .05) {
    // Drops of gold follow the same arc, without storing particles.
    for (let i = 1; i <= 5; i++) {
      const q = a - i * .12;
      if (q < 0) break;
      const h = Math.sin(q / 2), r = lift * (3.3 - i * .48);
      petal(ctx, 9 + 49 * h * Math.sin(q), -15 - h * (66 - 6 * Math.cos(q)) + i * 2, r, r, 0, '#ffe58e');
    }
  }
  ctx.translate(x, y); ctx.rotate(.28 + lift * (.6 * Math.cos(a) - .25));
  ctx.scale(size, size);
  ctx.lineCap = ctx.lineJoin = 'round';
  const dark = '#21364a';
  for (let d = -1; d <= 1; d += 2) {
    const wing = PIGMENTS[d < 0 ? b.left : b.right], tail = PIGMENTS[b.tail];
    ctx.save(); ctx.scale(d * flap, 1);
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(20, -10, 19, 6, 12, 8);
    ctx.quadraticCurveTo(11, 14, 14, 17);
    ctx.quadraticCurveTo(9, 16, 7, 10); ctx.quadraticCurveTo(0, 12, 0, 0);
    ctx.fillStyle = tail.color; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.stroke();
    petal(ctx, 8, 5, 4, 2.6, .4, tail.light);
    petal(ctx, 11, 5, 2.3, 2.3, 0, dark);
    petal(ctx, 11, 5, 1.2, 1.2, 0, '#ffdf76');
    ctx.beginPath(); ctx.moveTo(0, 2);
    ctx.bezierCurveTo(3, -11, 19, -20, 22, -17);
    ctx.quadraticCurveTo(20, 4, 0, 2);
    ctx.fillStyle = wing.color; ctx.fill(); ctx.stroke();
    petal(ctx, 10, -7, 8.5, 3, -.65, wing.light);
    ctx.beginPath(); ctx.moveTo(2, 1); ctx.lineTo(19, -14); ctx.moveTo(6, -3); ctx.lineTo(16, -3);
    ctx.strokeStyle = '#26374988'; ctx.lineWidth = 1; ctx.stroke();
    petal(ctx, 17, -12, 2.2, 2.8, .55, '#fff6cb');
    petal(ctx, 16, -6, 1.3, 1.3, 0, '#ffda70');
    ctx.restore();
    ctx.strokeStyle = dark; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(d, -10, d * 5, -11); ctx.stroke();
    petal(ctx, d * 5, -11, 1.3, 1.3, 0, dark);
  }
  petal(ctx, 0, 2, 2.1, 8.5, 0, dark);
  petal(ctx, 0, -5, 3, 3, 0, dark);
  petal(ctx, -.6, -5.8, 1, 1, 0, '#fff7cf');
  ctx.restore();
}

// One small sprig per distinct pigment still on the object. Read the live
// pieces instead of the decorative stripe history so erasing the last blue
// petal, for example, immediately removes just the blue flowers at its feet.
function drawUndergrowth(ctx, prop, now) {
  const mirror = Math.cos(prop.seed) < 0 ? -1 : 1;
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < NATURAL_PALETTE.length; i++) {
    const key = NATURAL_PALETTE[i];
    let present = false;
    for (const p of prop.parts) if (p.pigment === key) { present = true; break; }
    if (!present) continue;
    const ink = PIGMENTS[key];
    const side = (i === 1 ? -1 : 1) * mirror;
    const phase = prop.seed + 2 * i;
    const rootX = side * (i === 2 ? 4 : 22), rootY = i === 2 ? 33 : 21 + 3 * Math.sin(phase);
    const pulse = prop.pigment === key ? prop.pulse : 0;
    const grow = 1 - .48 * pulse ** 4 + .13 * Math.sin(pulse * Math.PI);
    const x = rootX + side * (22 + Math.cos(phase) * 4) * grow;
    const y = rootY - (i === 2 ? 3 : 13) * grow + Math.sin(now * 1.7 + phase) * 1.5;
    ctx.globalAlpha = .22;
    petal(ctx, rootX, rootY - 2, 25, 8, -side * .17, ink.light);
    ctx.globalAlpha = .86;
    ctx.lineWidth = 1.8; ctx.strokeStyle = '#43674e';
    ctx.beginPath(); ctx.moveTo(rootX - side * 7, rootY - 2);
    ctx.quadraticCurveTo(rootX + side * 8, rootY + 4, x, y); ctx.stroke();
    petal(ctx, rootX + side * 3, rootY - 4, 7 * grow, 3, -side * 1.08, '#5a834f');
    petal(ctx, rootX + side * 13, rootY + 2, 8 * grow, 3.2, side * .22, '#9bb95c');
    ctx.globalAlpha = .96;
    for (let j = 0; j < 5; j++) {
      const a = phase + j * TAU / 5;
      petal(ctx, x + Math.cos(a) * 3.9 * grow, y + Math.sin(a) * 3.2 * grow,
        4.4 * grow, 2.5 * grow, a, j % 2 ? ink.color : ink.light);
    }
    petal(ctx, x, y, 2.7 * grow, 2.4 * grow, 0, '#ffe397');
  }
  ctx.restore();
}

// Taper both ends of each leaf, turning the darker half under the midrib.
function leaf(ctx, x, y, dx, dy, width, alive) {
  const scale = width / Math.hypot(dx, dy);
  const mx = x + dx * .5, my = y + dy * .5, ax = dy * scale, ay = -dx * scale;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx + ax, my + ay, x + dx, y + dy);
  ctx.quadraticCurveTo(mx - ax * .7, my - ay * .7, x, y);
  ctx.fillStyle = alive ? '#4e7852' : '#798777'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx + ax, my + ay, x + dx, y + dy);
  ctx.fillStyle = alive ? '#97ba61' : '#b4b999'; ctx.fill();
}

function dew(ctx, x, y, r, now) {
  petal(ctx, x, y + r * .28, r, r * .89, -.3, 'rgba(31,60,59,.36)');
  petal(ctx, x, y, r * .86, r * .73, -.3, 'rgba(213,247,238,.64)');
  const glint = .4 + Math.sin(now * 1.7 + x) * .12;
  petal(ctx, x - r * .26, y - r * .31, r * glint, r * glint, 0, '#fff9dd');
}

function drawPad(ctx, prop, painted, now) {
  const wave = Math.sin(now + prop.seed);
  if (painted) {
    ctx.strokeStyle = 'rgba(166,226,239,.65)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath(); ctx.ellipse(0, 9, 35 + i * 8 + prop.pulse * 11 + wave, 22 + i * 5, -.08, .5 + i * 3, 2.8 + i * 3);
      ctx.stroke();
    }
  }
  ctx.save(); ctx.translate(0, 7); ctx.rotate(-.14 + .18 * Math.sin(prop.seed));
  ctx.beginPath(); ctx.moveTo(2, 2);
  ctx.bezierCurveTo(34, 5, 40, -2, 26, -13);
  ctx.bezierCurveTo(12, -24, -33, -21, -34, -1);
  ctx.bezierCurveTo(-36, 18, -2, 25, 18, 16);
  ctx.quadraticCurveTo(31, 11, 26, 10); ctx.closePath();
  ctx.fillStyle = painted ? '#75a45b' : '#a1ad8e'; ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = painted ? '#355d4b' : '#596f60'; ctx.stroke();
  ctx.clip();
  petal(ctx, -5, -5, 36, 16, -.22, 'rgba(42,78,51,.21)');
  ctx.strokeStyle = 'rgba(255,249,174,.46)'; ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    const a = i * .84 + 1;
    ctx.beginPath(); ctx.moveTo(0, 1); ctx.quadraticCurveTo(Math.cos(a - .24) * 22, Math.sin(a) * 8, Math.cos(a) * 33, Math.sin(a) * 20); ctx.stroke();
  }
  dew(ctx, -22, 6, 3.5, now); dew(ctx, -15, 10, 1.9, now);
  ctx.restore();
}

function drawStalk(ctx, p, index, phase) {
  const lean = Math.sin(phase) * 4, h = 18 - p.y + Math.cos(phase) * 3;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.beginPath(); ctx.moveTo(-4, 1);
  ctx.quadraticCurveTo(lean - 2, h * .72, lean - 6, h);
  ctx.quadraticCurveTo(lean, h + 3, lean + 5, h);
  ctx.quadraticCurveTo(lean + 1, h * .77, 4, 1);
  ctx.fillStyle = '#eddab3'; ctx.fill(); ctx.lineWidth = 1.25; ctx.strokeStyle = '#766b54'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(2, 3); ctx.quadraticCurveTo(lean, h * .6, lean + 2, h - 2);
  ctx.lineWidth = 2; ctx.strokeStyle = '#c6a67d'; ctx.stroke();
  petal(ctx, 0, p.ry * .44, p.rx * .84, p.ry * .37, 0, '#b89571');
  ctx.lineWidth = 1.1; ctx.strokeStyle = '#f2ddb5'; ctx.beginPath();
  for (let i = -2; i <= 2; i++) { ctx.moveTo(i * 2, p.ry * .7); ctx.lineTo(i * p.rx * .35, p.ry * .36); }
  ctx.stroke();
  leaf(ctx, lean, h, index % 2 ? 9 : -9, -8, 5, false);
  ctx.restore();
}

// Draw each silhouette once. The same path clips the watercolor edge, light
// wash and all the marks belonging to this piece. Keep the hit centers fixed.
function partPath(ctx, kind, p, index, phase) {
  const w = p.rx, h = p.ry, tilt = Math.sin(phase);
  ctx.beginPath();
  if (kind === 'lily') {
    ctx.moveTo(-14, 0);
    ctx.bezierCurveTo(-5, -8, 5, -11, 14 + tilt * 3, -2);
    ctx.bezierCurveTo(9, 6, 2, 11, -14, 0);
  } else if (kind === 'mushrooms') {
    const crown = -h * (1.35 + .28 * tilt);
    ctx.moveTo(-w, 2);
    ctx.bezierCurveTo(-w * .72, crown * .89, -w * .2, crown, tilt * 4, crown);
    ctx.bezierCurveTo(w * .6, crown, w * .91, -h * .47, w, 2 + tilt);
    ctx.bezierCurveTo(w * .93, h * .85, w * .43, h * .19, 0, h * .45);
    ctx.bezierCurveTo(-w * .45, h * .74, -w * 1.06, h * .53, -w, 2);
  } else if (kind === 'flowers') {
    const count = 5 + index % 2, delta = TAU / count;
    for (let i = 0; i < count; i++) {
      const a = i * delta + tilt * .5;
      if (!i) ctx.moveTo(4 * Math.cos(a), 4 * Math.sin(a));
      const r = 13 + Math.sin(phase + i) * 2;
      ctx.bezierCurveTo(r * Math.cos(a), r * Math.sin(a), r * Math.cos(a + delta), r * Math.sin(a + delta),
        4 * Math.cos(a + delta), 4 * Math.sin(a + delta));
    }
  } else if (kind === 'lanterns') {
    const bow = (index - 1) * 4;
    ctx.moveTo(-4, -h); ctx.lineTo(4, -h);
    ctx.bezierCurveTo(7 + bow, -11, 7 + bow, 11, 4, h);
    ctx.lineTo(-4, h); ctx.bezierCurveTo(-7 + bow, 11, -7 + bow, -11, -4, -h);
  } else if (kind === 'reeds') {
    ctx.moveTo(0, h);
    ctx.bezierCurveTo(-7, h * .88, -6, -h, tilt, -h);
    ctx.bezierCurveTo(7, -h, 6, h * .8, 0, h);
  } else {
    ctx.moveTo(-w, 2);
    ctx.quadraticCurveTo(-w * .81, -h, tilt * 6, -h);
    ctx.quadraticCurveTo(w * .84, -h + 1, w, h * .23);
    ctx.bezierCurveTo(w * .98, h, -w, h * 1.32, -w, 2);
  }
  ctx.closePath();
}

function drawLanternFrame(ctx, lit, now) {
  ctx.strokeStyle = '#5f5647'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-26, 16); ctx.quadraticCurveTo(-30, -6, -25, -48);
  ctx.quadraticCurveTo(-25, -66, 5, -62); ctx.stroke();
  ctx.lineWidth = 1.5; ctx.strokeStyle = '#c39a61';
  ctx.beginPath(); ctx.moveTo(-27, -18); ctx.quadraticCurveTo(-27, -64, -8, -61); ctx.stroke();
  leaf(ctx, -24, -50, 14, -2, 7, lit); leaf(ctx, -25, -45, -11, -13, 7, lit);
  ctx.strokeStyle = '#614d40'; ctx.beginPath(); ctx.moveTo(2, -62); ctx.lineTo(2, -42);
  ctx.moveTo(2, -2); ctx.lineTo(2, 9); ctx.stroke();
  petal(ctx, 2, -43, 16, 4, 0, '#624c42'); petal(ctx, 2, -44, 12, 2, 0, '#cd9d65');
  petal(ctx, 2, -1, 15, 3.5, 0, '#624c42');
  petal(ctx, 2 + Math.sin(now * 1.8), 12, 3.1, 6.4, -.16 * Math.sin(now * 1.8), lit ? '#f1ba60' : '#b39565');
}

export function drawRepaintProp(ctx, prop, now, restored = false) {
  const painted = restored || prop.parts.some(p => p.pigment !== 'dry'), pulse = prop.pulse;
  const kind = prop.kind;
  ctx.save(); ctx.translate(prop.x, prop.y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  petal(ctx, -3, 15, 35, 9, -.05, 'rgba(36,65,54,.21)');
  petal(ctx, 8, 12, 32, 8, .12, 'rgba(49,78,57,.14)');
  if (prop.pigment !== 'dry') drawUndergrowth(ctx, prop, now);
  if (kind === 'lily') drawPad(ctx, prop, painted, now);
  if (kind === 'lanterns') drawLanternFrame(ctx, painted, now);
  for (let index = 0; index < prop.parts.length; index++) {
    const p = prop.parts[index], phase = prop.seed + index * 2.3;
    // The final thief's defeat returns natural color to untouched pieces.
    // Keep the player's own palette exactly as painted; this is draw-only.
    const pigment = restored && p.pigment === 'dry' ? NATURAL_PALETTE[index % 3] : p.pigment;
    const colored = pigment !== 'dry', color = colored ? PIGMENTS[pigment].color : '#d4d6c3';
    const bend = kind === 'reeds' && colored ? Math.sin(now * 2.3 + phase) * 4 + Math.cos(prop.brushA) * pulse * 8 : 0;
    const lean = kind === 'flowers' && colored ? Math.cos(prop.brushA) * pulse * 6 : 0;
    if (kind === 'mushrooms') drawStalk(ctx, p, index, phase);
    if (kind === 'flowers' || kind === 'reeds') {
      const side = index % 2 ? -1 : 1;
      ctx.strokeStyle = colored ? '#45674c' : '#6e8066'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, 17); ctx.quadraticCurveTo(p.x - 5, 0, p.x + bend + lean, p.y); ctx.stroke();
      leaf(ctx, p.x - 1, 12, side * 12, -13 + Math.sin(phase) * 5, 6, colored);
      if (kind === 'reeds') {
        leaf(ctx, p.x - 1, 17, -side * 10, p.y, 5, colored);
        ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(p.x + bend, p.y - 10); ctx.lineTo(p.x + bend, p.y - 18); ctx.stroke();
      }
    }
    ctx.save(); ctx.translate(p.x + bend + lean, p.y);
    let turn = 0;
    if (kind === 'lily') turn = index * TAU / 6 + .12 * Math.sin(phase) + Math.sin(prop.brushA) * pulse * .25;
    if (kind === 'mushrooms' || kind === 'stones') turn = .2 * Math.sin(phase);
    if (kind === 'reeds') turn = bend * .018;
    ctx.rotate(turn);
    if (kind === 'mushrooms' && index === prop.note) ctx.scale(1 + Math.sin(pulse * Math.PI) * .16, 1 + Math.sin(pulse * Math.PI) * .22);
    if ((kind === 'lanterns' || kind === 'reeds') && colored) {
      ctx.globalAlpha = .18;
      petal(ctx, 0, 0, p.rx + 9, p.ry + 9, 0, PIGMENTS[pigment].light);
      ctx.globalAlpha = 1;
    }
    partPath(ctx, kind, p, index, phase);
    ctx.fillStyle = color; ctx.fill();
    ctx.strokeStyle = colored ? '#3a564b' : '#6f7e6b'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.save(); ctx.clip();
    petal(ctx, p.rx * .35, p.ry * .91, p.rx * 1.24, p.ry * .65, -.16, 'rgba(44,51,65,.19)');
    petal(ctx, -p.rx * .28, -p.ry * .52, p.rx * .87, p.ry * .56, -.31, 'rgba(255,250,214,.25)');
    for (const m of prop.marks) if (m.part === index) {
      // Counter-rotate the local artwork so stripes still follow the brush.
      ctx.save(); ctx.rotate(m.a - turn);
      ctx.strokeStyle = ctx.fillStyle = PIGMENTS[m.pigment].light;
      ctx.globalAlpha = pigment === m.pigment ? .9 : .58;
      if (m.kind === 'swipe') {
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-32, -3); ctx.quadraticCurveTo(0, -6, 32, -1); ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-32, 4); ctx.quadraticCurveTo(0, 2, 32, 6); ctx.stroke();
      } else for (let dot = 0; dot < 7; dot++) {
        const a = dot * 2.4 + phase, radius = 3 + dot * 1.8;
        ctx.beginPath(); ctx.arc(Math.cos(a) * radius, Math.sin(a) * radius * .65, 1.4 + dot % 3 * .65, 0, TAU); ctx.fill();
      }
      // The newest visible mark catches a glint along the brush direction.
      if (pulse > 0 && pigment === m.pigment && prop.marks[prop.marks.length - 1] === m) {
        ctx.globalAlpha = .52 * Math.sin(Math.PI * pulse);
        petal(ctx, (1 - pulse * 2) * Math.max(p.rx, p.ry), 0, 3, 25, .13, '#fff7cf');
      }
      ctx.restore();
    }
    if (kind === 'lily' || kind === 'lanterns') {
      ctx.strokeStyle = 'rgba(255,251,217,.52)'; ctx.lineWidth = 1.2; ctx.beginPath();
      if (kind === 'lily') { ctx.moveTo(-12, 0); ctx.quadraticCurveTo(-1, -3, 10, -1); }
      else { ctx.moveTo(-2, -19); ctx.quadraticCurveTo(-4 + (index - 1) * 6, 0, -2, 18); }
      ctx.stroke();
    } else if (kind === 'flowers') {
      petal(ctx, 0, 0, 3, 3.2, 0, '#9f7145'); petal(ctx, -.8, -.8, 2.3, 2.2, 0, '#ffdc83');
    } else {
      dew(ctx, -p.rx * .32, -p.ry * .48, p.rx * .12 + .85, now);
      if (kind === 'mushrooms') petal(ctx, p.rx * .18, -p.ry * .8, 1.8, 1.3, .3, 'rgba(255,248,211,.76)');
    }
    ctx.restore(); ctx.restore();
    if (kind === 'mushrooms' && index === prop.note && pulse > 0 && colored) {
      const y = p.y - 22 - (1 - pulse) * 25;
      ctx.globalAlpha = pulse; ctx.fillStyle = PIGMENTS[pigment].light; ctx.strokeStyle = PIGMENTS[pigment].color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(p.x, y, 4, 2.5, -.4, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(p.x + 3, y); ctx.lineTo(p.x + 3, y - 12); ctx.lineTo(p.x + 8, y - 9); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (kind === 'lanterns' && colored) {
      const a = now * .8 + prop.seed + index * TAU / 3;
      ctx.fillStyle = PIGMENTS[pigment].light; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * 30, p.y + Math.sin(a) * 24, 2.5, 0, TAU); ctx.fill();
    }
  }
  if (kind === 'lily') {
    petal(ctx, 0, -4, 6.5, 6, 0, painted ? '#d59647' : '#b5a779');
    for (let i = 0; i < 6; i++) petal(ctx, 4 * Math.cos(i * TAU / 6), -4 + 3.5 * Math.sin(i * TAU / 6), 1.6, 1.8, 0, painted ? '#ffe785' : '#f3e9c3');
  }
  if (pulse > 0) {
    ctx.globalAlpha = pulse * .6; ctx.strokeStyle = '#f6edcf'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 2, 32 + (1 - pulse) * 20, 20 + (1 - pulse) * 10, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}
