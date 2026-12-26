// A tiny, playable pond on the victory paper. Only friends met on this
// journey take a seat. No world entities, save data or particles follow them.
import { PIGMENTS, PIGMENT_ORDER } from './logic.js';
import { TAU, clamp } from './math.js';
import { drawKoi } from './studio.js';
import { drawFroglet } from './chorus.js';
import { drawGardenSnail, drawSwallowtail } from './repaint.js';
import { drawDragonfly } from './dragonflies.js';
import { drawNewt } from './newt.js';
import { drawOwl } from './owl.js';

const ORDER = ['snail', 'butterfly', 'koi', 'froglet', 'owl', 'newt', 'moth', 'dragonfly'];
const STEP = 90, BANK = 109, BEAT = .16;

export class Reunion {
  constructor(friends = {}) {
    this.guests = [];
    for (const kind of ORDER) {
      const friend = friends[kind];
      if (!friend) continue;
      const colors = Array.isArray(friend) ? friend.slice(0, 3) : typeof friend === 'string' ? [friend] : [];
      const ink = colors.find(c => PIGMENTS[c] && c !== 'dry') || (kind === 'moth' ? 'red' : 'blue');
      this.guests.push({ kind, colors, ink, greet: -10 });
    }
    this.focus = -1;
    this.origin = 0;
    this.wash = null;
    this.sent = -10;
    this.lastNote = -10;
    this.buttons = null;
  }

  update(g) {
    const n = this.guests.length;
    if (!n) return;
    const { mouse, mouseMoved, kb } = g.input;
    const pad = g._gp?.connected && g._gp.held;
    // D-pad left/right and X/Y leave up/down and A/B to the menu.
    // A held button carried in from the fight is never a new gesture.
    const down = pad ? pad[14] | pad[15] << 1 | pad[2] << 2 | pad[3] << 3 : 0;
    const edge = this.buttons === null ? 0 : down & ~this.buttons;
    this.buttons = down;
    const old = this.focus, t = g.endT;
    const click = mouse.lPressed || mouse.rPressed;
    if (mouseMoved || click) {
      const at = Math.round((mouse.x - g.cw / 2) / STEP + (n - 1) / 2);
      this.focus = at >= 0 && at < n && mouse.y >= 26 && mouse.y <= 149 ? at : -1;
    }
    const left = kb.has('arrowleft') || kb.has('a') || (edge & 1);
    const right = kb.has('arrowright') || kb.has('d') || (edge & 2);
    if (left) this.focus = this.focus <= 0 ? n - 1 : this.focus - 1;
    else if (right) this.focus = (this.focus + 1) % n;
    const color = kb.has('1') ? 0 : (kb.has('2') || (edge & 4)) ? 1 : (kb.has('3') || (edge & 8)) ? 2 : -1;
    const splash = color >= 0 || (click && this.focus >= 0);
    if (splash) {
      this.sent = t;
      this.origin = Math.max(0, this.focus);
      const oldInk = PIGMENT_ORDER.indexOf(this.guests[this.origin].ink);
      this.wash = PIGMENT_ORDER[color >= 0 ? color : (oldInk + (mouse.rPressed ? 2 : 1)) % 3];
    }
    if (splash || left || right || (this.focus >= 0 && old !== this.focus)) {
      const i = splash ? this.origin : this.focus;
      if (!splash) this.guests[i].greet = t;
      if (t - this.lastNote > .09) {
        g.sfx?.('garden-note', { pig: splash ? this.wash : this.guests[i].ink, note: i % 6 });
        this.lastNote = t;
      }
    }
    // The new wash travels out in both directions. Leave it on the flowers
    // until the next brush stroke, keeping each creature's own colors.
    if (this.wash) {
      const reach = g.options.shake === false ? n : (t - this.sent) / BEAT;
      for (let i = 0; i < n; i++) if (Math.abs(i - this.origin) <= reach) this.guests[i].ink = this.wash;
      if (reach >= n - 1) this.wash = null;
    }
  }

  draw(g, c) {
    const n = this.guests.length;
    if (!n) return;
    const quiet = g.options.shake === false, t = quiet ? 0 : g.endT;
    const half = (n - 1) * STEP / 2;
    const idle = this.sent < 0 ? t : t - this.sent;
    c.save(); c.translate(g.cw / 2, BANK);
    c.lineCap = c.lineJoin = 'round';
    pond(c, half + 73, n);
    for (let i = 0; i < n; i++) {
      const guest = this.guests[i], ink = PIGMENTS[guest.ink];
      // A slow spontaneous wave after a few seconds of quiet. A stroke
      // starts a new one immediately. Only timestamps, never a queue.
      const wave = this.sent >= 0 && idle < 6 ? idle - BEAT * Math.abs(i - this.origin) : idle % 6 - BEAT * i;
      const age = Math.min(t - guest.greet, wave < 0 ? 10 : wave);
      const hop = quiet ? 0 : Math.sin(Math.PI * clamp(age / .67, 0, 1));
      const active = this.focus === i;
      c.save(); c.translate(i * STEP - half, 6 * Math.sin(i * 4));
      if (active) {
        dab(c, 0, -27, 42, 39, '#fff6bc36');
        dab(c, 0, -27, 35, 34, '#fff6bc36');
      }
      pad(c, i, ink, active, hop, guest.kind === 'koi');
      visitor(c, guest, t, hop, quiet, i * STEP > half);
      if (hop > .01) heart(c, age / .67, ink);
      c.restore();
    }
    c.restore();
  }
}

function visitor(c, guest, t, hop, quiet, mirror) {
  const { kind, colors } = guest;
  const bob = quiet ? 0 : Math.sin(t * 2.8) * 3;
  c.save(); c.scale(mirror ? -1 : 1, 1);
  switch (kind) {
    case 'froglet':
      c.translate(0, -4 - 27 * hop); c.scale(1.65, 1.65);
      drawFroglet(c, PIGMENTS[guest.ink], t, hop * 32); break;
    case 'koi':
      c.translate(8, -15 - hop * 29); c.scale(1.58, 1.58);
      drawKoi(c, { x: 0, y: 0, angle: -.23 - .45 * hop, age: 1.25 + t * .58, colors }); break;
    case 'owl':
      c.translate(0, -26 - hop * 17); c.scale(1.12, 1.12);
      drawOwl(c, colors[0], hop, t % 4.8 > 4.64); break;
    case 'newt':
      c.translate(2, -15 - hop * 16); c.rotate(-.18 - hop * .28); c.scale(1.18, 1.18);
      drawNewt(c, t * 2.1 + hop * 2); break;
    case 'snail':
      drawGardenSnail(c, colors, -5, -3 - hop * 6, 1.35, { phase: .25 * Math.sin(t), hello: hop }); break;
    case 'butterfly':
      c.translate(0, -41 + bob - hop * 14); c.scale(2.1 + .18 * Math.cos(t * 8), 2.1);
      drawSwallowtail(c, { x: -9, y: 19, butterfly: { left: colors[0], right: colors[1], tail: colors[2], age: 0 } }, false);
      break;
    case 'dragonfly':
      c.translate(5, -40 - bob - hop * 10); c.scale(1.22, 1.22);
      drawDragonfly(c, { x: 0, y: 0, age: t, turn: -.36 - .25 * hop, ink: colors[0],
        accent: colors[1], flash: hop, home: { seed: 3 } }, quiet); break;
    case 'moth':
      c.translate(0, -37 + bob - hop * 16);
      moth(c, .9 + .08 * Math.cos(t * 6) + hop * .1); break;
  }
  c.restore();
}

function dab(c, x, y, w, h, fill, angle = 0) {
  c.beginPath(); c.ellipse(x, y, w, h, angle, 0, TAU); c.fillStyle = fill; c.fill();
}

function pond(c, w, n) {
  // A brushy screen of shadow behind the guests keeps them distinct from
  // the reeds, whatever was in frame when the Wyrm sank.
  dab(c, 0, -22, w, 51, '#17354970');
  for (let i = 0; i < n; i++) {
    const x = STEP * (i - (n - 1) / 2);
    dab(c, x, -31, 65, 42, '#17354957', -.1);
    dab(c, x - 4, -29, 52, 55 + Math.cos(i * 7) * 5, '#15394e5e', .3);
    dab(c, x + 11, -34, 49, 42, '#44676742', -.4);
    for (let j = 0; j < 5; j++) {
      const u = x + (j - 2) * 19, v = -47 - Math.cos(j * 5 + i * 2.7) * 26;
      dab(c, u, v, 3, 3.4, '#ffdc7042');
      dab(c, u, v, 1, 1.6, '#fff3ac');
    }
  }
  dab(c, 0, 8, w + 15, 31, '#173f48ab');
  dab(c, -3, 3, w, 29, '#2c6967');
  dab(c, 5, 11, w - 10, 20, '#5d9e91');
  dab(c, -2, 10, w - 21, 17, '#377b78');
  for (let d = -1; d <= 1; d += 2) {
    c.save(); c.scale(d, 1); c.translate(w - 19, 3);
    for (let i = 0; i < 6; i++) {
      const x = 11 * i - 16, y = -23 - 15 * Math.sin(1 + i * 2) - (i === 1 ? 18 : 0);
      c.beginPath(); c.moveTo(-6, 1); c.quadraticCurveTo(-8, y * .82, x, y);
      c.quadraticCurveTo(3, y * .58, 1, 1); c.fillStyle = i % 2 ? '#83af5a' : '#407860'; c.fill();
      c.strokeStyle = '#234e3e'; c.lineWidth = 1.3; c.stroke();
      if (i === 1 || i === 4) {
        dab(c, x, y - 4, 4.2, 11, '#60362d', i === 1 ? -.2 : .6);
        dab(c, x, y - 6, 2.4, 8, '#dd9350', i === 1 ? -.2 : .6);
        dab(c, x, y - 11, 1.8, 3, '#ffed95');
      }
    }
    dab(c, 6, 2, 26, 6, '#4a7e49', -.13);
    dab(c, 8, 0, 24, 4, '#a4c766', -.13);
    dab(c, 16, -2, 4, 1.6, '#fff9b3');
    dab(c, -8, 9, 23, 1.2, '#f3efb6');
    c.restore();
  }
}

function pad(c, i, ink, active, hop, fish) {
  if (fish) {
    dab(c, 5, 3, 39, 9, '#68b9a9');
    dab(c, 5, 2, 33, 8, '#3e8a8a');
  } else {
    c.save(); c.rotate(.045 * Math.sin(2 + i * 2));
    dab(c, -2, 6, 40, 8, '#184544b9');
    c.beginPath(); c.moveTo(-6, 1);
    c.bezierCurveTo(-59, 3, -31, -16, 7, -12);
    c.bezierCurveTo(61, -8, 34, 16, -23, 7); c.closePath();
    c.fillStyle = i % 2 ? '#8eb844' : '#a6ca62'; c.fill();
    c.strokeStyle = '#275839'; c.lineWidth = 2; c.stroke();
    dab(c, 4, -3, 30, 6, '#65984b');
    dab(c, 18, 5, 12, 1.6, '#d8ea88', -.15);
    dab(c, -22, -3, 6, 1.4, '#cfe880');
    dab(c, -28, -4, 2, 1.4, '#fff9cb');
    c.restore();
  }
  dab(c, -9, 16, 20 + 11 * hop, 1.2, '#c6ecce');
  dab(c, 17, 21, 14, 1.1, ink.light);
  dab(c, -27, 22, 5, 1, '#f8ffce');
  c.save(); c.translate(29 + 8 * Math.cos(i * 5), 14);
  c.scale(1 + .3 * hop, 1 + .3 * hop);
  dab(c, -8, 0, 12, 3, '#a5c459', .3);
  dab(c, 9, -2, 11, 3.2, '#7bab53', -.4);
  if (active) dab(c, 0, -5, 18, 14, '#fff0b8a6');
  for (let j = -2; j <= 2; j++) {
    const a = j * .65;
    dab(c, Math.sin(a) * 7, -Math.cos(a) * 7, 4, 8, ink.color, a);
    dab(c, Math.sin(a) * 9, -Math.cos(a) * 9, 3, 5.5, ink.light, a);
    dab(c, Math.sin(a) * 11, -Math.cos(a) * 11, 1.2, 2.8, '#fff5cc', a);
  }
  dab(c, 0, -1, 5, 3, '#ffc047'); dab(c, -1, -2, 2.7, 1.6, '#fff7ac');
  c.restore();
}

function heart(c, phase, ink) {
  const size = Math.sin(phase * Math.PI);
  c.save(); c.translate(-36 + 3 * size, -60 - phase * 35); c.scale(size, size);
  c.beginPath(); c.moveTo(0, 8);
  c.bezierCurveTo(-18, -4, -6, -14, 0, -6);
  c.bezierCurveTo(6, -14, 18, -4, 0, 8);
  c.fillStyle = ink.color; c.fill(); c.strokeStyle = '#fff7ce'; c.lineWidth = 2; c.stroke();
  dab(c, -5, -4, 2, 2, '#fff7ce');
  dab(c, -10, 10, 2, 3, ink.light); dab(c, 10, 15, 2.4, 3.6, '#ffe281');
  c.restore();
}

// Give the Lantern Moth a peaceful face, without the combat tell or label.
function moth(c, spread) {
  const edge = '#563e3d';
  dab(c, 0, 0, 42, 31, '#fff3a32e');
  for (let d = -1; d <= 1; d += 2) {
    c.save(); c.scale(spread * d, 1);
    dab(c, 16, 7, 17, 12, edge, .3);
    dab(c, 16, 7, 15, 10, '#e1a06b', .3);
    dab(c, 18, -3, 22, 14, edge, -.57);
    dab(c, 18, -3, 20, 12, '#f7d99e', -.57);
    dab(c, 19, -6, 18, 6, '#fff3c0', -.57);
    dab(c, 25, -7, 5, 6, '#995e43', .4);
    dab(c, 25, -8, 2, 3, '#ffdb76', .4);
    dab(c, 20, 12, 3, 2.2, '#fff3c0', .4);
    c.beginPath(); c.moveTo(3, -11); c.quadraticCurveTo(9, -26, 14, -21);
    c.strokeStyle = edge; c.lineWidth = 2; c.stroke();
    dab(c, 14, -21, 2, 2.4, '#ffe399');
    c.restore();
  }
  dab(c, 0, 2, 8, 17, edge); dab(c, 0, 2, 6, 15, '#ffe285');
  dab(c, 0, -6, 11, 10, edge); dab(c, 0, -6, 9, 8, '#fff1c3');
  for (let d = -1; d <= 1; d += 2) {
    dab(c, d * 4, -7, 2.2, 3, edge); dab(c, d * 4 - .5, -8, .95, 1, '#fff');
    dab(c, d * 6, -3, 1.8, 1.1, '#ed9974');
  }
}
