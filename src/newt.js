// Echo Pool's spotted fire salamander. The lights live on the presentation
// mask only. They never fill the lamp, strike a creature or paint a plant.
import { PIGMENTS, PIGMENT_ORDER, bossArenaReached } from './logic.js';
import { TAU, clamp } from './math.js';

const DURATION = 3.2;
const INK = '#182934', SUN = '#ffe270', MILK = '#fff6c9', FLAME = '#ff8844';

function hidden(g) {
  return !g.player.alive || g.dying || g.heron?._intro <= 0 || bossArenaReached(g.player.x, g.world.w);
}

function visible(p, v, r) {
  return p.x > v.x - r && p.x < v.x + v.w / v.scale + r &&
    p.y > v.y - r && p.y < v.y + v.h / v.scale + r;
}

// Prefer a bare plant in the brush's direction, beyond the splash itself.
// A shorter trail in another direction is fine when there is no such plant.
function findPlant(g, newt, angle) {
  const p = g.player, ax = Math.cos(angle), ay = Math.sin(angle);
  let best = Infinity, plant = null;
  for (const prop of g.studio.garden.props) {
    if (prop.pigment !== 'dry') continue;
    const dx = prop.x - p.x, dy = prop.y - p.y, d = Math.hypot(dx, dy);
    if (d < 85 || d > 390 || Math.abs(dy) > 245 || Math.hypot(prop.x - newt.x, prop.y - newt.y) < 95) continue;
    const score = d - .57 * (dx * ax + dy * ay);
    if (score < best) { best = score; plant = prop; }
  }
  return plant;
}

export class EchoNewt {
  constructor(pond) {
    this.x = pond.x - 54; this.y = pond.y + 55;
    this.phase = 0; this.turn = 0; this.facing = 1;
    this.echo = null;
  }

  onStroke(g, stroke) {
    if (stroke.kind !== 'splash' || stroke.pigment === 'dry' || !PIGMENTS[stroke.pigment] || hidden(g)) return;
    this.call(g, stroke.pigment, stroke.a);
  }

  // A single set of prints, anchored to the bank. No breadcrumb history.
  call(g, pigment, angle) {
    const target = findPlant(g, this, angle);
    const echo = this.echo = { target, age: 0, steps: [] };
    if (!target) return; // Nothing bare nearby. Brighten the newt instead.
    const dx = target.x - this.x, dy = target.y - this.y, d = Math.hypot(dx, dy);
    const count = clamp(Math.floor((d - 50) / 32), 2, 8), first = PIGMENT_ORDER.indexOf(pigment);
    // Bow the prints away from the frog so they don't cross its silhouette.
    const side = (g.player.x - this.x) * dy - (g.player.y - this.y) * dx < 0 ? -1 : 1;
    const angleToPlant = Math.atan2(dy, dx);
    for (let i = 0; i < count; i++) {
      const u = (i + 1) / (count + 1);
      const bend = (i % 2 ? 6 : -6) + Math.sin(u * Math.PI) * 22 * side;
      echo.steps.push({ x: this.x + dx * u - dy * bend / d, y: this.y + dy * u + dx * bend / d,
        turn: angleToPlant + (i % 2 ? .18 : -.18), ink: PIGMENTS[PIGMENT_ORDER[(first + i) % 3]] });
    }
  }

  update(g, dt) {
    this.game = g;
    if (hidden(g)) { this.echo = null; return; }
    const p = g.player, still = g.options.shake === false;
    // On waking, show what the next splash will do.
    if (!this.awake) {
      this.awake = true;
      if (!this.echo) this.call(g, 'blue', p.aimA);
    }
    if (this.echo) {
      this.echo.age += dt;
      if (this.echo.age >= DURATION || (this.echo.target && this.echo.target.pigment !== 'dry')) this.echo = null;
    }
    // Keep to the lower bank, clear of the singer's leaps and the koi's orbit.
    this.phase = still ? 0 : (this.phase + dt * 6) % (TAU * 4);
    const dx = clamp(p.x - 51 + 7 * Math.sin(this.phase / 4), 42, g.world.w - 42) - this.x;
    const dy = clamp(p.y + 70 + 4 * Math.sin(this.phase / 2), 20, g.world.h - 20) - this.y;
    const follow = still ? 1 : 1 - Math.exp(-dt * 7);
    this.x += dx * follow; this.y += dy * follow;
    const aim = this.echo?.target || p;
    this.facing = (!still && Math.abs(dx) > 15 ? dx : aim.x - this.x) < 0 ? -1 : 1;
    this.turn = still ? 0 : clamp(dy * .012, -.42, .42);
  }

  // The mask and artwork share the same timings. Motion off gives an
  // instant, steady trail instead of the staggered prints and fade.
  glow(index = 0) {
    const e = this.echo;
    if (!e) return 0;
    if (this.game.options.shake === false) return 1;
    return clamp(Math.min((e.age - index * .11) * 6, (DURATION - e.age) * 2), 0, 1);
  }

  reveal(mask, view) {
    const g = this.game;
    if (!g?._lanternSprite || hidden(g)) return;
    const light = (p, radius, alpha) => {
      if (!alpha || !visible(p, view, radius)) return;
      const r = radius * view.scale;
      mask.globalAlpha = alpha;
      mask.drawImage(g._lanternSprite, (p.x - view.x) * view.scale - r, (p.y - view.y) * view.scale - r, 2 * r, 2 * r);
    };
    mask.save();
    const e = this.echo;
    light(this, 57 + (e?.target ? 21 : 82) * this.glow(), .76);
    if (e?.target) {
      for (let i = 0; i < e.steps.length; i++) light(e.steps[i], 39, .72 * this.glow(i));
      light(e.target, 90, .93 * this.glow(e.steps.length));
    }
    mask.restore();
  }

  draw(ctx, view) {
    const g = this.game;
    if (!g || hidden(g)) return;
    const e = this.echo;
    if (e?.target) {
      for (let i = 0; i < e.steps.length; i++) {
        const step = e.steps[i], glow = this.glow(i);
        if (glow && visible(step, view, 19)) drawPrint(ctx, step, glow, this.phase + i);
      }
      const glow = this.glow(e.steps.length);
      if (glow && visible(e.target, view, 60)) {
        ctx.save(); ctx.translate(e.target.x, e.target.y);
        for (let i = 0; i < 5; i++) {
          const a = i * TAU / 5 + .35;
          ctx.globalAlpha = glow * (.73 + .26 * Math.cos(this.phase + i * 2));
          spark(ctx, Math.cos(a) * 43, Math.sin(a) * 32 - 6, i % 2 ? 4 : 6);
        }
        ctx.restore();
      }
    }
    if (!visible(this, view, 62)) return;
    ctx.save(); ctx.translate(this.x, this.y);
    for (let i = 0; i < 2; i++) {
      const t = (this.phase / TAU * .5 + i * .5) % 1, r = 22 + t * 35;
      ctx.globalAlpha = (1 - t) * .8;
      ctx.strokeStyle = '#99fae9'; ctx.lineWidth = 1.65;
      ctx.beginPath(); ctx.ellipse(0, 4, r, r * .4, 0, .21, 2.95); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(0, 4, r, r * .4, 0, 3.6, 5.86); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    oval(ctx, 0, 8, 26, 6, '#182f4238');
    ctx.scale(this.facing, 1); ctx.rotate(this.turn);
    drawNewt(ctx, this.phase);
    ctx.restore();
  }
}

function oval(c, x, y, rx, ry, fill, a = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, TAU); c.fillStyle = fill; c.fill();
}

function spark(c, x, y, r) {
  c.beginPath(); c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r * .8, y); c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r * .8, y); c.quadraticCurveTo(x, y, x, y - r);
  c.fillStyle = MILK; c.fill();
}

function drawPrint(c, step, glow, t) {
  c.save(); c.translate(step.x, step.y); c.rotate(step.turn);
  c.globalAlpha = glow * .23;
  oval(c, 0, 0, 12, 12, step.ink.light);
  c.globalAlpha = glow;
  oval(c, -2, 0, 4.7, 4.8, MILK);
  oval(c, -2, 0, 3.5, 3.5, step.ink.color);
  for (let i = -1; i <= 1; i++) {
    const x = i === 0 ? 6 : 3;
    oval(c, x, i * 5, 2.8, 2.2, MILK, i * .7);
    oval(c, x, i * 5, 1.8, 1.3, step.ink.color, i * .7);
  }
  spark(c, -7, -8, 3.8 + 1.5 * Math.sin(t));
  c.restore();
}

// The long rudder curls up at the tip. The feet paddle in diagonal pairs.
// Phase zero is the stationary portrait used on paper and with motion off.
export function drawNewt(c, phase = 0) {
  const wave = Math.sin(phase), curl = Math.sin(phase - .9), tip = -10 + curl * 5;
  c.save(); c.lineCap = c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-4, -5);
  c.bezierCurveTo(-16, -6, -27, 14 + wave * 4, -33, tip);
  c.bezierCurveTo(-39, 8, -24, 16 + wave * 3, -6, 6);
  c.fillStyle = '#224958'; c.fill(); c.lineWidth = 1.9; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.moveTo(-11, 4);
  c.quadraticCurveTo(-32, 17 + wave * 3, -33, tip);
  c.strokeStyle = FLAME; c.lineWidth = 2.7; c.stroke();
  oval(c, -33, tip, 6, 6, '#ffce543c');
  oval(c, -33, tip, 2.4, 3.4, SUN, -.3);
  oval(c, -33, tip - 1, 1.25, 2, MILK, -.3);
  for (let side = -1; side <= 1; side += 2) {
    for (let pair = -1; pair <= 1; pair += 2) {
      const x = pair * 8 - 3, hand = x + wave * side * pair * 3;
      c.beginPath(); c.moveTo(x, side * 3);
      c.quadraticCurveTo(x - 5, side * 10, hand, side * 12);
      c.strokeStyle = INK; c.lineWidth = 5.3; c.stroke();
      c.strokeStyle = '#317074'; c.lineWidth = 2.3; c.stroke();
      for (let digit = -1; digit <= 1; digit++) {
        const toe = hand + digit * 3, y = side * (digit ? 14 : 16);
        c.beginPath(); c.moveTo(hand, side * 12); c.lineTo(toe, y);
        c.strokeStyle = INK; c.lineWidth = 2.5; c.stroke();
        oval(c, toe, y, 1.35, 1.35, FLAME);
      }
    }
  }
  oval(c, -2, 0, 15, 8.8, INK, -.09);
  oval(c, -2, .1, 13.7, 7.2, FLAME, -.09);
  oval(c, -2, -1.8, 13.7, 5.8, '#214756', -.09);
  oval(c, -10, -2, 3.2, 2.2, SUN, -.4);
  oval(c, -3, -4, 2.5, 2.6, FLAME);
  oval(c, 2, 0, 2.5, 2.2, SUN);
  oval(c, -6, 2, 1.3, 1.3, MILK);
  // Round brow, two glinting eyes, warm throat and a crooked grin.
  oval(c, 19, -7, 6.1, 6.6, INK);
  oval(c, 19.5, -7.5, 4.2, 4.5, SUN);
  oval(c, 20.3, -7.2, 2.8, 3.4, INK);
  oval(c, 21.4, -8.7, 1.1, 1.1, '#fff');
  oval(c, 15, -1, 13.6, 10.7, INK, .1);
  oval(c, 15, 0, 12, 8, FLAME);
  oval(c, 15, 5.8, 4.3, 1.1, SUN, .13);
  oval(c, 15, -2.3, 12, 6.6, '#28535d');
  const wink = Math.max(0, 1 - Math.abs(phase - TAU * 3) / .55);
  c.save(); c.translate(11, -7); c.scale(1, 1 - .88 * wink);
  oval(c, 0, 0, 7, 7.5, INK);
  oval(c, 0, 0, 5.5, 5.9, SUN);
  oval(c, 1, -.5, 4.1, 4.6, INK);
  oval(c, 2, -2, 1.8, 1.7, '#fff');
  oval(c, -1, 1.5, .8, .8, '#a6f4ed');
  c.restore();
  oval(c, 11, 2.5, 2.8, 1.7, '#ff9c68');
  oval(c, 23, -2.7, 1.1, 1, INK);
  c.strokeStyle = INK; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(15, 1); c.quadraticCurveTo(19, 6, 25, 1); c.stroke();
  c.restore();
}
