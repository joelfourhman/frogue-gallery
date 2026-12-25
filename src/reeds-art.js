// The three Reeds guardians share a waterline and a way of displaying paint.
// Their silhouettes, fins and open/closed faces should read even in low light.
import { PIGMENTS, SILT_WYRM, WARDEN, UMBRA_WYRM, umbrDeepDark, umbrDualPartner, umbrSurfacePoint } from './logic.js';
import { TAU, clamp } from './math.js';

const INK = '#211f35';
const COLORS = ['red', 'blue', 'green'];
const SILT = { hide: '#805241', rim: '#e9ae69', eye: '#ffdb64', throat: '#e17e4d' };
const PALE = { hide: WARDEN.paleHue, rim: '#fff4d2', eye: '#cfff91', throat: WARDEN.mawGlow };
const NIGHT = { hide: UMBRA_WYRM.hue, rim: UMBRA_WYRM.hueLight, eye: '#ffdd7c', throat: '#e777af' };
const DEEP = { hide: UMBRA_WYRM.deepHue, rim: UMBRA_WYRM.deepHueLight, eye: '#86ffe5', throat: '#d873ff' };

function oval(c, x, y, rx, ry, color, angle = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = color; c.fill();
}

function face(c, h, palette, open, lit, now) {
  const { hide, rim, eye, throat } = palette;
  const sway = Math.sin(now * 3) * 4;
  c.lineCap = c.lineJoin = 'round';
  for (let side = -1; side <= 1; side += 2) {
    c.save(); c.scale(side, 1);
    // The Warden's bleached antlers, the twins' fluted horns and Silt's
    // trailing whiskers have different profiles against the water.
    c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.moveTo(9, -33);
    if (h.warden) {
      c.lineTo(30, -60); c.lineTo(32, -77); c.lineTo(37, -59);
      c.lineTo(50, -67); c.lineTo(34, -47); c.lineTo(25, -20);
    } else if (h.umbra) {
      c.quadraticCurveTo(38, -45, 42 + sway, -81);
      c.quadraticCurveTo(49 + sway, -48, 24, -16);
    } else {
      c.quadraticCurveTo(34, -45, 56, -30 + sway);
      c.quadraticCurveTo(37, -30, 25, -14);
    }
    c.closePath(); c.fillStyle = rim; c.fill(); c.stroke();
    c.strokeStyle = rim; c.lineWidth = 2;
    for (let j = 0; j < 3; j++) {
      const y = j * 10 - 20;
      c.beginPath(); c.moveTo(20, y - 12);
      c.quadraticCurveTo(38, y + 7, 53 - j * 5, y - 9 + sway);
      c.quadraticCurveTo(40, y + 14, 21, y + 17);
      c.fillStyle = hide; c.fill(); c.stroke();
    }
    if (h.wyrm) {
      c.beginPath(); c.moveTo(15, 8);
      c.bezierCurveTo(60, -2, 75, 44, 92, 27 + sway); c.stroke();
    }
    c.restore();
  }
  c.beginPath(); c.moveTo(0, -58);
  c.bezierCurveTo(43, -39, 40, 24, 0, 36);
  c.bezierCurveTo(-40, 24, -43, -39, 0, -58);
  c.fillStyle = hide; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
  c.strokeStyle = rim; c.lineWidth = 2; c.stroke();
  const blocked = h.umbra && umbrDeepDark(h) && !lit;
  const gape = open && !blocked ? 13 + sway * 0.55 : 2;
  oval(c, 0, 11, 21, gape + 3, INK);
  if (gape > 2) {
    oval(c, 0, 15, 15, gape * 0.68, throat);
    for (let j = -2; j <= 2; j++) {
      const x = j * 7, y = 11 - gape + j * j;
      c.fillStyle = '#fff2ce'; c.beginPath(); c.moveTo(x - 3, y);
      c.lineTo(x * 0.86, y + (Math.abs(j) === 2 ? 13 : 6)); c.lineTo(x + 3, y); c.fill();
    }
  }
  for (let side = -1; side <= 1; side += 2) {
    const x = side * 13;
    oval(c, x, -14, 11, 9, INK, -side * 0.42);
    oval(c, x, -14, 8, 5, h.awakened ? '#fffbd3' : eye, -side * 0.42);
    oval(c, x, -14, 1.7, 5, INK);
    oval(c, x - 3, -16, 1.6, 1.6, '#fff');
  }
  for (let i = 0; i < 3; i++) {
    const x = 11 * (i - 1), y = i === 1 ? -42 : -33;
    const color = COLORS[i], level = (h.hue?.[color] || 0) / (h.awakenNeed?.[color] || 45);
    oval(c, x, y, 5.4, 8, INK, (i - 1) * 0.55);
    oval(c, x, y, 4, 6, level > 0 ? PIGMENTS[color].color : hide, (i - 1) * 0.55);
    if (level >= 1) oval(c, x, y - 2, 2.8, 3.5, PIGMENTS[color].light);
  }
  if (blocked) {
    // A pair of dark shutters, with the same flame as the refill stones.
    c.strokeStyle = '#ffe4a6'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 8, 17, 0, TAU); c.fillStyle = INK; c.fill(); c.stroke();
    flame(c, 0, 17, now);
    c.beginPath(); c.moveTo(-13, 20); c.lineTo(13, -4); c.stroke();
  }
}

function flame(c, x, y, now) {
  c.beginPath(); c.moveTo(x, y);
  c.quadraticCurveTo(x - 13, y - 5, x + Math.sin(now * 5) * 3, y - 21);
  c.quadraticCurveTo(x + 13, y - 5, x, y);
  c.fillStyle = '#ffb253'; c.fill();
  oval(c, x, y - 5, 3, 5, '#fff7bd');
}

function coil(c, h, palette, x, y, direction, open, segments, now) {
  c.save(); c.translate(x, y); c.scale(direction, 1);
  c.globalAlpha *= open ? 1 : 0.46;
  for (let i = segments; i >= 1; i--) {
    const t = i / segments, r = 22 - 16 * t;
    const dx = -t * 235, dy = 40 + Math.sin(now * 3.2 - t * 8) * 19;
    oval(c, dx, dy + 6, r + 10, r, INK);
    oval(c, dx, dy + 4, r + 8, r - 1, palette.hide);
    oval(c, dx - 2, dy + 4 - r / 2, r * 0.52, 2.4, palette.rim, -0.28);
    if (i % 2) {
      c.beginPath(); c.moveTo(dx - 9, dy + 2 - r); c.lineTo(dx - 13, dy - r * 1.64);
      c.lineTo(dx + 7, dy + 5 - r); c.fillStyle = h.awakened ? palette.eye : palette.rim; c.fill();
    }
  }
  c.restore();
}

export function drawReedsGuardian(g, c, h, spec, now) {
  const open = h.phase === 'surfaced' || h.phase === 'mawOpen';
  const palette = spec === WARDEN ? PALE : spec === SILT_WYRM ? SILT : umbrDeepDark(h) ? DEEP : NIGHT;
  const x = h.x ?? g.world.w - 900, y = spec.surfaceY;
  const dual = spec === UMBRA_WYRM && open;
  const partner = dual ? umbrSurfacePoint(h, umbrDualPartner(h), g.world.w)[0] : x;
  const sink = clamp((h.sinking || 0) / 1.6, 0, 1);
  if (sink === 1) return;
  c.save(); c.globalAlpha = 1 - sink;
  if ((h.warden || h.umbra) && g.lantern?.lit && h._intro <= 0 && !h.sinking && g.player) {
    const p = g.player;
    c.save(); c.strokeStyle = palette.rim; c.lineWidth = 2; c.globalAlpha = 0.55;
    c.setLineDash([5, 10]); c.lineDashOffset = -now * 42;
    c.beginPath(); c.moveTo(p.x, p.y - 8);
    c.quadraticCurveTo((p.x + x) / 2, (p.y + y) / 2 - 50, x, y - 15); c.stroke(); c.restore();
  }
  const side = partner < x ? -1 : 1;
  coil(c, h, palette, x, y, side, open, spec.bodySegments, now);
  if (dual) coil(c, h, palette, partner, y, -side, open, spec.bodySegments, now + 1);
  for (let i = 0; i < (dual ? 2 : 1); i++) {
    c.save(); c.translate(i ? partner : x, y);
    if (open || h.warden) {
      const swell = Math.sin(now * 3 + i) * 3;
      c.strokeStyle = palette.rim; c.lineWidth = 1.6;
      c.beginPath(); c.ellipse(0, 24, 53 + swell, 18 + swell, 0, 0, TAU); c.stroke();
      c.translate(0, swell + sink * 50);
      face(c, h, palette, open, g.lantern?.lit, now + i);
    }
    c.restore();
  }
  c.restore();
}

// Reuse the cached lamp sprite to reveal light sources through the mask.
export function revealReedsLights(g, mask, v) {
  const light = (x, y, reach, strength) => {
    const sx = (x - v.x) * v.scale, sy = (y - v.y) * v.scale, r = reach * v.scale;
    if (sx < -r || sy < -r || sx > g.cw + r || sy > g.ch + r) return;
    mask.globalAlpha = strength;
    mask.drawImage(g._lanternSprite, sx - r, sy - r, r * 2, r * 2);
  };
  for (const s of g.world.restSpots) light(s.x, s.y, 128, 0.88);
  const h = g.heron;
  if (!h || h._intro > 0 || h.flying) return;
  light(h.x, h.y - 10, 245, 0.86);
  if (h.umbra && h.phase !== 'transit') {
    light(umbrSurfacePoint(h, umbrDualPartner(h), g.world.w)[0], h.y - 10, 245, 0.86);
  }
}

// Warnings stay readable through darkness even when the lantern is empty.
export function drawReedsSignals(g, c, v) {
  c.save(); c.translate(-v.x * v.scale, -v.y * v.scale); c.scale(v.scale, v.scale);
  for (const s of g.world.restSpots) {
    if (s.x < v.x - 52 || s.x > v.x + g.cw / v.scale + 52 ||
        s.y < v.y - 52 || s.y > v.y + g.ch / v.scale + 52) continue;
    const pulse = Math.sin(g.now * 3 + s.seed);
    oval(c, s.x, s.y - 15, 22 + pulse * 3, 24 + pulse * 3, 'rgba(255,187,97,0.16)');
    flame(c, s.x, s.y - 6, g.now + s.seed);
  }
  const h = g.heron;
  if (h && h._intro <= 0 && h.hp > 0 && (h.phase === 'telegraph' || h.phase === 'dual-telegraph')) {
    const spec = h.umbra ? UMBRA_WYRM : h.warden ? WARDEN : SILT_WYRM;
    const duration = h.tellDuration || spec.dualTelegraph || spec.telegraph;
    const progress = clamp(1 - h.phaseT / duration, 0, 1);
    const marker = { x: h.x, y: h.y, r: spec.strikeReach, progress };
    g._drawBossMarker(c, marker, g.now);
    if (h.umbra) {
      marker.x = umbrSurfacePoint(h, umbrDualPartner(h), g.world.w)[0];
      g._drawBossMarker(c, marker, g.now);
    }
  }
  c.restore();
}

// The last brushstroke opens a lily where the thief disappeared. Draw the
// concentric wash and flowers from the existing sink clock, with no new pool.
export function drawHomecoming(c, h, time) {
  const t = Math.min(time, 3);
  const x = h._hitX ?? h.x, y = h._hitY ?? UMBRA_WYRM.surfaceY;
  const paint = PIGMENTS[h._lastPig || 'red'];
  c.save(); c.translate(x, y);
  for (let i = 0; i < 3; i++) {
    const k = clamp((t - i * 0.15) / 2.6, 0, 1);
    const r = 24 + 1180 * k, color = PIGMENTS[COLORS[i]];
    c.globalAlpha = 0.35 * (1 - k);
    c.strokeStyle = color.light; c.lineWidth = 40;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.strokeStyle = '#fff6bd'; c.lineWidth = 3; c.stroke();
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 40; i++) {
    const a = i * 2.4, radius = i ? 80 + Math.sqrt(i) * 105 : 0;
    const bloom = clamp((t - 0.35 - radius / 480) * 1.6, 0, 1);
    if (!bloom) continue;
    c.save(); c.translate(Math.cos(a) * radius, Math.sin(a) * radius * 0.66);
    c.scale(bloom, bloom);
    const size = i ? 0.22 + (i % 4) * 0.08 : 1;
    c.scale(size, size);
    const petal = i ? PIGMENTS[COLORS[i % 3]] : paint;
    oval(c, 0, 20, 77, 35, '#335857');
    oval(c, 0, 14, 76, 34, '#8bb767');
    for (let n = 0; n < 8; n++) {
      const angle = n * TAU / 8;
      oval(c, 37 * Math.cos(angle), 12 + 17 * Math.sin(angle), 29, 8, '#669052', angle);
    }
    for (let row = 0; row < 2; row++) {
      for (let j = -3; j <= 3; j++) {
        c.save(); c.translate(0, 9 + row * 5);
        c.rotate(j * (0.12 + bloom * 0.34) + row * 0.04);
        const len = 66 - row * 22;
        c.beginPath(); c.moveTo(0, 5);
        c.quadraticCurveTo(-26, -15, 0, -len);
        c.quadraticCurveTo(26, -15, 0, 5);
        c.fillStyle = row ? '#fff1cd' : petal.light; c.fill();
        c.lineWidth = 2; c.strokeStyle = petal.color; c.stroke(); c.restore();
      }
    }
    oval(c, 0, 9, 16, 9, '#edaf43');
    oval(c, -3, 6, 10, 4, '#fff7aa');
    c.restore();
  }
  for (let j = 0; j < 48; j++) {
    const a = j * 2.4 + t * 0.3, r = (50 + j * 9) * t / 2.4;
    const dx = Math.cos(a) * r, dy = Math.sin(a) * r * 0.65 - 80 * t;
    oval(c, dx, dy, 10, 10, 'rgba(255,235,140,.23)');
    oval(c, dx, dy, 3, 3, '#fff9b0');
  }
  c.restore();
}
