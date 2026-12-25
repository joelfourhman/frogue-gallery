// A painted cover for the 1280 × 800 playfield. The landscape is a single
// cached canvas. Its own seed keeps opening the menu out of the combat RNG.
import { mulberry32, TAU } from './math.js';
import { centerText, uiFont, roundRectPath } from './ui.js';

const ink = '#102d32', gold = '#ffdc8a', cream = '#fff1cf';
const paints = ['#ff8874', '#83d9ed', '#b1dc77'];

function oval(c, x, y, w, h, color, a = 0) {
  c.beginPath(); c.ellipse(x, y, w, h, a, 0, TAU);
  c.fillStyle = color; c.fill();
}

function wash(c, x, y, radius, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = g; c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function stem(c, x, y, cx, cy, ex, ey, color, width) {
  c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(cx, cy, ex, ey);
  c.lineWidth = width; c.strokeStyle = color; c.stroke();
}

// A leaf, feather or petal built from two asymmetric curves.
function leaf(c, x, y, dx, dy, width, color) {
  const m = width / Math.hypot(dx, dy);
  c.beginPath(); c.moveTo(x, y);
  c.quadraticCurveTo(x + dx * .45 - dy * m, y + dy * .45 + dx * m, x + dx, y + dy);
  c.quadraticCurveTo(x + dx * .63 + dy * m, y + dy * .63 - dx * m, x, y);
  c.fillStyle = color; c.fill();
}

function lily(c, x, y, size, flower = false) {
  c.save(); c.translate(x, y); c.scale(size, size);
  oval(c, 0, 7, 87, 22, '#09263098');
  c.beginPath(); c.ellipse(0, 0, 80, 21, -.03, .72, 6.66);
  c.lineTo(4, 0); c.closePath();
  c.fillStyle = '#598757'; c.fill(); c.strokeStyle = '#203f39'; c.lineWidth = 2; c.stroke();
  for (let i = 0; i < 9; i++) {
    const a = i * .64 + .86;
    leaf(c, 0, 0, 76 * Math.cos(a), 19 * Math.sin(a), 4, '#a2be62a1');
  }
  oval(c, -44, -11, 24, 2, '#c5d77e', -.1);
  oval(c, 30, 9, 4, 2, '#dcf9b9');
  if (flower) {
    wash(c, 0, -12, 76, '#ffb66957');
    for (let row = 0; row < 3; row++) {
      for (let i = -3; i <= 3; i++) {
        const a = i * .46 + row * .03;
        leaf(c, 0, -2, (53 - row * 11) * Math.sin(a), -(48 - row * 11) * Math.cos(a) - 4,
          16 - row * 3, ['#e88579', '#ffb69a', '#ffebbd'][row]);
      }
    }
    oval(c, 0, -5, 14, 5, '#e9a24f');
    for (let i = -2; i <= 2; i++) oval(c, i * 4, i * i - 11, 2, 4, '#ffffba', i * .27);
  }
  c.restore();
}

// A cypress growing up from the edge of the page, and curtains of moss.
function cypress(c, random, right) {
  c.save();
  if (right) { c.translate(1280, 0); c.scale(-1, 1); }
  const bark = right ? '#112c32' : '#173a39';
  c.fillStyle = bark; c.beginPath(); c.moveTo(0, 452);
  c.lineTo(137, 443); c.bezierCurveTo(28, 400, 79, 292, 54, 202);
  c.bezierCurveTo(84, 114, 226, 86, 314, -16);
  c.lineTo(248, -14); c.quadraticCurveTo(170, 70, 46, 127);
  c.lineTo(88, 0); c.lineTo(0, 0); c.fill();
  for (let i = 0; i < 10; i++) {
    const x = i * 7;
    stem(c, 5 + x * 1.4, 436, 14 + x, 340, x * .7, 164, '#35625583', 3);
  }
  for (let i = 0; i < 26; i++) {
    const x = 38 + i * 13, top = Math.max(0, 150 - x * .57);
    const length = (35 + random() * 144) * (x < 125 ? 1.7 : .84);
    const sway = random() * 54 - 20;
    stem(c, x, top, x + sway, top + length / 2, x, top + length, bark, 1.4);
    for (let j = 0; j < length; j += 10) {
      const t = j / length, dx = 2 * sway * t * (1 - t);
      const col = ['#346453', '#224c46', '#779250', '#335b46'][Math.floor(random() * 4)];
      leaf(c, x + dx, top + j, (random() - .5) * 23 - 4, 17 + random() * 18, 5, col);
    }
  }
  for (let i = 0; i < 130; i++) {
    const x = random() * 420, y = random() * 180 - x * .4;
    oval(c, x, y, 22 + random() * 57, 12 + random() * 30, i % 4 ? bark : '#21473f', -.36);
  }
  for (let i = 0; i < 36; i++) {
    const x = random() * 160, y = 466 + random() * 20;
    leaf(c, x, y, -60 + random() * 108, -30 - random() * 110, 7, bark);
  }
  c.restore();
}

function bird(c) {
  // The guardian, watching from the opposite shore.
  c.save(); c.translate(1086, 465);
  const plumage = '#203a44';
  oval(c, 0, 1, 84, 6, '#f3da9c64');
  oval(c, 0, 3, 65, 4, '#284955');
  for (const x of [-12, 10]) stem(c, x, 0, x - 8, -42, x + 3, -102, plumage, 4);
  oval(c, 9, -99, 54, 30, plumage, .32);
  c.beginPath(); c.moveTo(-25, -100);
  c.bezierCurveTo(-86, -122, 20, -182, -46, -184);
  c.strokeStyle = plumage; c.lineWidth = 15; c.stroke();
  oval(c, -46, -185, 22, 12, plumage);
  leaf(c, -54, -186, -67, 15, 8, '#9e613c');
  leaf(c, -54, -187, -68, 16, 4, '#ffcd77');
  leaf(c, -53, -195, 62, -4, 6, plumage);
  oval(c, -53, -187, 4, 4, gold); oval(c, -54, -187, 2, 2, ink);
  for (let j = 0; j < 5; j++) leaf(c, -25, -113 + 4 * j, 104 - j * 8, 45 + j * 2, 14, j % 2 ? '#375464' : '#486772');
  for (let j = 0; j < 3; j++) leaf(c, -36 + j * 3, -126, 5 + j * 4, 60, 6, '#a7bdad');
  c.restore();
}

function paintMarsh() {
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 800;
  const c = canvas.getContext('2d'), random = mulberry32(1703);
  c.lineCap = 'round';
  const sky = c.createLinearGradient(0, 0, 0, 800);
  for (const [y, color] of [[0, '#183747'], [.23, '#599898'], [.42, '#ffc487'],
    [.46, '#edac76'], [.54, '#62998f'], [.7, '#286263'], [1, '#0e2934']]) sky.addColorStop(y, color);
  c.fillStyle = sky; c.fillRect(0, 0, 1280, 800);
  wash(c, 213, 238, 235, '#ffca72ec');
  oval(c, 213, 238, 83, 83, '#fff1b7');
  for (let i = 0; i < 106; i++) {
    const y = 190 + random() * 178;
    oval(c, random() * 1280, y, 40 + random() * 180, 1 + random() * 5, '#ffdb9c55', -.03);
  }
  for (let layer = 0; layer < 3; layer++) {
    const hue = ['#95756877', '#466f69a9', '#215052af'][layer];
    for (let i = 0; i < 70; i++) {
      const x = random() * 1320;
      const y = 363 + 8 * layer;
      const h = (32 + random() * 104) * (1 - .16 * layer) * (1.35 - .94 * Math.abs(Math.sin(x * .007)));
      const w = 13 + random() * 30;
      c.fillStyle = hue; c.fillRect(x, y - h, 3, h);
      for (let j = 0; j < 7; j++) {
        oval(c, x + random() * w - w / 2, y - h + j * h / 11, w, 8 + random() * 12, hue, random() * .5 - .25);
      }
      oval(c, x, y - 5, w * 2, 9, hue);
      oval(c, x + 3, y + 14, w * .5, 22 + random() * 24, '#20474235');
    }
  }
  for (let i = 0; i < 400; i++) {
    const y = 386 + 364 * random(), x = random() * 1280;
    oval(c, x, y, 10 + random() * 100, .5 + random() * 2, i % 3 ? '#08393e24' : '#b1eee52a');
  }
  for (let i = 0; i < 73; i++) {
    const y = 372 + random() * 242, w = (610 - y) * .44;
    oval(c, 211 + (random() - .5) * w, y, random() * w, 1 + 2 * random(), '#ffe19c84');
  }
  for (let i = 0; i < 36; i++) {
    const x = random() * 1280, y = 412 + random() * 320;
    lily(c, x, y, (y - 306) / 680, i % 5 === 0);
  }
  cypress(c, random, false); cypress(c, random, true);
  bird(c);

  // A pool of dark ink behind the lettering leaves both banks in the light.
  c.save(); c.translate(640, 330); c.scale(1, 1.84);
  const shade = c.createRadialGradient(0, 0, 112, 0, 0, 475);
  shade.addColorStop(0, '#102d32fa'); shade.addColorStop(.35, '#11333af2');
  shade.addColorStop(.64, '#0f343ac6'); shade.addColorStop(.96, '#102e3700');
  c.fillStyle = shade; c.fillRect(-520, -270, 1040, 570); c.restore();

  lily(c, 24, 558, .84, true); lily(c, 348, 590, .48, true);
  lily(c, 999, 590, .81, true); lily(c, 1174, 558, 1.2);
  lily(c, 1108, 678, 1.67, true); lily(c, 985, 744, .79, true);
  lily(c, 1212, 737, 1.2); lily(c, 166, 687, 1.91);
  lily(c, 311, 726, .81, true);
  for (let side = 0; side < 2; side++) {
    c.save();
    if (side) { c.translate(1280, 0); c.scale(-1, 1); }
    for (let i = 0; i < 34; i++) {
      const x = random() * 340;
      const h = 20 + random() * 100 + Math.max(0, 1 - x / 73) * 210;
      leaf(c, x, 826, random() * 136 - 60, -h, 18, i % 3 ? '#143331' : '#245143');
    }
    for (let i = 0; i < 4; i++) {
      const x = random() * 61, y = 452 + random() * 200;
      stem(c, 28, 800, x + 24, y + 56, x, y, '#436b46', 4);
      oval(c, x, y, 7, 36, '#86432c', -.22);
      oval(c, x + 3, y - 6, 2, 22, '#db9859', -.22);
    }
    c.restore();
  }
  const bank = c.createLinearGradient(0, 694, 0, 786);
  bank.addColorStop(0, '#081b2700'); bank.addColorStop(1, '#091f28ed');
  c.fillStyle = bank; c.fillRect(0, 694, 1280, 106);
  // Broken pigment at the edge of a wash, baked with the landscape.
  for (let i = 0; i < 14000; i++) {
    c.fillStyle = i % 2 ? '#fff8cc0d' : '#1321230e';
    c.fillRect(1280 * random(), 800 * random(), 1 + random() * 3, 1 + random() * 2);
  }
  return canvas;
}

function painter(c, game) {
  const t = game.now, spin = game._eggFrog.spin;
  const bob = 3 * Math.sin(t * 1.7);
  c.save(); c.translate(163, 604 + bob);
  if (spin >= 0) { c.translate(0, -32 * Math.sin(spin * Math.PI / .8)); c.rotate(spin * TAU / .8); }
  c.lineCap = c.lineJoin = 'round';
  const green = '#94c95e', dark = '#5b984b', belly = '#ffecae';
  const shape = (x, y, w, h, color, a = 0) => {
    oval(c, x, y, w, h, color, a);
    c.strokeStyle = ink; c.lineWidth = 3.8; c.stroke();
  };
  shape(-52, 46, 38, 30, dark, -.6); shape(49, 47, 38, 27, dark, .65);
  shape(0, 31, 60, 49, green);
  oval(c, 5, 40, 43, 38, belly);
  for (const side of [-1, 1]) {
    shape(58 * side, 68, 29, 10, green, .13 * side);
    for (let i = 0; i < 3; i++) oval(c, (43 + 13 * i) * side, 72, 7, 4.6, '#c4e677');
  }
  // Scarf, face and beret
  leaf(c, -18, 10, -98, 16 + 5 * Math.sin(t * 2), 23, '#e46e47');
  shape(0, 12, 63, 14, '#c55442', -.09);
  shape(0, -14, 74, 42, green);
  oval(c, 6, -1, 58, 25, '#cde576');
  for (const side of [-1, 1]) {
    const x = side * 43;
    shape(x, -45, 29, 32, green);
    oval(c, x, -33, 27, 22, green);
    if (spin >= 0 || Math.sin(t * 1.55) > .994) {
      stem(c, x - 15, -43, x, -57, x + 15, -46, ink, 4);
    } else {
      shape(x, -44, 20, 22, '#fff7cd');
      const mx = (game.input.mouse.x - 163) / 120;
      const my = (game.input.mouse.y - 559) / 120;
      const k = 7 / Math.max(1, Math.hypot(mx, my));
      const ex = x + mx * k, ey = -44 + my * k;
      oval(c, ex, ey, 12, 14, ink); oval(c, ex + 4, ey - 6, 4.6, 5, '#fff');
      oval(c, ex - 4, ey + 5, 1.7, 1.9, '#abdfc3');
    }
    oval(c, side * 53, -12, 11, 6, game._eggBlush.frog > 0 ? '#fc6670' : '#efa479');
    oval(c, side * 7, -23, 1.9, 2.7, '#42633e', side * .46);
  }
  stem(c, -27, -7, -3, 12, 32, -10, ink, 3.5);
  c.save(); c.translate(-16, -77); c.rotate(-.17);
  shape(0, 0, 47, 12, '#873735');
  shape(-4, -14, 61, 20, '#cf5144');
  oval(c, -17, -22, 32, 6, '#f8875f', -.07);
  stem(c, -12, -33, -10, -46, -23, -42, '#813832', 7);
  oval(c, 31, -14, 7, 7, gold); c.restore();
  // The brush follows the bob. Its paint is still wet.
  c.save(); c.translate(67, 39); c.rotate(.58 + .035 * Math.sin(t * 1.5));
  stem(c, 0, 50, 0, -24, 0, -118, ink, 17);
  stem(c, 0, 50, 0, -24, 0, -118, '#b1633b', 11);
  stem(c, -2, 21, -2, -26, -2, -114, '#f6ae67', 3);
  wash(c, 0, -146, 73, '#ffcf548c');
  c.beginPath(); c.moveTo(-11, -112);
  c.bezierCurveTo(-41, -154, 9, -151, 0, -182);
  c.bezierCurveTo(29, -155, 25, -127, 11, -112);
  c.fillStyle = '#f06748'; c.fill(); c.lineWidth = 4; c.strokeStyle = ink; c.stroke();
  leaf(c, -10, -121, 17, -44, 10, '#ffbb57');
  leaf(c, 3, -116, 12, -31, 8, '#ffe9a1');
  c.fillStyle = '#f2b35a'; c.fillRect(-12, -117, 24, 22);
  c.strokeRect(-12, -117, 24, 22); c.fillStyle = '#fff2b6'; c.fillRect(-8, -115, 4, 18);
  c.restore();
  shape(-43, 43, 14, 23, green, -.48); shape(68, 39, 17, 15, green, .4);
  for (let i = 0; i < 3; i++) oval(c, 57 + i * 8, 36 + i * 3, 5, 8, '#b8df74', .3);
  for (let i = 0; i < 9; i++) {
    const k = (t * .44 + i / 9) % 1;
    const x = 164 + k * 68 + 18 * Math.sin(7 * k + i);
    const y = -107 - k * 120;
    c.globalAlpha = Math.sin(k * Math.PI);
    oval(c, x, y, 4, 6, paints[i % 3], .5);
    oval(c, x, y - 2, 1.5, 2, cream);
  }
  c.restore();
}

let marsh;
function illustration(c, game, glow) {
  marsh ??= paintMarsh();
  c.drawImage(marsh, 0, 0, game.cw, game.ch);
  c.save();
  c.globalAlpha = glow;
  wash(c, 208, 235, 118, '#ffe6aab8');
  for (let i = 0; i < 10; i++) {
    const wave = Math.sin(game.now * 1.5 + i);
    oval(c, 210 + 30 * wave, 377 + i * 10, 24 + 18 * wave, 1.4, gold);
  }
  for (let i = 0; i < 38; i++) {
    const t = game.now * .8 + i * 73;
    const x = (i % 2 ? 914 : 20) + i * 59 % 349 + Math.sin(t) * 14;
    const y = 144 + i * 91 % 529 + Math.sin(t * 1.7) * 9;
    c.globalAlpha = .57 + .41 * Math.sin(t * 2);
    wash(c, x, y, 19, '#ffe05d85');
    oval(c, x, y, 2.6, 2.6, '#fff9b2');
  }
  c.restore();
  painter(c, game);
}

export function drawTitleArt(game, c, g, glow) {
  c.save();
  illustration(c, game, glow);
  if (game.optionsOpen) { c.restore(); return; }
  const cx = g.cx;
  const text = (s, x, y, size, color = cream, bold = false, italic = false) =>
    centerText(c, s, x, y, uiFont(size, { weight: bold ? 700 : 400, italic }), color);
  for (const side of [-1, 1]) {
    stem(c, cx + side * 29, 76, cx + side * 87, 69, cx + side * 143, 76, '#ebc578ae', 1.5);
    leaf(c, cx + side * 4, 77, side * 26, -19, 12, side < 0 ? paints[0] : paints[2]);
  }
  leaf(c, cx, 76, 0, -36, 13, paints[1]);
  oval(c, cx, 81, 4, 4, gold);
  c.save(); c.shadowColor = '#091826'; c.shadowBlur = 8; c.shadowOffsetY = 5;
  text('Frogue Gallery', cx, 140, 86, cream, true, true);
  c.restore();
  text('The Umbral Wyrm stole our color.', cx, 217, 25, cream);
  text('Let’s paint our swamp back to life.', cx, 250, 24, gold, false, true);

  function button(x, y, w, h, s, size, primary = false, selected = false) {
    const hover = game._mouseIn(x, y, w, h);
    const color = primary || selected ? ink : cream;
    c.save();
    roundRectPath(c, x, y, w, h, h * .45);
    c.fillStyle = primary ? (hover ? '#fff3b5' : '#ffce73')
      : selected ? '#b7da90' : hover ? '#33635c' : '#112d33da';
    c.fill(); c.lineWidth = primary ? 3 : 1.5;
    c.strokeStyle = primary || hover ? cream : selected ? '#e6f7b2' : '#92b7a48c'; c.stroke();
    text(s, x + w / 2, y + h / 2, size, color, true);
    if (primary) for (const side of [-1, 1]) {
      const bx = cx + side * (w / 2 - 26), by = y + h / 2;
      leaf(c, bx - 7, by + 4, 13, -11, 8, '#516140');
    }
    c.restore();
  }
  button(g.bx, g.by, g.bw, g.bh, 'Reclaim our swamp', 27, true);
  button(g.tx, g.ty, g.tw, g.th, 'Practice the controls', 19);
  for (const d of g.diff) button(d.x, d.y, d.w, d.h, d.label, 17, false, game.options.difficulty === d.id);
  button(g.abx, g.aby, g.abw, g.abh, 'Sketchbook', 18);
  button(g.ox, g.oy, g.ow, g.oh, 'Options', 18);

  const pad = game._gpChipVisible();
  text(pad ? 'Left stick to move   ·   Right stick to aim   ·   RB to hop'
    : 'WASD to move   ·   Space to hop   ·   Q / E to switch paint', cx, 609, 18);
  text(pad ? 'Hold RT to paint   ·   Hold B and release to splash'
    : 'Hold left mouse to paint   ·   Hold right and release to splash', cx, 639, 18);
  const swatches = pad ? ['A  Burn', 'X  Freeze', 'Y  Heal'] : ['Red burns', 'Blue freezes', 'Green heals'];
  for (let i = 0; i < 3; i++) {
    const x = cx + (i - 1) * 163;
    oval(c, x - 58, 679, 10, 8, paints[i], -.34);
    oval(c, x - 60, 676, 3, 1.6, cream, -.34);
    text(swatches[i], x + 12, 679, 17, paints[i], true);
  }
  text('Each run starts fresh. Your paintings and postcards stay.', cx, 733, 16, '#d6e2c7', false, true);
  text(game._eraseTimer > 0 ? 'Click again to erase' : 'Erase saved artwork', 147, game.ch - 27, 14,
    game._mouseIn(35, game.ch - 42, 225, 30) ? '#ffb391' : '#cad9c1');
  c.restore();
}
