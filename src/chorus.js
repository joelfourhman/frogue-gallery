// Rain Choir's little reed singer. The frog follows in short leaps and
// answers painted hops with one drop. The drop always has its own clock.
import { CHORUS, PIGMENTS, chorusLanding } from './logic.js';
import { TAU } from './math.js';

export class ChorusFrog {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.age = 0; this.rest = .08; this.facing = 1;
    this.leap = null;
    this.drop = null;
    this.lift = 0;
  }

  update(g, dt, brushHop) {
    const p = g.player;
    if (!p.alive || g.dying) { this.drop = null; return; }
    this.age += dt;
    this.rest -= dt;
    if (brushHop && !this.drop) {
      this.drop = { ...chorusLanding(p, g.world), fromX: this.x, fromY: this.y - this.lift - 16, age: 0 };
      this.facing = p.hopDir[0] < 0 ? -1 : 1;
    }
    if (this.drop) {
      const drop = this.drop;
      drop.age += dt;
      if (drop.age >= CHORUS.flight) {
        this.drop = null;
        g.paint.echoSplash(drop, g.enemies);
        g._paintGuardians('echo', drop, drop.pigment);
      }
    }

    // A back foot still touches the bank before each new jump. Settle to
    // one side of the brush so the painter and the koi can both be seen.
    if (!this.leap && (brushHop || (this.rest <= 0 && Math.hypot(this.x - p.x, this.y - p.y) > 94))) {
      const dx = brushHop ? p.hopDir[0] : Math.cos(p.aimA);
      const x = Math.min(g.world.w - 18, Math.max(18, p.x + (brushHop ? 78 : -32) * dx));
      const y = Math.max(40, Math.min(g.world.h - 14, p.y - 49 + (brushHop ? 78 * p.hopDir[1] : 0)));
      this.leap = { fromX: this.x, fromY: this.y, x, y, age: 0 };
      this.facing = x < this.x ? -1 : 1;
    }
    const jump = this.leap;
    if (jump) {
      jump.age += dt;
      const t = Math.min(1, jump.age / .29);
      this.x = jump.fromX + (jump.x - jump.fromX) * t;
      this.y = jump.fromY + (jump.y - jump.fromY) * t;
      this.lift = 4 * t * (1 - t) * 32;
      if (t === 1) {
        this.rest = .09; this.leap = null;
        if (g.options.shake !== false) g.particles.ripple(this.x, this.y, '#fce98b');
      }
    } else if (Math.abs(p.x - this.x) > 24) this.facing = Math.sign(p.x - this.x);
  }

  draw(ctx, player, motion) {
    const lift = motion ? this.lift : 0;
    const hue = PIGMENTS[this.drop?.pigment ?? player.pigment];
    oval(ctx, this.x, this.y, 17, 4, 'rgba(36,59,46,.26)');
    ctx.save(); ctx.translate(this.x, this.y - lift);
    ctx.scale(this.facing, 1);
    drawFroglet(ctx, hue, motion ? this.age : 0, lift);
    ctx.restore();
    const d = this.drop;
    if (!d) return;
    // The tiny landing ripple is friendly pigment, distinct from a hostile
    // red warning. The droplet and its wake share one parabola.
    const t = d.age / CHORUS.flight;
    ctx.save(); ctx.translate(d.x, d.y); ctx.globalAlpha = .66;
    oval(ctx, 0, 0, 17 + t * 14, 7 + t * 5, 'transparent', hue.light, 2);
    ctx.restore();
    for (let i = 3; i >= 0; i--) {
      const u = t - i * .055;
      if (u < 0 || (i && !motion)) continue;
      const x = d.fromX + (d.x - d.fromX) * u;
      const y = d.fromY + (d.y - d.fromY) * u - (motion ? 4 * u * (1 - u) * 91 : 0);
      const r = i ? 5 - i : 10;
      oval(ctx, x, y, r, r, i ? hue.light : hue.color, '#fff1b4', 1.4);
      if (!i) {
        oval(ctx, x - 3, y - 4, 3.6, 2.1, '#fff6d7');
        oval(ctx, x + 4, y + 5, 2.3, 1.4, hue.light);
      }
    }
  }
}

function oval(ctx, x, y, w, h, fill, stroke, line = 1.5) {
  ctx.beginPath(); ctx.ellipse(x, y, w, h, 0, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
}

// A golden spring peeper, with ink-dipped toes and a translucent throat.
export function drawFroglet(ctx, hue, age = 0, lift = 0) {
  const ink = '#4d3824', back = '#e4a039', gold = '#f9ca58';
  const air = lift / 32, breath = .5 + .5 * Math.sin(age * 4);
  ctx.save(); ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const x = side * 10;
    oval(ctx, x, -4, 6, 5, back, ink);
    const foot = x + side * (2 + air * 4);
    ctx.beginPath(); ctx.moveTo(x, -4); ctx.lineTo(foot, air * 6);
    ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.stroke();
    oval(ctx, foot, air * 6, 5, 2.2, hue.light, ink, 1.1);
  }
  oval(ctx, -1, -9, 12, 10, gold, ink);
  oval(ctx, 1, -6, 9, 6, '#ffedaf');
  oval(ctx, 2, -15, 15, 8.5, gold, ink);
  for (const x of [-6, 10]) {
    oval(ctx, x, -20, 6.2, 6.7, gold, ink);
    oval(ctx, x + .5, -20, 4, 4.7, '#fff8d6');
    oval(ctx, x + 1.4, -20, 2.9, age % 3.7 > 3.55 ? .7 : 3.6, '#362616');
    if (age % 3.7 <= 3.55) oval(ctx, x + 2.4, -21.5, 1.05, 1, '#fff');
    oval(ctx, x, -13, 2.6, 1.65, '#e48551');
  }
  oval(ctx, 2, -18, 2.6, 1.9, hue.color);
  ctx.beginPath(); ctx.moveTo(-2, -13); ctx.quadraticCurveTo(2, -10, 7, -13);
  ctx.lineWidth = 1.45; ctx.strokeStyle = ink; ctx.stroke();
  const r = 4 + breath * 2.5 + 1.8 * air;
  oval(ctx, 3, -6, r + 1, r, hue.light, ink, 1.1);
  oval(ctx, 5, -8, 1.6, 1, '#fff9dd');
  ctx.restore();
}
