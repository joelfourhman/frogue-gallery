// Dragonflies are visitors to painted reed beds, never light sources for
// combat, moths or fuel. Only the most recently painted visitor scouts.
import { LANTERN, PIGMENTS } from './logic.js';
import { TAU } from './math.js';

const LIMIT = 2;
const REACH = 450;

function visible(fly, view) {
  return fly.x >= view.x - 100 && fly.y >= view.y - 100 &&
    fly.x <= view.x + view.w / view.scale + 100 && fly.y <= view.y + view.h / view.scale + 100;
}

// Idle on the spot when already refilling. On a hop favor the way the
// frog is travelling, otherwise find the nearest real source of fuel.
function scout(g, hopping) {
  const p = g.player, world = g.world, tuning = g._lanternTuning || LANTERN;
  let target = null, best = Infinity;
  for (let kind = 0; kind < 2; kind++) {
    const sites = kind ? world.fireflies : world.restSpots;
    if (!sites) continue;
    const radius = kind ? tuning.fireflyRadius : tuning.restSpotRadius;
    for (const site of sites) {
      const dx = site.x - p.x, dy = site.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 > REACH * REACH || Math.abs(dy) > 300) continue;
      if (d2 <= radius * radius) return null;
      const ahead = hopping && p.hopDir ? dx * p.hopDir[0] + dy * p.hopDir[1] : 0;
      if (ahead < -24) continue;
      const score = Math.sqrt(d2) - radius - ahead * .45;
      if (score >= best || world.isValidSpawn?.(site.x, site.y, p.r) === false) continue;
      best = score;
      target = site;
    }
  }
  return target;
}

export class Dragonflies {
  constructor(game) {
    this.game = game;
    this.flies = [];
  }

  // Called after a real change to a painted part. The wing colors belong
  // to that same plant, so erasing a color also lifts it from the insect.
  paint(prop, stroke) {
    if (prop.kind !== 'lanterns' && prop.kind !== 'reeds') return;
    const flies = this.flies;
    const index = flies.findIndex(f => f.home === prop);
    let fly = index < 0 ? null : flies.splice(index, 1)[0];
    if (prop.pigment === 'dry' || (!fly && stroke.pigment === 'dry')) return;
    if (!fly) {
      if (flies.length >= LIMIT) flies.pop();
      const quiet = this.game.options.shake === false;
      fly = { home: prop, x: prop.x, y: prop.y - (quiet ? perchHeight(prop) : 38), age: 0, turn: 0 };
    }
    fly.ink = prop.pigment;
    fly.accent = prop.parts.find(p => p.pigment !== 'dry' && p.pigment !== fly.ink)?.pigment;
    fly.flash = stroke.kind === 'splash' ? 1 : .76;
    fly.target = null;
    fly.hover = 0;
    fly.trip = 0;
    fly.wait = .55;
    flies.unshift(fly);
  }

  update(dt) {
    const g = this.game, p = g.player, flies = this.flies;
    if (!flies.length || !p || !p.alive || g.heron?._intro <= 0 || !(dt > 0)) return;
    const quiet = g.options.shake === false;
    for (const fly of flies) {
      const home = fly.home, perch = home.y - perchHeight(home);
      if (quiet) {
        fly.x = home.x; fly.y = perch; fly.turn = 0;
        fly.target = null; fly.trip = 0; fly.flash = 0; fly.hover = 0;
        continue;
      }
      fly.age += dt;
      fly.wait -= dt;
      fly.flash = Math.max(0, fly.flash - dt);
      fly.trip = Math.max(0, fly.trip - dt);
      const lead = fly === flies[0], hop = lead && g._hopStart;
      if (!lead || !fly.trip) fly.target = null;
      const low = g.lantern?.fuel < .36;
      if (lead && (hop || (low && fly.wait <= 0 && !fly.trip)) &&
          Math.hypot(home.x - p.x, home.y - p.y) <= 260) {
        fly.target = scout(g, hop);
        if (fly.target) {
          const tuning = g._lanternTuning || LANTERN;
          fly.radius = g.world.restSpots?.includes(fly.target) ? tuning.restSpotRadius : tuning.fireflyRadius;
        }
        fly.trip = fly.target ? 4.5 : 0;
        fly.wait = 1;
        if (hop) fly.flash = 1;
      }
      const t = fly.age * 2.6 + home.seed;
      let x = home.x + Math.cos(t) * 29, y = perch - 14 + Math.sin(2 * t) * 10;
      if (fly.target) {
        x = fly.target.x + Math.cos(t) * 19;
        y = fly.target.y - 34 + Math.sin(2 * t) * 7;
        if (fly.trip > .75 && Math.hypot(fly.target.x - p.x, fly.target.y - p.y) <= fly.radius) {
          fly.flash = .9; fly.trip = .75; fly.wait = 1.4;
        }
      } else {
        x += Math.sin(t * 1.5) * fly.flash * 52;
        y -= Math.sin(fly.flash * Math.PI) * 45;
      }
      const dx = x - fly.x, dy = y - fly.y, distance = Math.hypot(dx, dy);
      fly.hover = fly.target ? Math.min(fly.trip * 2, Math.max(0, 1 - distance / 64)) : 0;
      const move = Math.min(1 - Math.exp(-dt * 7), 290 * dt / Math.max(1, distance));
      // Bank into the turn and trace a shallow arc on long flights.
      const curve = Math.sin(t * 1.5) * .3 * Math.min(1, distance / 110);
      fly.x += (dx - curve * dy) * move;
      fly.y += (dy + curve * dx) * move;
      const angle = Math.atan2(dy - 16, dx);
      fly.turn += Math.atan2(Math.sin(angle - fly.turn), Math.cos(angle - fly.turn)) * Math.min(1, dt * 11);
    }
  }

  // The caller has the shared lantern mask in destination-out mode. Reveal
  // a small pool beneath each visitor, never during a guardian encounter.
  reveal(mask, view) {
    const g = this.game;
    if (!this.flies.length || g.heron?._intro <= 0 || !g._lanternSprite) return;
    mask.save();
    for (const fly of this.flies) {
      if (!visible(fly, view)) continue;
      // As the scout settles, share its single pool with the actual refill.
      const r = (68 + 29 * Math.max(fly.flash, fly.hover)) * view.scale;
      const x = fly.x + (fly.target ? (fly.target.x - fly.x) * fly.hover * .4 : 0);
      const y = fly.y + (fly.target ? (fly.target.y - fly.y) * fly.hover * .4 : 0);
      mask.globalAlpha = .77;
      mask.drawImage(g._lanternSprite, (x - view.x) * view.scale - r,
        (y - view.y) * view.scale - r, r * 2, r * 2);
    }
    mask.restore();
  }

  draw(ctx, view) {
    if (this.game.heron?._intro <= 0) return;
    for (const fly of this.flies) if (visible(fly, view)) drawDragonfly(ctx, fly, this.game.options.shake === false);
  }
}

function perchHeight(prop) { return prop.kind === 'reeds' ? 69 : 60; }

function dab(c, x, y, rx, ry, ink, turn = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, TAU); c.fillStyle = ink; c.fill();
}

export function drawDragonfly(c, fly, quiet) {
  const ink = PIGMENTS[fly.ink], accent = PIGMENTS[fly.accent] || ink;
  const time = quiet ? 0 : fly.age, glow = quiet ? 0 : fly.flash;
  c.save(); c.translate(fly.x, fly.y);
  c.lineCap = 'round';
  if (fly.hover && !quiet) {
    const x = fly.target.x - fly.x, y = fly.target.y - fly.y;
    c.globalAlpha = fly.hover;
    dab(c, x, y, 24, 12, 'rgba(253,243,159,.22)');
    for (let i = 0; i < 7; i++) {
      const t = (time * .86 + i / 7) % 1;
      c.globalAlpha = fly.hover * Math.sin(t * Math.PI);
      dab(c, x * (1 - t) + Math.sin(i * 7 + t * 4) * 18, y * (1 - t), 2.2, 2.8,
        i % 2 ? '#fff2a4' : '#ccffb5');
    }
    c.globalAlpha = 1;
  } else dab(c, 0, 34, 19, 4, 'rgba(24,48,62,.19)');
  dab(c, 0, 0, 32 + glow * 15, 29 + glow * 15, 'rgba(124,239,212,.10)');
  dab(c, 0, 0, 23 + glow * 6, 21 + glow * 6, 'rgba(241,253,172,.15)');
  c.rotate(fly.turn);
  if (!quiet) {
    for (let i = 0; i < 6; i++) {
      const t = (time * 1.42 + i / 6) % 1;
      c.globalAlpha = (1 - t) * .92;
      dab(c, -15 - t * (fly.target ? 52 : 30), Math.sin(i * 8 + t * 5) * t * 18,
        2.6 - t, 1.7 - t, i % 2 ? '#fff7b2' : accent.light);
    }
    c.globalAlpha = 1;
  }
  // Four translucent, veined wings sweep in opposing pairs. Narrow roots
  // leave the segmented abdomen visible even with the wings folded.
  const flick = quiet ? 0 : Math.sin(time * 33 + fly.home.seed);
  for (let side = -1; side <= 1; side += 2) {
    c.save(); c.scale(1, side * (.91 + flick * .11));
    for (let pair = 0; pair < 2; pair++) {
      c.save(); c.translate(pair ? -2 : 2, 0);
      c.rotate((pair ? .43 : -.38) + (quiet ? .45 : flick * (pair ? -.1 : .14)));
      c.beginPath(); c.moveTo(0, 1);
      c.bezierCurveTo(-8, 16, -8, 28, -2, 28);
      c.bezierCurveTo(6, 27, 4, 11, 0, 1);
      c.fillStyle = 'rgba(197,248,243,.75)'; c.fill();
      c.lineWidth = 1; c.strokeStyle = '#efffda'; c.stroke();
      dab(c, -2, 20, 2.7, 6, pair ? accent.light : ink.light, -.11);
      dab(c, -2, 23, 1.8, 3, pair ? accent.color : ink.color, -.11);
      c.beginPath(); c.moveTo(0, 2); c.quadraticCurveTo(-3, 11, -2, 20);
      c.moveTo(-2, 11); c.lineTo(2, 18);
      c.strokeStyle = '#4b8396'; c.lineWidth = .85; c.stroke();
      c.restore();
    }
    c.restore();
  }
  const bend = Math.sin(time * 5) * 3;
  for (let i = 0; i < 6; i++) {
    const x = -5 - i * 3.7, y = bend * i * i / 25;
    dab(c, x, y, 3.4, 3 - i * .19, '#183a48');
    dab(c, x, y - .28, 2.5, 2 - i * .14, i === 5 ? '#fff799' : i % 2 ? accent.light : ink.light);
  }
  dab(c, 2, 0, 8, 5, '#103d43');
  dab(c, 2, 0, 6, 3.5, ink.color);
  dab(c, 2, -1, 4, 1, '#fffbcf');
  for (let d = -1; d <= 1; d += 2) {
    dab(c, 10, d * 2.5, 4, 3.3, '#183545');
    dab(c, 11, d * 2.6, 2.5, 2.1, '#adebb2');
    dab(c, 12, d * 2, 1.2, 1, '#fffed4');
  }
  c.restore();
}
