// Rest beside the water and the route through our swamp. Rendering never advances
// a floor or grants a reward; Game owns input, pure logic owns those rules.
import { CAMPAIGN, CAMPAIGN_REWARDS, campaignFloor, campaignRewardOffers, campaignRewardPreview } from './logic.js';
import { centerText, uiFont, roundRectPath, INK } from './ui.js';
import { mulberry32, TAU } from './math.js';

const BOSS_NAMES = { gray: 'Great Gray Heron', wyrm: 'Silt Wyrm', warden: 'Hollow Warden', umbra: 'Umbral Wyrm' };
const cream = '#fff1cf', gold = '#ffda82', ink = '#102e33';
const hover = (g, r) => {
  const m = g.input?.mouse;
  return !!m && m.x >= r.x && m.x <= r.x + r.w && m.y >= r.y && m.y <= r.y + r.h;
};

export function dungeonCampLayout(g) {
  const w = Math.min(1020, g.cw - 32), h = Math.min(716, g.ch - 32);
  const x = (g.cw - w) / 2, y = (g.ch - h) / 2;
  const tight = h < 640 || w < 850, gap = tight ? 12 : 24;
  const cardsY = y + (tight ? 151 : 214), cardH = h - (tight ? 271 : 407);
  const cardW = (w - gap * 2) / 3;
  const cards = campaignRewardOffers(g.campaign).map((reward, i) => ({
    id: reward.id, x: x + i * (cardW + gap), y: cardsY, w: cardW, h: cardH,
  }));
  const buttonW = Math.min(350, w - 64);
  return {
    panel: { x, y, w, h }, cards, tight,
    descend: { x: g.cw / 2 - buttonW / 2, y: y + h - (tight ? 66 : 101), w: buttonW, h: tight ? 36 : 54 },
  };
}

function wrapped(ctx, text, x, y, width, size, color = INK, lineHeight = size * 1.35) {
  ctx.save(); ctx.font = uiFont(size); ctx.fillStyle = color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let line = '', row = 0;
  for (const word of String(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      ctx.fillText(line, x, y + row++ * lineHeight); line = word;
    } else line = next;
  }
  if (line) ctx.fillText(line, x, y + row * lineHeight);
  ctx.restore();
}

function route(ctx, run, x, y, w, resting = false) {
  const cleared = run?.cleared?.length || 0;
  const current = resting ? cleared : Math.min(CAMPAIGN.length - 1, Math.max(0, run?.floor || 0));
  const step = w / CAMPAIGN.length, small = step < 180;
  ctx.save(); ctx.strokeStyle = '#b2b79b'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + step / 2, y); ctx.lineTo(x + w - step / 2, y); ctx.stroke();
  for (let i = 0; i < CAMPAIGN.length; i++) {
    const cx = x + step * (i + 0.5), complete = i < cleared, active = i === current;
    const fill = resting ? (complete ? '#3b8964' : active ? gold : ink) : (complete ? '#557e52' : active ? '#f5dd99' : '#e3dcc9');
    const rim = resting ? (complete ? '#9bdea2' : active ? cream : '#9aada8') : '#53634c';
    const radius = resting && small ? 10 : 13;
    oval(ctx, cx, y, radius, radius, fill); line(ctx, rim, active ? 3 : 1.5);
    if (complete) {
      ctx.beginPath(); ctx.moveTo(cx - 5, y); ctx.lineTo(cx - 1, y + 4); ctx.lineTo(cx + 6, y - 4); line(ctx, cream, 2.6);
    } else centerText(ctx, String(i + 1), cx, y + 1, uiFont(small ? 12 : 14, { weight: 700 }), resting && !active ? cream : INK);
    wrapped(ctx, CAMPAIGN[i].name, cx, y + (small && resting ? 22 : 28), step - 10, small ? 12 : resting ? 16 : 14,
      resting ? (active ? gold : cream) : INK);
  }
  ctx.restore();
}

function oval(c, x, y, rx, ry, color, angle = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = color; c.fill();
}

function line(c, color, width) {
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

function petal(c, x, y, dx, dy, halfWidth, color) {
  const k = halfWidth / Math.hypot(dx, dy);
  c.beginPath(); c.moveTo(x, y);
  c.quadraticCurveTo(x + dx * .35 - dy * k, y + dy * .35 + dx * k, x + dx, y + dy);
  c.quadraticCurveTo(x + dx * .6 + dy * k, y + dy * .6 - dx * k, x, y);
  c.fillStyle = color; c.fill();
}

function lotus(c, x, y, scale, color) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  oval(c, 0, 5, 58, 12, '#102c3677');
  oval(c, 0, 0, 54, 11, '#589659'); line(c, '#29594c', 2);
  oval(c, -26, 1, 18, 3, '#b5d979', -.1);
  for (let i = -3; i <= 3; i++) {
    petal(c, 0, 0, 43 * Math.sin(i * .48), -6 - 32 * Math.cos(i * .48), 14, color);
  }
  for (let i = -2; i <= 2; i++) petal(c, 0, 0, i * 14, -25 + i * i * 4, 11, '#fff1b5');
  oval(c, 0, -3, 10, 4, '#ffb83f');
  c.restore();
}

// After the marsh, the sun sets. Beyond the reeds the moon rises, then
// darkens over the final crossing. Only the current bank occupies a canvas.
const banks = [
  ['#174f55', '#ffb676', '#377a76', '#10333a', '#ffdf89', '#ff9080'],
  ['#142e4e', '#81e4df', '#28627a', '#0b2639', '#c4fff1', '#9dd2ff'],
  ['#291e43', '#df99b4', '#584675', '#191a36', '#ffd2a1', '#d8a1fe'],
];
let shore, shoreFloor;
function paintBank(c, floor) {
  const [sky, dusk, water, deep, light, petals] = banks[floor];
  const random = mulberry32(243 + floor);
  const horizon = c.createLinearGradient(0, 0, 0, 800);
  for (const [stop, color] of [[0, sky], [.31, dusk], [.32, water], [1, deep]]) horizon.addColorStop(stop, color);
  c.fillStyle = horizon; c.fillRect(0, 0, 1280, 800);
  const moon = floor === 1 ? 1100 : 170;
  for (const r of [154, 104, 66, 45]) oval(c, moon, 138, r, r, r === 45 ? light : light + '22');
  if (floor === 2) oval(c, moon + 19, 123, 40, 40, '#564061');
  for (let i = 0; i < 44; i++) oval(c, random() * 1280, 140 + random() * 96, 30 + random() * 110, 1 + random() * 3, light + '42');
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < 115; i++) {
      const x = random() * 1280, y = 250 + 10 * layer;
      const h = (34 + 120 * random()) * Math.min(1, .27 + Math.max(0, Math.abs(x - moon) - 49) / 106);
      const shade = deep + (layer ? '9f' : '4d');
      c.fillStyle = shade; c.fillRect(x, y - h, 4, h);
      for (let j = 0; j < 4; j++) oval(c, x + random() * 12, y - h + j * 13, 16 + random() * 13, 16, shade);
      oval(c, x, y, 50, 11, shade);
      oval(c, x + 6, y + 20, 9, h * .58, deep + '32');
    }
  }
  for (let i = 0; i < 420; i++) {
    const x = i % 3 ? 1280 * random() : moon + random() * 92 - 46;
    oval(c, x, 265 + random() * 500, 5 + random() * 86, .6 + random() * 2, light + (i % 3 ? '28' : '67'));
  }
  // A deep, clear channel through the middle keeps the lettering legible.
  const shade = c.createLinearGradient(0, 0, 1280, 0);
  for (const [stop, opacity] of [[0,'00'], [.13,'11'], [.21,'e7'], [.35,'fc'], [.65,'fc'], [.79,'e7'], [.87,'11'], [1,'00']]) {
    shade.addColorStop(stop, deep + opacity);
  }
  c.fillStyle = shade; c.fillRect(0, 0, 1280, 800);
  for (const side of [0, 1]) {
    c.save();
    if (side) { c.translate(1280, 0); c.scale(-1, 1); }
    for (let i = 0; i < 28; i++) {
      const x = random() * 335, length = random() * 66 + 217 * Math.pow(1 - x / 335, 3);
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, length); line(c, deep, 1.5);
      for (let j = 0; j < length; j += 14) petal(c, x, j, random() * 28 - 18, 26, 6, i % 3 ? deep : '#426657');
      oval(c, x, 0, 72, random() * 55 + 12, deep);
    }
    for (let i = 0; i < 16; i++) {
      const x = random() * 366, y = 612 + random() * 166;
      if (i < 12) oval(c, x, y, 47, 9, '#548a65a3', -.09);
      else lotus(c, x, y, .4 + random() * .7, petals);
    }
    lotus(c, 187, 706, 1.65, petals);
    for (let i = 0; i < 75; i++) {
      const x = random() * 333;
      petal(c, x, 819, random() * 115 - 66, -42 - random() * 120 - Math.max(0, 130 - x) * 3, 15, i % 4 ? deep : '#295048');
    }
    c.restore();
  }
  for (let i = 0; i < 8000; i++) {
    c.fillStyle = i % 2 ? '#fff4bd11' : '#0c29351c';
    c.fillRect(random() * 1280, random() * 800, random() * 3, 1.6);
  }
}

function shoreScene(g, c, floor) {
  if (!shore && typeof document !== 'undefined') {
    shore = document.createElement('canvas'); shore.width = 1280; shore.height = 800;
  }
  if (shore) {
    if (shoreFloor !== floor) { paintBank(shore.getContext('2d'), floor); shoreFloor = floor; }
    c.drawImage(shore, 0, 0, g.cw, g.ch);
  } else {
    c.fillStyle = banks[floor][3]; c.fillRect(0, 0, g.cw, g.ch);
  }
  const t = g.now || 0;
  for (let i = 0; i < 26; i++) {
    const x = g.cw * ((i % 2 ? .81 : .02) + (i * 47 % 167) / 1000) + Math.sin(t + i) * 8;
    const y = g.ch * ((i % 3 ? .76 : .09) + (i * i * 31 % 184) / 1000) + Math.cos(t * .6 + i) * 13;
    const r = 1.6 + Math.sin(t * 2 + i);
    oval(c, x, y, r * 4, r * 4, '#ffdc7133'); oval(c, x, y, r, r, '#fff5ac');
  }
}

const pigments = {
  power: '#ce4933', heart: '#c74268', flow: '#2376b4',
  reach: '#c97119', tempo: '#76459a', mend: '#378152',
};

// The six miniature studies use the same local space as the lotus, with
// one wash behind each silhouette and a few flecks of the matching pigment.
function giftStudy(c, id, x, y, scale) {
  const color = pigments[id];
  c.save(); c.translate(x, y); c.scale(scale, scale);
  c.lineCap = c.lineJoin = 'round';
  for (let i = 0; i < 8; i++) {
    oval(c, Math.cos(i * 4) * 47, Math.sin(i * 4) * 20, 62, 26, color + '19', -.3);
    oval(c, 108 * Math.cos(i * 2), 43 * Math.sin(i * 2), i % 3 + 2, i % 3 + 2, color + '96');
  }
  if (id === 'power') {
    c.rotate(.24);
    c.fillStyle = '#b97033'; c.fillRect(-12, -57, 24, 21);
    oval(c, 0, -56, 12, 4, '#f8c070');
    c.beginPath(); c.moveTo(-14, -39); c.lineTo(-14, -24);
    c.bezierCurveTo(-65, -7, -44, 52, 0, 48);
    c.bezierCurveTo(44, 52, 65, -7, 14, -24); c.lineTo(14, -39);
    c.fillStyle = '#fff4d6'; c.fill(); line(c, '#883942', 3);
    c.beginPath(); c.arc(0, 7, 36, -.25, Math.PI + .25);
    c.quadraticCurveTo(-21, -15, 0, -2); c.quadraticCurveTo(24, 9, 35, -2);
    c.fillStyle = '#c62f3a'; c.fill();
    oval(c, -9, 13, 22, 18, '#f35729'); oval(c, -18, 6, 8, 13, '#ffbb49', .4);
    oval(c, -28, -9, 4, 9, 'white', .55);
    roundRectPath(c, -21, -43, 42, 11, 5); c.fillStyle = gold; c.fill(); line(c, '#974833', 2.5);
  } else if (id === 'heart') {
    lotus(c, 0, 34, 1.25, '#f0688c');
    c.beginPath(); c.moveTo(0, 12);
    c.bezierCurveTo(-9, 1, -37, -15, -31, -35); c.bezierCurveTo(-26, -51, -9, -51, 0, -36);
    c.bezierCurveTo(9, -51, 26, -51, 31, -35); c.bezierCurveTo(37, -15, 9, 1, 0, 12);
    c.fillStyle = '#f04a64'; c.fill(); line(c, '#ad3050', 3);
    oval(c, -12, -22, 15, 19, '#ff8180', -.65); oval(c, -18, -33, 6, 3, cream, -.62);
  } else if (id === 'flow' || id === 'reach') {
    const broad = id === 'reach';
    for (let i = 0; i < 4; i++) {
      const y = 6 * i;
      c.beginPath(); c.moveTo(-91, y + 7);
      c.bezierCurveTo(-47, y - 69, 31, y + 68, 86, y - 28);
      line(c, i % 2 ? (broad ? '#ef9836' : '#31b4db') : color, broad ? 18 - i * 2 : 9 - i);
    }
    c.rotate(broad ? -.62 : .83);
    roundRectPath(c, -7, -74, 14, 83, 7);
    c.fillStyle = '#824632'; c.fill(); line(c, '#582e2b', 2);
    c.fillStyle = '#e99e56'; c.fillRect(-4, -66, 3, 60);
    if (broad) {
      for (let i = -3; i <= 3; i++) {
        const x = i * 8;
        c.beginPath(); c.moveTo(x, 17); c.lineTo(x * 1.13, 51 + i % 2 * 3); line(c, i % 2 ? '#a34520' : '#ca5a20', 10);
        c.beginPath(); c.moveTo(x, 17); c.lineTo(x, 30 + i % 3 * 3); line(c, '#ffb629', 9);
      }
    } else {
      c.beginPath(); c.moveTo(-11, 16); c.bezierCurveTo(-17, 32, -25, 48, -6, 70);
      c.bezierCurveTo(-9, 47, 34, 46, 11, 16);
      c.fillStyle = '#20497d'; c.fill();
      petal(c, -9, 15, 2, 49, 16, '#318ecc'); petal(c, -7, 19, -3, 32, 5, '#8feeff');
    }
    const w = broad ? 29 : 12;
    roundRectPath(c, -w, -6, w * 2, 24, 4); c.fillStyle = gold; c.fill(); line(c, '#804328', 3);
    c.fillStyle = '#b26e39'; c.fillRect(-w, 9, 2 * w, 4);
    c.fillStyle = '#fff5c3'; c.fillRect(-w + 5, -4, 6, 19);
  } else if (id === 'tempo') {
    c.rotate(-.27);
    for (let i = -1; i <= 1; i++) {
      c.beginPath(); c.moveTo(-91, i * 11); c.lineTo(-42, i * 11); line(c, color, 3);
    }
    for (const s of [-1, 1]) for (const dx of [-61, 11]) {
      petal(c, 15, 0, dx, s * 53, 24, '#dcc5f6'); line(c, color, 2.5);
      petal(c, 15, 0, dx, s * 53, 10, '#fff7bc');
    }
    for (let i = 0; i < 8; i++) oval(c, -55 + i * 10, 0, 9, 3 + i * .7, i % 2 ? color : '#463965');
    oval(c, 17, 0, 17, 11, '#584478'); oval(c, 17, -2, 11, 5, '#9e67cb');
    for (const dy of [-7, 7]) {
      oval(c, 35, dy, 9, 8, '#272c4b'); oval(c, 39, dy - 2, 3, 3, cream);
    }
  } else if (id === 'mend') {
    oval(c, 0, 36, 68, 12, '#24513a');
    for (let i = -1; i <= 1; i++) {
      const x = i * 40, y = 23 + i * i * 8;
      oval(c, x, y, 30, 15, '#317052');
      oval(c, x, y - 9, 28, 17, '#7ca934');
      oval(c, x - 4, y - 16, 19, 8, '#b8d653');
      oval(c, x - 13, y - 19, 4, 3, cream);
    }
    for (const dx of [-32, 39, 9]) {
      const dy = dx === 9 ? -55 : -36;
      petal(c, -7, 6, dx, dy, 23, color); line(c, '#1f6346', 2.5);
      petal(c, -7, 6, dx, dy, 7, '#b6db4d');
    }
    oval(c, 47, -2, 6, 16, '#fff8df'); oval(c, 47, -15, 16, 9, '#d05732', .21);
    oval(c, 40, -18, 4, 3, cream);
  }
  c.restore();
}

function drawGift(g, c, r, reward, index, chosen, tight) {
  const color = pigments[reward.id], hot = hover(g, r);
  const cx = r.x + r.w / 2, bottom = r.y + r.h;
  const band = tight ? 58 : 76, art = Math.min(tight ? 85 : 138, r.h - band - (tight ? 35 : 92));
  c.save();
  roundRectPath(c, r.x, r.y + 7, r.w, r.h, 18);
  c.fillStyle = '#03141970'; c.fill();
  roundRectPath(c, r.x, r.y, r.w, r.h, 18);
  c.fillStyle = chosen || hot ? '#fffbec' : '#fff4dc'; c.fill();
  c.save(); c.clip();
  c.fillStyle = color + '19'; c.fillRect(r.x, r.y, r.w, art);
  c.fillStyle = color + '21'; c.fillRect(r.x, bottom - band, r.w, band);
  c.fillStyle = color + '40'; c.fillRect(r.x + 18, bottom - band, r.w - 36, 1);
  giftStudy(c, reward.id, cx, r.y + art / 2, (hot || chosen ? 1.04 : 1) * art / 138);
  c.restore();
  roundRectPath(c, r.x, r.y, r.w, r.h, 18);
  line(c, chosen ? '#ffca52' : hot ? cream : '#fff2cead', chosen ? 6 : hot ? 4 : 2);
  const badge = tight ? 12 : 16, edge = tight ? 19 : 27;
  oval(c, r.x + edge, r.y + edge, badge, badge, ink);
  centerText(c, String(index + 1), r.x + edge, r.y + edge, uiFont(badge, { weight: 700 }), cream);
  if (chosen) {
    const w = tight ? 62 : 88, x = r.x + r.w - w - (tight ? 7 : 11);
    roundRectPath(c, x, r.y + edge - badge, w, badge * 2, badge);
    c.fillStyle = ink; c.fill(); line(c, gold, 2);
    centerText(c, 'Selected', x + w / 2, r.y + edge, uiFont(tight ? 11 : 15, { weight: 700 }), gold);
  }
  centerText(c, reward.name, cx, r.y + art + (tight ? 19 : 24), uiFont(tight ? 17 : 24, { weight: 700 }), ink);
  if (!tight) wrapped(c, reward.description, cx, r.y + art + 55, Math.min(258, r.w - 32), 16, '#384846');
  campaignRewardPreview(g.tuning, reward.id).forEach((text, row) =>
    centerText(c, text, cx, bottom - band / 2 + (row - .5) * (tight ? 19 : 24),
      uiFont(tight ? 11 : 15, { weight: 700 }), '#254843'));
  c.restore();
}

export function drawDungeonCamp(g, c) {
  const run = g.campaign, floor = campaignFloor(run);
  if (!floor || floor.final) return;
  const { panel, cards, descend: button, tight } = dungeonCampLayout(g);
  const cx = g.cw / 2, y = panel.y, next = CAMPAIGN[run.floor + 1];
  const offers = campaignRewardOffers(run);
  const selected = offers.find(reward => reward.id === g._campChoice);
  const pad = g._gp?.connected && g.options?.gamepad !== 'off';
  c.save();
  shoreScene(g, c, run.floor);
  centerText(c, 'Rest by the water', cx, y + (tight ? 17 : 26), uiFont(tight ? 26 : 46, { italic: true, weight: 700 }), cream);
  centerText(c, BOSS_NAMES[floor.boss] + ' defeated', cx, y + (tight ? 46 : 68), uiFont(tight ? 14 : 19, { weight: 700 }), gold);
  const width = Math.min(panel.w, 860);
  route(c, run, cx - width / 2, y + (tight ? 75 : 109), width, true);

  const gifts = CAMPAIGN_REWARDS.map(reward => {
    const count = run.rewards.filter(id => id === reward.id).length;
    return count ? reward.name + (count > 1 ? ' ×' + count : '') : '';
  }).filter(Boolean);
  centerText(c, gifts.length ? 'Carried gifts: ' + gifts.join(' · ') : 'Your first brush gift awaits below',
    cx, y + (tight ? 127 : 182), uiFont(tight ? 13 : 18, { italic: true }), cream);
  cards.forEach((r, i) => drawGift(g, c, r, offers[i], i, selected?.id === r.id, tight));

  const health = value => Number.isFinite(value) ? String(Math.round(Math.max(0, value) * 10) / 10) : '—';
  centerText(c, 'Health ' + health(g.player?.hp) + ' / ' + health(g.player?.maxHp) + ' · Rest heals 35% of max health',
    cx, button.y - (tight ? 36 : 58), uiFont(tight ? 12 : 17), cream);
  centerText(c, 'Next · ' + next.name + ' · ' + BOSS_NAMES[next.boss], cx, button.y - (tight ? 16 : 27),
    uiFont(tight ? 14 : 20, { weight: 700 }), gold);
  const b = button, by = b.y + b.h / 2;
  roundRectPath(c, b.x, b.y, b.w, b.h, b.h / 2);
  c.fillStyle = selected ? (hover(g, b) ? '#ffe9a4' : '#ffca60') : '#264449'; c.fill();
  line(c, selected ? cream : '#96ada8', selected ? 3 : 1.5);
  centerText(c, selected ? 'Continue · ' + (pad ? 'A' : 'Enter') : 'Choose an upgrade above',
    cx, by, uiFont(tight ? 15 : 21, { weight: 700 }), selected ? ink : '#e2ece0');
  centerText(c, pad ? 'D-pad ↑↓ choose · A confirms · B clears choice' : '1–3 choose · Enter continues · Gifts last for this run',
    cx, y + panel.h - (tight ? 11 : 16), uiFont(tight ? 11 : 15), cream);
  c.restore();
}

export function drawDungeonProgress(g, ctx) {
  if (!g.campaign || g.state !== 'expedition' || g.help || g.paused || g._bookOpen || g._atlasOpen || g.encounter?.nearby || g.encounter?.active) return;
  const studio = g.studio, player = g.player;
  if (player && studio && (
    studio.studies?.some(s => Math.hypot(s.x - player.x, s.y - player.y) < 280) ||
    studio.garden?.props?.some(p => Math.hypot(p.x - player.x, p.y - player.y) < 150) ||
    (!studio.unlocked && studio.studies?.[0]?.step < 3 && player.x <= 1000)
  )) return; // Let the painting card own the bottom of the screen.
  const floor = campaignFloor(g.campaign), final = floor.final;
  const text = `${floor.name} · ${g.campaign.floor + 1} / ${CAMPAIGN.length}${final ? ' · The color thief' : ''}`;
  const w = Math.min(450, g.cw - 420), x = (g.cw - w) / 2;
  if (w < 220) return;
  ctx.save(); ctx.fillStyle = 'rgba(244,234,216,0.92)'; ctx.fillRect(x, g.ch - 42, w, 29);
  centerText(ctx, text, g.cw / 2, g.ch - 27, uiFont(14, { weight: 700 }), '#355345'); ctx.restore();
}

// Optional title-screen subtitle; parent chooses its location in title layout.
export function drawDungeonRoute(g, ctx, x, y, w) {
  route(ctx, g.state === 'title' ? null : g.campaign, x, y, w);
}
