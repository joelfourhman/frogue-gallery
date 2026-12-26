// A river painted in two cached washes. A region keeps the same
// channel and banks as color returns. Only the pigments and flowers change.
import { mulberry32, TAU } from './math.js';
import { mixColor } from './ui.js';

const palettes = {
  //                       shade       current    sky        foliage    leaves     petal      reflected light
  swamp:          ['#225054', '#51a59d', '#b6d6a1', '#38664a', '#b3ca57', '#f58462', '#fff1a6'],
  reeds:          ['#163956', '#268aab', '#9bdbdc', '#21586d', '#6ed1af', '#76e6ff', '#eefada'],
  hollow:         ['#54443d', '#958753', '#f5cd88', '#674d3b', '#cbab53', '#ff9958', '#fff0a1'],
  'black-reeds':  ['#241d41', '#585397', '#ae95bf', '#392957', '#9886c6', '#ee9edc', '#fff4ff'],
};
const faded = ['#354b50', '#79918e', '#c1c0a9', '#455953', '#99a584', '#d2bc96', '#f7e7bf'];

function oval(c, x, y, rx, ry, color, alpha, angle = 0) {
  c.fillStyle = color; c.globalAlpha = alpha;
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, TAU); c.fill();
}

// Channel edges meander independently. The center stays open for brushwork.
function bank(x, side, phase) {
  return 750 + side * (277 + 55 * Math.sin(x / 233 + phase + side) + 22 * Math.sin(x / 64 + side)) +
    8 * Math.sin(x / 21 + phase);
}

function channel(c, w, h, phase, inks, zones, rand) {
  const [dark, water, sky, , , , glint] = inks;
  const wash = c.createLinearGradient(0, 0, 0, h);
  for (const [stop, color] of [[0, dark], [.26, water], [.51, sky], [.79, water], [1, dark]]) {
    wash?.addColorStop?.(stop, color);
  }
  c.fillStyle = wash || water; c.fillRect(0, 0, w, h);
  // Damp, overlapping brush edges, from the channel out to the banks.
  for (const side of [-1, 1]) {
    for (let band = 0; band < 5; band++) {
      c.globalAlpha = .09 + band * .032;
      c.fillStyle = band === 1 ? glint : dark;
      c.beginPath(); c.moveTo(-20, side < 0 ? 0 : h);
      for (let x = -20; x <= w + 30; x += 16) {
        c.lineTo(x, bank(x, side, phase) + side * ((band - 2) * 52 + Math.sin(x / 85 + band) * 50 + rand() * 12));
      }
      c.lineTo(w + 30, side < 0 ? 0 : h); c.fill();
    }
  }

  // Broken bars of sky and shadow in the current, with a different glaze
  // in each stretch of the journey. No drawing or random rolls at frame time.
  for (let i = 0; i < zones.length; i++) {
    const start = zones[i].x * w, end = (zones[i + 1]?.x ?? 1) * w;
    for (let x = start; x < end; x += 52) {
      const y = rand() * h;
      oval(c, x, y, 135 + rand() * 155, 26 + rand() * 76, zones[i].accent, .064, (rand() - .5) * .24);
      const ink = rand() < .6 ? glint : dark;
      for (let j = 0; j < 12; j++) {
        const offset = rand() - .5;
        oval(c, x + (rand() - .5) * 245 + offset * 55, y + offset * 145,
          8 + rand() * 76, 1.2 + rand() * 4, ink, .045 + rand() * .12, .04 * Math.sin(y));
      }
    }
  }
  for (let x = 130; x < w; x += 385 + rand() * 410) {
    // A shaft of light, split by each small wave.
    const y = 560 + rand() * 405;
    for (let i = 0; i < 50; i++) {
      const offset = rand() - .5;
      oval(c, x + (rand() - .5) * 144 - offset * 76, y + offset * 408,
        5 + rand() * 40, 1.8 + rand() * 2, glint, (.5 - Math.abs(offset)) * .59);
    }
  }
}

function frond(c, x, y, dx, dy, width, color, alpha) {
  c.globalAlpha = alpha; c.fillStyle = color;
  c.beginPath(); c.moveTo(x, y);
  c.quadraticCurveTo(x + dx * .32 - width, y + dy * .78, x + dx, y + dy);
  c.quadraticCurveTo(x + dx * .52 + width, y + dy * .48, x, y);
  c.fill();
}

function shoreline(c, w, phase, inks, region, rand, blossoms) {
  const [dark, water, , leaf, bud, flower, light] = inks;
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let x = -30; x < w + 100; x += 95 + rand() * 144) {
      const y = bank(x, side, phase) + side * (rand() * 100 - 22);
      // A soft reflection and scalloped patches of floating leaves.
      oval(c, x, y + 18, 138, 31, dark, .19);
      for (let j = 0; j < 16; j++) {
        const u = x + (rand() - .5) * 220, v = y + (rand() - .5) * 80;
        const r = 5 + rand() * 23;
        oval(c, u, v + 5, r, r * .53, dark, .31);
        oval(c, u, v, r, r * .49, j % 3 ? leaf : bud, .53, .14 * Math.sin(u));
        oval(c, u - 3, v - r * .2, r * .65, 2, light, .24);
      }
      if (region === 'hollow') {
        // Exposed cypress roots with a split, sunlit upper edge.
        for (let i = 0; i < 3; i++) {
          const reach = (rand() - .5) * 210;
          c.beginPath(); c.moveTo(x, y + side * 160);
          c.bezierCurveTo(x - 105, y + side * 85, x + reach, y + side * 65, x + reach + 65, y);
          c.globalAlpha = .66; c.strokeStyle = leaf; c.lineWidth = 18 - i * 4; c.stroke();
          c.globalAlpha = .4; c.strokeStyle = bud; c.lineWidth = 4; c.stroke();
        }
      }
      for (let j = 0; j < 12; j++) {
        const u = x + rand() * 98 - 49, v = y + side * rand() * 36;
        const dx = (rand() - .5) * 110, dy = side * (32 + rand() * 99);
        const width = region === 'reeds' ? 5 : region === 'black-reeds' ? 9 : 14;
        frond(c, u, v, dx, dy, width, j % 4 ? leaf : bud, .42 + rand() * .33);
        if (j % 4) continue;
        const tx = u + dx * .45, ty = y - 36 - rand() * 58;
        c.beginPath(); c.moveTo(u, y); c.quadraticCurveTo(u + dx * .1, y - 50, tx, ty);
        c.strokeStyle = dark; c.lineWidth = 4; c.globalAlpha = .65; c.stroke();
        if (region === 'swamp') {
          oval(c, tx, ty, 5, 15, dark, .82, dx * .004);
          oval(c, tx - 1, ty - 3, 2.5, 10, flower, .75, dx * .004);
        } else {
          const k = region === 'black-reeds' ? 1 : 1.55;
          oval(c, tx, ty, 13 * k, 18 * k, flower, .21);
          oval(c, tx, ty, 5, 9 * k, light, .82);
        }
      }
      if (!blossoms) continue;
      // Flowers open as color returns. Their geometry is independent of the
      // base layer so no existing leaf moves as the two paintings blend.
      const count = 1 + Math.floor(Math.abs(Math.sin(x * 1.64)) * 3);
      for (let j = 0; j < count; j++) {
        const u = x + (j - 1) * 29 + 9 * Math.sin(32 * j + y);
        const v = y + 9 + Math.sin(x + j * 2.2) * 23;
        for (let p = -2; p <= 2; p++) {
          oval(c, u + p * 6, v - 5 + p * p, 5, 12, p % 2 ? light : flower, .94, p * .6);
        }
        oval(c, u, v + 4, 6, 4, light, 1);
      }
    }
  }
}

export function bakeWaterscape(world, zones) {
  const { w, h, seed, region } = world;
  const colors = palettes[region] ?? palettes.swamp;
  const pale = colors.map((color, i) => mixColor(faded[i], color, region === 'swamp' ? .32 : .52));
  const phase = (seed % 101) / 16;
  // Composite the water and the banks once. Opaque surfaces keep the live
  // mix down to a single crossfade, with no translucent foliage stacked up.
  const layers = [];
  for (const inks of [pale, colors]) {
    const canvas = document.createElement('canvas');
    const scale = .4;
    canvas.width = Math.ceil(w * scale); canvas.height = Math.ceil(h * scale);
    const c = canvas.getContext('2d', { alpha: false });
    c.scale(scale, scale);
    channel(c, w, h, phase, inks, zones, mulberry32((seed + 709) >>> 0));
    shoreline(c, w, phase, inks, region, mulberry32((seed + 6193) >>> 0), inks === colors);
    layers.push(canvas);
  }
  return layers;
}
