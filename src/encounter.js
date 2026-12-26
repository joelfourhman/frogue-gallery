// A small, replayable combat clearing. No save fields or persistent timers.
import { CLEARING, clearingAllowed, strokeTouches, PIGMENTS } from './logic.js';
import { spawnEnemy } from './enemies.js';
import { TAU } from './math.js';
import { centerText, uiFont, paperPanel, paperEnd, outlineText, INK } from './ui.js';

export class OpeningEncounter {
  constructor(game) {
    this.game = game; this.allowed = clearingAllowed(game);
    this.phase = 'ready'; this.round = -1; this.queued = 0; this.members = [];
    this.elapsed = 0; this.completed = false; this.bellColor = 'blue'; this.bellCd = 0;
    this.result = null; this.colorsUsed = new Set(); this.dodges = 0; this._wasHopping = false;
    this._paintReleased = true;
    this._carriedSwipe = false; this._carriedSplash = false;
  }
  get nearby() {
    const p = this.game.player;
    return this.allowed && p && Math.hypot(p.x - CLEARING.x, p.y - CLEARING.y) < CLEARING.range;
  }
  get active() { return this.phase === 'fight' || this.phase === 'between'; }
  get invited() {
    return this.allowed && (this.active || this.completed || this.game.player?.x >= 820 || this.game.studio?.studies?.[0]?.step === 3);
  }
  get suppressesWaves() { return this.allowed && this.active; }
  onStroke(stroke) {
    // Paint statistics belong only to the active battle; bell strokes and
    // scenery painted before/after it cannot inflate the result.
    if (this.phase === 'fight' && this.game.player.alive && !this.game.dying &&
      ['red', 'blue', 'green'].includes(stroke?.pigment) &&
      this.members.some(e => ((!e.dead && e.hp > 0) || e.hitFlash > 0) &&
        strokeTouches(stroke, e.x, e.y, e.r))) this.colorsUsed.add(stroke.pigment);
    if (!this.allowed || !this.invited || !this.nearby || this.game._tutorialActive() || !this.game.player.alive || this.game.dying ||
        this.phase === 'fight' || this.bellCd > 0 || !this._paintReleased ||
        !['swipe', 'splash'].includes(stroke.kind) || !strokeTouches(stroke, CLEARING.x, CLEARING.y, CLEARING.r)) return false;
    // A real click may follow a release between frames. A splash fires on
    // release, so it still belongs to the charge started on the approach.
    if (stroke.kind === 'swipe' ? this._carriedSwipe && !this.game.input.mouse.lPressed : this._carriedSplash) return false;
    // A combat stroke must never activate a different activity underneath it.
    if (this.game.enemies.some(e => !e.dead && e.hp > 0 && !e._clearing && strokeTouches(stroke, e.x, e.y, e.r))) return false;
    this._paintReleased = false; this.bellCd = 0.8;
    this.bellColor = stroke.pigment === 'dry' ? 'blue' : stroke.pigment;
    if (this.phase === 'ready' || this.phase === 'complete') {
      this.round = -1; this.elapsed = 0;
      this.result = null; this.colorsUsed.clear(); this.dodges = 0;
      this._wasHopping = this.game.player.hopT > 0;
      // Give the authored fight room. Preserve existing actors and rewards;
      // move nearby ambient creatures outside the clearing rather than kill.
      for (const e of this.game.enemies) {
        if (e.dead || e._clearing || Math.hypot(e.x - CLEARING.x, e.y - CLEARING.y) >= CLEARING.leaveRange) continue;
        const angle = Math.atan2(e.y - CLEARING.y, e.x - CLEARING.x);
        [e.x, e.y] = this.game.world.collideCircle(CLEARING.x + Math.cos(angle) * (CLEARING.leaveRange + 80), CLEARING.y + Math.sin(angle) * (CLEARING.leaveRange + 80), e.r);
        e.vx = 0; e.vy = 0;
      }
    }
    this.round++; this.phase = 'fight'; this.queued = 0; this.members = [];
    this.game.sfx('pickup-streak'); this._fill();
    return true;
  }
  _fill() {
    const g = this.game, round = CLEARING.rounds[this.round];
    let live = this.members.filter(e => !e.dead && e.hp > 0).length;
    while (live < CLEARING.cap && this.queued < round.length) {
      const index = this.queued++, side = index % 2 ? -1 : 1;
      const x = CLEARING.x + side * 170, y = CLEARING.y + (index % 3 - 1) * 65;
      const kind = round[index], e = spawnEnemy(kind, x, y, g.tuning);
      [e.x, e.y] = g.world.collideCircle(e.x, e.y, e.r);
      e._clearing = true; e._noLoot = true;
      e.hp = e.maxHp = (kind === 'mosquito' ? CLEARING.mosquitoHp : CLEARING.beetleHp) * (g.tuning.enemyHp || 1);
      e.clearingPhase = 'recover'; e.clearingT = CLEARING.recover;
      if (kind === 'mosquito') { e.flight = 'recover'; e.flightT = CLEARING.recover; }
      this.members.push(e); g.enemies.push(e); live++;
    }
  }
  cancel() {
    const g = this.game;
    g.enemies = g.enemies.filter(e => !this.members.includes(e));
    this.members = []; this.phase = this.completed ? 'complete' : 'ready'; this.round = -1; this.queued = 0;
    this._wasHopping = false;
    this._paintReleased = false; this.bellCd = 0.8;
  }
  update(dt) {
    if (!this.allowed || this.game._tutorialActive()) return;
    const g = this.game, p = g.player;
    this.bellCd = Math.max(0, this.bellCd - dt);
    const mouse = g.input.mouse, outside = !this.nearby || !this.invited;
    // Game delivers strokes before update. Keep each approach hold latched
    // independently until the player releases or deliberately presses again.
    this._carriedSwipe = mouse.lDown && (outside || (this._carriedSwipe && !mouse.lPressed));
    this._carriedSplash = mouse.rDown && (outside || (this._carriedSplash && !mouse.rPressed));
    if (!mouse.lDown && !mouse.rDown) this._paintReleased = true;
    if (!p.alive || g.dying || (this.active && Math.hypot(p.x - CLEARING.x, p.y - CLEARING.y) > CLEARING.leaveRange)) {
      this.cancel(); return;
    }
    if (this.phase !== 'fight') return;
    const hopping = p.hopT > 0;
    if (hopping && !this._wasHopping) this.dodges++;
    this._wasHopping = hopping;
    this.elapsed += dt; this._fill();
    if (this.queued < CLEARING.rounds[this.round].length || this.members.some(e => !e.dead && e.hp > 0)) return;
    this._paintReleased = false; this.bellCd = 0.8;
    if (this.round === CLEARING.rounds.length - 1) {
      this.phase = 'complete';
      this.result = Object.freeze({ seconds: Math.round(this.elapsed), rounds: CLEARING.rounds.length,
        dodges: this.dodges, colors: this.colorsUsed.size });
      if (!this.completed) {
        this.completed = true; p.hp = p.maxHp;
        g._triggerBloom(CLEARING.x, CLEARING.y);
      }
      g.sfx('awaken-bloom');
    } else { this.phase = 'between'; g.sfx('pickup-streak'); }
  }
  drawWorld(ctx, view) {
    if (!this.allowed || this.game._tutorialActive()) return;
    if (CLEARING.x < view.x - 320 || CLEARING.x > view.x + view.w / view.scale + 320) return;
    ctx.save(); ctx.translate(CLEARING.x, CLEARING.y);
    const t = this.game.now || 0;
    const invite = this.invited, color = invite ? PIGMENTS[this.bellColor].color : '#748b7c';
    drawBell(ctx, color, t, this.bellCd, invite);
    if (invite) {
      outlineText(ctx, this.completed && !this.active ? 'Clearing restored' : 'Lily Clearing',
        0, -113, uiFont(18, { weight: 700, italic: true }), '#244438', '#fff1ce', 3);
      // Three petals in the arch bloom as their rounds are cleared.
      for (let i = 0; i < CLEARING.rounds.length; i++) {
        const clear = i < this.round || this.phase === 'complete' || (i === this.round && this.phase === 'between');
        const d = i - 1;
        oval(ctx, d * 11, -82 + Math.abs(d) * 4, 5, 9, clear ? '#ffdd69' : '#f2e7cc', d * .72);
        ctx.strokeStyle = '#533d31'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    ctx.restore();
  }
  drawHint(ctx) {
    const g = this.game;
    if (!this.invited || !this.nearby || g._tutorialActive() || g.help || g.paused || g._bookOpen || g._atlasOpen || !g.player.alive) return;
    if (this.phase === 'fight') {
      const left = CLEARING.rounds[this.round].length - this.members.filter(e => e.dead || e.hp <= 0).length;
      const width = Math.min(360, g.cw - 28), x = (g.cw - width) / 2, y = g.ch - 68;
      const c = paperPanel(ctx, x, y, width, 44, { seed: 94 });
      centerText(c, `Lily Clearing · ${this.round + 1}/3 · ${left} ${left === 1 ? 'bug' : 'bugs'} left`, g.cw / 2, y + 23, uiFont(15), INK);
      paperEnd(c); return;
    }
    const result = this.phase === 'complete' && this.result;
    const w = Math.min(534, g.cw - 28), h = result ? 100 : 76, x = (g.cw - w) / 2, y = g.ch - h - 30;
    const c = paperPanel(ctx, x, y, w, h, { seed: 94 });
    const close = Math.hypot(g.player.x - CLEARING.x, g.player.y - CLEARING.y) <= g.tuning.swipeRange + CLEARING.r;
    const action = !close ? 'Move closer to the bell' : g._usesGamepad?.() ? 'Aim at the bell and press RT' : 'Left-click the bell';
    if (result) {
      const r = this.result, time = `${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, '0')}`;
      centerText(c, 'Lily Clearing restored · Nicely painted!', g.cw / 2, y + 24, uiFont(17, { weight: 700 }), '#345f40');
      centerText(c, `${r.rounds} rounds · ${time} battle time · ${r.dodges} dodges · ${r.colors}/3 colors`, g.cw / 2, y + 49, uiFont(14), INK);
      centerText(c, action + ' to replay or follow the path →', g.cw / 2, y + 76, uiFont(14), '#46604c');
      paperEnd(c); return;
    }
    const next = this.phase === 'between';
    const title = next ? 'Round clear · Ready for round ' + (this.round + 2) + '?' : 'Lily Clearing · Three rounds of bugs';
    centerText(c, title, g.cw / 2, y + 25, uiFont(18, { weight: 700 }), '#345f40');
    centerText(c, action + (next ? ' to continue' : ' to play') + ' or walk past →', g.cw / 2, y + 51, uiFont(15), INK);
    paperEnd(c);
  }
}

function oval(c, x, y, rx, ry, color, angle = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = color; c.fill();
}

// A glazed bell hung from two old willow branches. Its clapper rests at
// the actual paint target. The short strike animation follows the cooldown.
function drawBell(c, color, t, cooldown, lit) {
  const dark = '#383731', gold = lit ? '#ffcf65' : '#b8af86';
  c.lineCap = c.lineJoin = 'round';
  oval(c, 0, 20, 79, 14, '#233d363b');
  if (lit) {
    const glow = 35 + Math.sin(t * 3) * 3;
    oval(c, 0, -9, glow + 7, glow + 7, '#ffed9726');
    oval(c, 0, -9, glow, glow, '#fff0a847');
  }
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    c.beginPath(); c.moveTo(50, 19); c.bezierCurveTo(34, -29, 57, -62, 32, -86);
    c.moveTo(43, -46); c.quadraticCurveTo(48, -60, 67, -71);
    c.strokeStyle = dark; c.lineWidth = 13; c.stroke();
    c.strokeStyle = '#926744'; c.lineWidth = 8; c.stroke();
    c.strokeStyle = '#d4975c'; c.lineWidth = 2; c.stroke();
    for (let i = 0; i < 3; i++) {
      oval(c, 42, -62 + i * 4, 9, 2.5, '#5a432e', -.1);
      oval(c, 41, -63 + i * 4, 8, 1.5, '#ebba6e', -.1);
    }
    for (let i = -2; i <= 2; i++) {
      oval(c, 49 + i * 8, 12 + i * i * 2, 5, 16, i % 2 ? '#427448' : '#638849', i * .6);
      oval(c, 48 + i * 8, 11 + i * i * 2, 1, 11, '#aac46b', i * .6);
    }
    for (let i = -2; i <= 2; i++) oval(c, 56 + i * 4, 8 + i * i, 4, 8, lit ? '#ffaba1' : '#adad90', i * .6);
    oval(c, 56, 14, 5, 3, gold);
    c.restore();
  }
  c.beginPath(); c.moveTo(-65, -78); c.quadraticCurveTo(0, -60, 65, -78);
  c.strokeStyle = dark; c.lineWidth = 14; c.stroke();
  c.strokeStyle = '#965d32'; c.lineWidth = 10; c.stroke();
  c.strokeStyle = '#e6ae62'; c.lineWidth = 2; c.stroke();
  for (let i = -7; i <= 7; i++) {
    oval(c, i * 9, -77 - i * i * .18, 10, 5, i % 2 ? '#507949' : '#708f49', .42 * Math.sin(i));
  }
  c.save(); c.translate(0, -67);
  c.rotate(.035 * Math.sin(t * 2) + .33 * cooldown * Math.sin((.8 - cooldown) * 19));
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 32);
  c.strokeStyle = '#563b31'; c.lineWidth = 5; c.stroke();
  oval(c, 0, 22, 7, 6, gold); c.lineWidth = 2.5; c.stroke();
  c.beginPath(); c.moveTo(-24, 60);
  c.bezierCurveTo(-14, 50, -23, 24, 0, 24);
  c.bezierCurveTo(23, 24, 14, 50, 24, 60); c.closePath();
  c.fillStyle = color; c.fill(); c.strokeStyle = dark; c.stroke();
  oval(c, -10, 40, 3, 9, '#fff6cd9c', .25);
  oval(c, 9, 46, 6, 14, '#21323944', -.2);
  oval(c, 0, 60, 26, 7, gold); c.stroke();
  oval(c, 0, 62, 21, 4, '#6a4025');
  oval(c, 0, 66, 6, 7, gold); c.stroke();
  oval(c, -2, 64, 2, 2, '#fff5cd');
  c.restore();
}
