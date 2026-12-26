// A lantern owl with a moon-white face, stained flight feathers and a
// single spark nestled under its chin. Shared by the bank, book and reunion.
import { centerText, uiFont, paperPanel, paperEnd } from './ui.js';
import { PIGMENTS, OWL, paintMoon, owlCanRelight, lanternState } from './logic.js';
import { TAU } from './math.js';

const INK = '#30233c', SNOW = '#fff4ce', GOLD = '#ffcd61';
function oval(c, x, y, rx, ry, fill, angle = 0, line = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = fill; c.fill();
  if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); }
}

function star(c, x, y, r, ink) {
  c.beginPath(); c.moveTo(x, y - r);
  for (const [dx, dy] of [[.25,-.25],[1,0],[.25,.25],[0,1],[-.25,.25],[-1,0],[-.25,-.25]]) {
    c.lineTo(x + r * dx, y + r * dy);
  }
  c.closePath(); c.fillStyle = ink; c.fill();
}

export function drawOwl(c, hue = 'blue', spread = 0, blink = false, spark = true) {
  const { color, light } = PIGMENTS[hue];
  c.save();
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    for (let i = 0; i < 2; i++) oval(c, 4 + i * 3.1, 18, 2.2, 3.4, GOLD, -.12, 1.1);
    c.translate(11, 1); c.rotate(.94 - 1.63 * spread);
    for (let j = 0; j < 4; j++) {
      const r = 7 + (10 - j * 1.3) * spread;
      c.save(); c.rotate((j - 1) * (.22 + .13 * spread));
      oval(c, r, 0, r, 3.9, j % 2 ? light : color, 0, 1.3);
      oval(c, r * 1.55, 0, 2.1, 1.3, SNOW);
      c.restore();
    }
    c.restore();
  }
  oval(c, 0, 6, 14, 14, color, 0, 2);
  oval(c, 0, 8, 11, 11, SNOW);
  for (const d of [-1, 1]) {
    oval(c, d * 7.2, 12, 1.25, 2.3, color, d * .42);
    oval(c, d * 4.3, 15.7, 1.1, 1.6, light, d * .42);
    c.beginPath(); c.moveTo(d * 6, -14); c.lineTo(d * 16, -22);
    c.quadraticCurveTo(d * 18, -14, d * 14, -6);
    c.fillStyle = color; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.8; c.stroke();
  }
  oval(c, 0, -6, 18.5, 14.5, color, 0, 2);
  for (const d of [-1, 1]) {
    oval(c, d * 7.1, -4.6, 9.4, 10.6, SNOW, d * .42);
    oval(c, d * 7.7, -6, 6.7, 7, GOLD);
    oval(c, d * 7.7, -6, 5.3, blink ? .95 : 5.8, INK);
    if (!blink) {
      oval(c, d * 7.7 + 1.5, -8.2, 1.8, 2, '#fffef6');
      oval(c, d * 7.7 - 1.7, -3.6, .9, 1, SNOW);
    }
    oval(c, d * 11.5, 0, 2.6, 1.25, '#e99272');
  }
  c.beginPath(); c.moveTo(-2.6,-1); c.lineTo(0,3.8); c.lineTo(2.6,-1); c.closePath();
  c.fillStyle = '#ed9e32'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.2; c.stroke();
  star(c, 0, -15, 3.5, SNOW);
  oval(c, 0, 10, 4.3, 4.3, spark ? '#f79e2d' : light, 0, 1.2);
  if (spark) star(c, 0, 10, 4.2, '#fffed3');
  c.restore();
}

// The moon is a small pool of its own. Each reflected star takes one hue.
// All animation is local so this visitor can't affect generation or drops.
function drawMoon(c, colors, t) {
  oval(c, 0, 4, 88, 46, '#191c47', -.03, 3);
  oval(c, 0, 4, 81, 41, '#485589', -.03);
  oval(c, 0, 4, 75, 38, '#292657', -.03);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + .3;
    star(c, 68 * Math.cos(a), 5 + 29 * Math.sin(a), 2.6 + Math.sin(t * 3 + i), SNOW);
  }
  // Crescent cradling the sleeping bird
  c.beginPath(); c.moveTo(-45, -55);
  c.bezierCurveTo(-36, 1, 25, 14, 50, -29);
  c.bezierCurveTo(38, 38, -72, 22, -45, -55);
  c.fillStyle = GOLD; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
  c.beginPath(); c.moveTo(-44, -46);
  c.bezierCurveTo(-39, 0, 19, 15, 44, -18);
  c.bezierCurveTo(19, 24, -53, 9, -44, -46);
  c.fillStyle = SNOW; c.fill();
  const hues = ['red', 'blue', 'green'];
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 32, y = i === 1 ? 25 : 20;
    const lit = colors.includes(hues[i]), p = PIGMENTS[hues[i]];
    oval(c, x, y, 14, 14, lit ? GOLD : SNOW, 0, 2);
    oval(c, x, y, 11, 11, p.color);
    if (lit) star(c, x, y, 10, '#ffffdf');
    else oval(c, x, y, 7, 7, INK);
  }
}

export class LanternOwl {
  constructor(game) {
    this.game = game;
    this.colors = [];
    this.x = OWL.x; this.y = OWL.y - 31;
    this.t = this.flash = 0;
    this.spent = false;
  }
  get bonded() { return this.colors.length === 3; }
  get hue() { return this.colors.at(-1) || 'blue'; }

  onStroke(stroke) {
    if (this.bonded || !paintMoon(this.colors, stroke)) return;
    const g = this.game;
    if (g.options.shake !== false) {
      this.flash = .6;
      g.particles.ripple(OWL.x, OWL.y, PIGMENTS[this.hue].light);
    }
    g.sfx('wickCatch');
    if (this.bonded) {
      g.addBanner('The owl saves one last light for the Wyrm.', 3.2, 186);
      g.studio.archive('study', 'The lantern owl');
    }
  }

  // Runs after both sources of drain and before updating the light radius.
  rescue(g) {
    if (!this.bonded || this.spent || !g.player.alive || !owlCanRelight(g.heron, g.lantern)) return;
    this.spent = true;
    g.lantern = lanternState(OWL.fuel, true);
    this.flash = g.options.shake === false ? 0 : .9;
    g.sfx('wickCatch');
    g.paint.note(g.player.x, g.player.y - 58, 'Owl light!', this.hue);
  }

  update(dt) {
    const g = this.game, p = g.player;
    const still = g.options.shake === false;
    this.t = still ? 0 : (this.t + dt) % (TAU * 8);
    this.flash = still ? 0 : Math.max(0, this.flash - dt);
    if (!this.bonded) return;
    const ease = still ? 1 : 1 - Math.exp(-dt * 7);
    this.x += (p.x - 49 - this.x) * ease;
    this.y += (p.y - 73 + Math.sin(this.t * 3) * 7 - this.y) * ease;
  }

  drawHint(ctx) {
    const g = this.game;
    if (this.bonded || Math.hypot(g.player.x - OWL.x, g.player.y - OWL.y) > 260) return false;
    const w = Math.min(448, g.cw - 32);
    const c = paperPanel(ctx, (g.cw - w) / 2, g.ch - 65, w, 42, { seed: 87 });
    centerText(c, 'Paint the owl’s moon red, blue and green.', g.cw / 2, g.ch - 38, uiFont(16), INK);
    paperEnd(ctx);
    return true;
  }

  draw(c, v) {
    if (Math.abs(OWL.x - v.x - v.w / v.scale / 2) < v.w / v.scale / 2 + 100) {
      c.save(); c.translate(OWL.x, OWL.y);
      drawMoon(c, this.colors, this.t);
      c.restore();
    } else if (!this.bonded) return;
    const g = this.game;
    const scale = this.bonded ? (g._umbraEngaged ? .68 : .87) : 1.18;
    c.save(); c.translate(this.x, this.y);
    if (this.flash > 0) {
      const dx = this.spent ? g.player.x - this.x : 0, dy = this.spent ? g.player.y - this.y : 0;
      for (let i = 0; i < 8; i++) {
        const f = (1 - this.flash + i / 8) % 1;
        const a = i * TAU / 8, r = this.spent ? 11 : 36 + f * 27;
        star(c, dx * f + Math.cos(a) * r, dy * f + Math.sin(a) * r, 5 * this.flash, GOLD);
      }
    }
    c.scale(scale, scale);
    const spread = this.bonded ? .64 + .34 * Math.sin(this.t * 12) : this.flash;
    drawOwl(c, this.hue, spread, !this.colors.length || this.t % 4.5 > 4.35, !this.spent);
    c.restore();
  }

  reveal(mask, v) {
    const sprite = this.game._lanternSprite;
    if (!sprite) return;
    const r = (this.bonded ? 64 : 215) * v.scale;
    const x = (this.x - v.x) * v.scale, y = (this.y - v.y) * v.scale;
    if (x < -r || x > v.w + r || y < -r || y > v.h + r) return;
    mask.save();
    mask.globalAlpha = this.spent ? .48 : .94;
    mask.drawImage(sprite, x - r, y - r, 2 * r, 2 * r);
    mask.restore();
  }
}
