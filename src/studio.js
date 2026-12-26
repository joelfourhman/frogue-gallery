// Living field studies, a bounded brush wake, and the player's own sketchbook.
// Rule data/validation lives in logic.js. This module has no network or assets.
import { FIELD_STUDIES, STUDIO, POND_GUARD, PIGMENTS, PIGMENT_ORDER, studyNode, strokeTouches, paintStudy, brushWakeStatus, normalizeStudio, fileSketch, studiesForBiome, studyRewardEarned, renameSketchPage } from './logic.js';
import { LanternOwl, drawOwl } from './owl.js';
import { EchoNewt, drawNewt } from './newt.js';
import { ChorusFrog, drawFroglet } from './chorus.js';
import { SaveSys } from './save.js';
import { KOI, koiTarget, fillKoiLily, restoreHealth, gardenLantern } from './logic.js';
import { clamp, TAU } from './math.js';
import { INK, uiButton, centerText, outlineText, uiFont, paperPanel, paperEnd } from './ui.js';
import { RepaintGarden, paintingHintBlocked, drawRepaintProp, repaintParts, printSwallowtail, drawGardenSnail } from './repaint.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const paintKey = (p, pad) => pad ? ['A', 'X', 'Y', 'LT'][PIGMENT_ORDER.indexOf(p)] : PIGMENT_ORDER.indexOf(p) + 1;

export class FieldStudio {
  constructor(game) {
    this.game = game;
    game.save.studio = normalizeStudio(game.save.studio);
    this.studies = studiesForBiome(game.runBiome, { challenge: !!game.challenge, wander: !!game.options.wander })
      .map(s => ({ ...s, step: 0, coats: 0, bloom: 0, wrongT: 0, coatFlash: 0 }));
    this.strokes = []; this.seen = 0; this.wakes = []; this.hopId = 0; this.wakeT = 0;
    this.id = `${game.runSeed}-${game.save.stats.expeditions}`;
    this.garden = new RepaintGarden(game, this.studies);
    if (game.blackReeds && !game.challenge && !game.options.wander) this.owl = new LanternOwl(game);
    this.koi = null;
    this.guard = null;
  }

  get unlocked() { return !this.game.challenge && this.game.save.studio.completed.length > 0; }
  sheltered() {
    const g = this.game, first = this.studies[0];
    if (g.encounter?.active) return false;
    if (this.guard && this._canGuard(this.guard.study)) return true;
    return !!(first && first.step < 3 && !this.unlocked && g.player && distance(g.player, first) < 205);
  }

  _canGuard(study) {
    const g = this.game;
    return study.id !== 'first-light' && study.step < 3 && !g.encounter?.active &&
      !(g.heron?._intro <= 0) && !g.midHeron?._active &&
      g.player?.alive && distance(g.player, study) < POND_GUARD.radius;
  }

  record(stroke) {
    const g = this.game;
    const endX = stroke.x + Math.cos(stroke.a) * stroke.range;
    const endY = stroke.y + Math.sin(stroke.a) * stroke.range;
    const q = (v, size) => Math.round(clamp(v / size, 0, 1) * 1000);
    const s = [q(stroke.x, g.world.w), q(stroke.y, g.world.h), q(endX, g.world.w), q(endY, g.world.h), PIGMENT_ORDER.indexOf(stroke.pigment), stroke.kind === 'splash' ? 24 : stroke.kind === 'hop' ? 12 : 8];
    this.seen++;
    // Deterministic reservoir: a long expedition keeps strokes from the whole
    // journey, rather than retaining only its last few seconds. No global RNG.
    if (this.strokes.length < STUDIO.strokeCap) this.strokes.push(s);
    else {
      const hash = Math.imul(this.seen, 2654435761) >>> 0;
      const slot = hash % this.seen;
      if (slot < STUDIO.strokeCap) this.strokes[slot] = s;
    }
  }

  // The first wash of paint takes the shape of a koi. It remembers up to
  // three pigments, leads the way to the next ripple, then follows the frog.
  // It never nudges the frog or supplies a free coat of paint.
  paintKoi(stroke) {
    const pond = this.studies[0];
    if (pond?.id !== 'first-light' || stroke.kind === 'hop' || stroke.x > pond.x + 190 ||
        Math.abs(stroke.y - pond.y) > 220 || !Number.isFinite(stroke.a)) return;
    if (stroke.pigment === 'dry') {
      if (this.koi && strokeTouches(stroke, this.koi.x, this.koi.y, 18)) this.koi = null;
      return;
    }
    if (!this.koi) {
      const reach = Math.min(65, stroke.range);
      this.koi = { x: stroke.x + Math.cos(stroke.a) * reach, y: stroke.y + Math.sin(stroke.a) * reach,
        angle: stroke.a, age: 0, colors: [stroke.pigment], trail: [], trailT: 0,
        bonded: pond.step === 3, inks: [], jump: 0, searchT: 0 };
    }
    const fish = this.koi;
    this.koiColors = fish.colors;
    // The first brushstroke colors the head. Paint the fish directly after
    // the pond wakes to recolor it, or paint around it to change the flanks.
    if (pond.step === 3 && strokeTouches(stroke, fish.x, fish.y, 18)) {
      const index = fish.colors.indexOf(stroke.pigment);
      if (index > 0) fish.colors[index] = fish.colors[0];
      fish.colors[0] = stroke.pigment;
    } else if (stroke.pigment !== fish.colors[0] && stroke.pigment !== fish.colors[1]) {
      fish.colors.splice(1, 0, stroke.pigment);
      if (fish.colors.length > 3) fish.colors.pop();
    }
  }

  // A new region has a new set of drops. Bring the fish and its partial
  // lily along, leaving all references to the previous shore behind.
  welcomeKoi(previous) {
    if (!previous?.bonded) return;
    const p = this.game.player;
    this.koi = { x: p.x - 55, y: p.y + 30, age: 0, angle: 0, colors: [...previous.colors],
      trail: [], trailT: 0, bonded: true, inks: [...previous.inks], jump: 0, searchT: 0 };
  }

  welcomeFroglet(pond) {
    const p = this.game.player;
    this.froglet = new ChorusFrog(pond ? pond.x + 48 : p.x - 48, (pond || p).y - 42);
  }

  collectDrop(drop) {
    const fish = this.koi, g = this.game;
    if (!fish?.bonded || !g.player.alive || g.dying) return;
    if (fish.target === drop) fish.target = null;
    if (fish.cargo === drop) fish.cargo = null;
    if (!fillKoiLily(fish.inks, drop.color)) return;
    const p = g.player;
    this.lily = { x: p.x, y: p.y, age: 0 };
    fish.jump = 1;
    const gain = restoreHealth(p, KOI.heal);
    if (gain > 0) g.paint.note(p.x, p.y - 42, '+' + gain + ' HP', 'green');
    g.world.restoreColor(.04, p.x);
    g.sfx('awaken-bloom');
    for (const ink of ['red', 'blue', 'green']) g.particles.sparkles(p.x, p.y, PIGMENTS[ink].light, 4);
  }

  followFrog(fish, dt) {
    const g = this.game, p = g.player;
    if (!p.alive || g.dying) return;
    fish.searchT -= dt;
    fish.jump = Math.max(0, fish.jump - dt / .47);
    if (g._hopStart && !fish.cargo) fish.jump = 1;
    if (fish.target && (distance(fish.target, p) > KOI.chase || distance(fish.target, p) < g.tuning.pickupMagnet)) {
      fish.target = null;
    }
    if (!fish.target && !fish.cargo && fish.searchT <= 0) {
      fish.target = koiTarget(fish, g.orbs, p, g.tuning.pickupMagnet);
      fish.searchT = .12;
    }
    const goal = fish.cargo ? p : fish.target;
    const t = fish.age * 1.85;
    const dx = (goal ? goal.x : p.x + 66 * Math.cos(t)) - fish.x;
    const dy = (goal ? goal.y : p.y + 43 * Math.sin(t) + 10) - fish.y;
    const d = Math.hypot(dx, dy);
    const delta = Math.atan2(dy, dx) - fish.angle;
    fish.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 16));
    const step = Math.min(1, KOI.fetchSpeed * dt / Math.max(d, .01), goal ? 1 : 1 - Math.exp(-dt * 6));
    fish.x += dx * step; fish.y += dy * step;
    if (fish.target && distance(fish, fish.target) < 16) {
      fish.cargo = fish.target;
      fish.target = null;
      fish.jump = 0;
      g.particles.ripple(fish.x, fish.y, PIGMENTS[fish.cargo.color].light);
    }
    // Leave the actual drop in the world's array. Only the frog's normal
    // 30 px pickup can bank it, so meeting the fish halfway also works.
    if (fish.cargo) {
      fish.cargo.x = fish.x + 16 * Math.cos(fish.angle);
      fish.cargo.y = fish.y + 16 * Math.sin(fish.angle);
    }
  }

  swimKoi(dt) {
    const fish = this.koi;
    if (!fish) return;
    const pond = this.studies[0];
    fish.age += dt;
    // Sample by time and recycle the same twelve dabs.
    fish.trailT -= dt;
    if (fish.trailT <= 0) {
      const mark = fish.trail.length === 12 ? fish.trail.pop() : {};
      mark.x = fish.x; mark.y = fish.y; mark.color = fish.colors[1] || fish.colors[0];
      fish.trail.unshift(mark); fish.trailT += .055;
    }
    if (fish.bonded) {
      this.followFrog(fish, dt);
      return;
    }
    const t = fish.age, node = studyNode(pond);
    const dx = node.x + 40 * Math.cos(t * 1.8) - fish.x;
    const dy = node.y + 12 * Math.sin(t * 1.8) - 43 - fish.y;
    const a = Math.atan2(dy, dx) - fish.angle;
    fish.angle += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 9);
    const swim = Math.min(210, Math.hypot(dx, dy) * 5) * dt;
    fish.x += Math.cos(fish.angle) * swim;
    fish.y += Math.sin(fish.angle) * swim;
  }

  onStroke(stroke) {
    const g = this.game;
    if (g._tutorialActive()) return;
    this.record(stroke);
    this.garden.onStroke(stroke);
    this.newt?.onStroke(g, stroke);
    this.owl?.onStroke(stroke);
    this.paintKoi(stroke);
    for (const study of this.studies) {
      const before = study.step;
      if (!paintStudy(study, stroke)) {
        // A quiet, replacing instruction, only for an actual hit on the active
        // target. Reuse the same pure geometry as paintStudy; never award a coat.
        if (study.step < 3 && (stroke.kind === 'swipe' || stroke.kind === 'splash') && study.wrongT <= 0 &&
            [stroke.x, stroke.y, stroke.a, stroke.range].every(Number.isFinite)) {
          const target = studyNode(study);
          if (stroke.pigment !== target.pigment && strokeTouches(stroke, target.x, target.y)) study.wrongT = 1.8;
        }
        continue;
      }
      study.wrongT = 0; study.coatFlash = 0.35;
      if (this._canGuard(study)) {
        const duration = study.step !== before ? POND_GUARD.color : POND_GUARD.coat;
        this.guard = { study, pigment: stroke.pigment, t: duration, duration };
        g.player.iframes = Math.max(g.player.iframes, .08);
      } else this.guard = null;
      const node = studyNode(study, before);
      g.particles.splatter(node.x, node.y, PIGMENTS[stroke.pigment].color, 5, 50);
      if (study.step !== before) {
        g.sfx('pickup-streak');
        study.bloom = 1;
      }
      if (study.step === 3) {
        if (study.id === 'first-light' && this.koi) {
          this.koi.bonded = true;
          this.koi.jump = 1;
        }
        if (study.id === 'rain-choir') this.welcomeFroglet(study);
        if (study.id === 'echo-pool' && g.world.region === 'hollow') this.newt = new EchoNewt(study);
        if (study.id === 'lantern-garden' && g.lantern) {
          g.lantern = gardenLantern(g.lantern);
          this.litGarden = study;
          g.particles.sparkles(study.x, study.y, '#ffdc70', 12);
        }
        const wasUnlocked = this.unlocked;
        const completed = g.save.studio.completed;
        const hadReward = studyRewardEarned(completed, study.group);
        if (!completed.includes(study.id)) completed.push(study.id);
        g.player.hp = g.player.maxHp;
        g.player.iframes = Math.max(g.player.iframes, 1.5);
        g.world.restoreColor?.(.08, study.x);
        g._triggerBloom(study.x, study.y);
        if (study.id !== 'first-light') {
          const hop = g._usesGamepad?.() ? 'RT + RB' : 'Hold paint + Space';
          if (study.id === 'rain-choir') g.addBanner('A little singer joins you! ' + hop + ' to duet.', 3.5, 186);
          else if (study.id === 'echo-pool' && this.newt) g.addBanner('A newt stirs in the Echo Pool. Follow its glowing prints!', 3.5, 186);
          else if (study.id === 'lantern-garden' && wasUnlocked) g.addBanner('The Lantern Garden filled your lamp.', 3, 186);
          else g.addBanner(!wasUnlocked ? 'Brush-hop learned! ' + hop + ' to leave a colored wake.'
            : study.name + ' comes alive. A page is saved in your sketchbook.', 4.2, 186);
        }
        if (wasUnlocked && !hadReward && studyRewardEarned(completed, study.group)) {
          if (study.group === 'swamp') g.addBanner('Three field studies — your signature now wears a golden lily.', 4.5, 224);
          if (study.group === 'reeds') g.addBanner('The Reeds remember you — your postcards now wear a woven reed border.', 4.5, 224);
        }
        this.archive('study', study.name);
      }
      break;
    }
  }

  update(dt) {
    const g = this.game, p = g.player;
    this.garden.update(dt);
    this.newt?.update(g, dt);
    this.owl?.update(dt);
    this.swimKoi(dt);
    if (this.lily && (this.lily.age += dt) > 2.5) this.lily = null;
    for (const study of this.studies) {
      study.bloom = Math.max(0, study.bloom - dt * 0.5);
      study.wrongT = Math.max(0, study.wrongT - dt);
      study.coatFlash = Math.max(0, study.coatFlash - dt);
    }
    for (const wake of this.wakes) wake.t -= dt;
    this.wakes = this.wakes.filter(w => w.t > 0);
    if (this.guard) {
      this.guard.t -= dt;
      if (this.guard.t <= 0 || !this._canGuard(this.guard.study)) this.guard = null;
    }
    if (this.sheltered()) p.iframes = Math.max(p.iframes, 0.08);
    if (g._hopStart) { this.hopId++; this.wakeT = 0; }
    this.wakeT -= dt;
    const paintingHop = this.unlocked && p.hopT > 0 && g.input.mouse.lDown && p.pigment !== 'dry';
    this.froglet?.update(g, dt, paintingHop && g._hopStart);
    if (paintingHop && this.wakeT <= 0) {
      this.wakeT = 0.045;
      const wake = { x: p.x, y: p.y, pigment: p.pigment, t: STUDIO.wakeLife, id: this.hopId };
      this.wakes.push(wake);
      if (this.wakes.length > STUDIO.wakeCap) this.wakes.shift();
      g.world.splat(p.x, p.y, p.pigment, 12, true);
      this.record({ x: p.x, y: p.y, a: p.aimA, range: 24, pigment: p.pigment, kind: 'hop' });
    }
    for (const enemy of g.enemies) {
      if (enemy.dead || enemy.burrower || enemy.clinging || enemy._practice) continue;
      for (const wake of this.wakes) {
        if (enemy._wakeHit === wake.id || distance(enemy, wake) > enemy.r + STUDIO.wakeRadius) continue;
        const status = brushWakeStatus(wake.pigment, enemy);
        if (!status) continue;
        enemy._wakeHit = wake.id;
        if (enemy.hp > 0) enemy.clearingInks?.add(wake.pigment);
        // Never shorten an existing stronger freeze/root/burn.
        if (!enemy.status || enemy.status.t < status.t) enemy.status = status;
        if (enemy.kind === 'mosquito') { enemy.flight = 'recover'; enemy.flightT = 0.85; }
        enemy.tint = PIGMENTS[wake.pigment].color; enemy.tintT = 0.5;
        break;
      }
    }
  }

  // Only swatches and flags cross the camp boundary. Never carry a live
  // visitor's player, world, timers or effects to the victory pond.
  rememberFriends(friends) {
    Object.assign(friends, this.garden.visitors);
    const colors = this.koi?.colors || this.koiColors;
    if (colors) friends.koi = colors.slice();
    if (this.froglet) friends.froglet = true;
    if (this.newt) friends.newt = true;
    if (this.game.world.mothFlower?.resting) friends.moth = true;
    if (this.owl?.bonded) friends.owl = this.owl.hue;
  }

  archive(result, title) {
    const g = this.game;
    const studies = this.studies.filter(s => s.step === 3).map(s => s.id);
    const lastStudy = FIELD_STUDIES.find(s => s.id === studies[studies.length - 1]);
    const colors = kind => this.garden.props.find(p => p.kind === kind && p.pigment !== 'dry')?.parts.map(p => p.pigment);
    // Only the last completed round set belongs on the print. An unfinished
    // replay has its own live flowers and may have rung a different bell.
    const garden = g.encounter?.completed && g.encounter.finishedGarden;
    const page = { id: this.id, title: title || (result === 'victory' ? 'The day the swamp woke' : lastStudy ? lastStudy.name + ' · field notes' : 'A little color, left behind'), seed: g.runSeed,
      biome: g.runBiome, result, seconds: g.runT, studies, strokes: this.strokes,
      clearing: garden && { bell: garden.color, flowers: garden.flowers.map(f => f.ink) },
      owl: this.owl?.bonded ? this.owl.hue : undefined,
      newt: !!this.newt, koi: this.koi?.colors, petals: colors('lily'), caps: colors('mushrooms') };
    if (fileSketch(g.save, page)) SaveSys.save(g.save);
  }

  draw(ctx, view, now) {
    this.garden.draw(ctx, view, now);
    for (const wake of this.wakes) {
      ctx.save(); ctx.globalAlpha = 0.3 * wake.t / STUDIO.wakeLife;
      ctx.fillStyle = PIGMENTS[wake.pigment].color;
      ctx.beginPath(); ctx.ellipse(wake.x, wake.y, STUDIO.wakeRadius, STUDIO.wakeRadius * 0.55, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    for (const s of this.studies) {
      if (s.x < view.x - 180 || s.x > view.x + view.w / view.scale + 180 || s.y < view.y - 160 || s.y > view.y + view.h / view.scale + 160) continue;
      ctx.save(); ctx.translate(s.x, s.y);
      drawLivingStudy(ctx, s, now);
      outlineText(ctx, s.name, 0, -112, uiFont(18, { italic: true }), '#304b45', 'rgba(252,241,210,.76)', 3);
      if (s.step < 3) {
        // Let the landscape show completed steps. Only the next pigment
        // gets a badge, so a key number can't be mistaken for a step count.
        const node = studyNode(s), x = node.x - s.x, y = node.y - s.y;
        const pigment = PIGMENTS[node.pigment], pulse = (now * .83) % 1;
        const ready = distance(this.game.player, node) <= (this.game.tuning?.swipeRange ?? 74) + STUDIO.nodeRadius;
        ctx.globalAlpha = (1 - pulse) * .7;
        dab(ctx, x, y, 30 + pulse * 18, 21 + pulse * 12, pigment.light);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#fff4d4'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 21, 0, TAU); ctx.stroke();
        ctx.fillStyle = ready ? pigment.color : '#fff5da';
        ctx.strokeStyle = pigment.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, 18, 0, TAU); ctx.fill(); ctx.stroke();
        centerText(ctx, String(paintKey(node.pigment, this.game._usesGamepad?.())), x, y + 1, uiFont(17, { weight: 700 }), ready ? '#fff9df' : INK);
        for (let coat = 0; coat < STUDIO.coats; coat++) {
          ctx.strokeStyle = coat < s.coats ? pigment.color : 'rgba(255,248,217,.72)';
          ctx.lineWidth = 4;
          const a = -Math.PI / 2 + coat * TAU / STUDIO.coats;
          ctx.beginPath(); ctx.arc(x, y, 25, a + .09, a + TAU / STUDIO.coats - .09); ctx.stroke();
        }
        if (s.coatFlash > 0) {
          ctx.globalAlpha = s.coatFlash / .35; ctx.lineWidth = 2; ctx.strokeStyle = pigment.light;
          ctx.beginPath(); ctx.arc(x, y, 26 + 12 * (1 - ctx.globalAlpha), 0, TAU); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
    if (this.lily) drawKoiLily(ctx, this.lily);
    if (this.guard) {
      // A draining ring of pigment at the frog's feet. No extra HUD.
      const p = this.game.player, { t, duration, pigment } = this.guard;
      ctx.save();
      ctx.translate(p.x, p.y + 3);
      const a = -Math.PI / 2, end = a + TAU * t / duration;
      ctx.beginPath(); ctx.ellipse(0, 0, 32, 23, 0, a, end);
      ctx.lineCap = 'round';
      ctx.lineWidth = 7; ctx.strokeStyle = PIGMENTS[pigment].color; ctx.stroke();
      ctx.lineWidth = 3; ctx.strokeStyle = '#fff4c9'; ctx.stroke();
      ctx.restore();
    }
    if (this.koi && this.koi.x > view.x - 50 && this.koi.x < view.x + view.w / view.scale + 50) drawKoi(ctx, this.koi);
    this.newt?.draw(ctx, view);
    this.owl?.draw(ctx, view);
    this.froglet?.draw(ctx, this.game.player, this.game.options.shake !== false);
  }

  drawPondHint(ctx, s) {
    const g = this.game, p = g.player, pad = g._usesGamepad?.();
    const paint = pad ? 'Hold RT' : 'Hold left click';
    const move = pad ? 'Move with the left stick' : 'Move with WASD';
    let heading, line, color = '#31584b';
    const lily = this.garden.props[0];
    if (s.step === 3) {
      heading = this.koi?.bonded ? 'Painting complete · Your koi gathers drops' : 'First Light · Painting complete';
      line = (pad ? 'RT + RB' : 'Hold paint + Space') + ' to brush-hop     ·     ' +
        (pad ? 'Back' : 'J') + ' · Open your sketchbook';
    } else if (distance(p, s) > 280) {
      if (!this.koi && lily && distance(p, lily) < 96) {
        heading = 'Paint a lily petal';
        line = paint + ' toward the flower. Any color will do.';
      } else {
        heading = this.koi ? 'Follow your koi to First Light' : 'Find the blue ripple at First Light';
        line = move + ' toward the pond →';
      }
    } else {
      const node = studyNode(s), pigment = node.pigment;
      const name = pigment[0].toUpperCase() + pigment.slice(1);
      const close = distance(p, node) <= (g.tuning?.swipeRange ?? 74) + STUDIO.nodeRadius;
      const matching = p.pigment === pigment;
      heading = 'First Light · ' + s.verbs[s.step];
      if (!close) line = move + ' closer to the ' + pigment + ' ripple';
      else if (!matching) {
        line = 'Press ' + paintKey(pigment, pad) + ' for ' + name + '   ·   ' + paint + ' toward the ripple';
        if (s.wrongT > 0) color = '#8e422f';
      } else line = paint + ' on the ' + pigment + ' ripple until it fills';
    }
    const w = Math.min(520, g.cw - 32), y = g.ch - 111;
    const c = paperPanel(ctx, (g.cw - w) / 2, y, w, 66, { seed: 87 });
    centerText(c, heading, g.cw / 2, y + 25, uiFont(19, { weight: 700 }), INK);
    centerText(c, line, g.cw / 2, y + 49, uiFont(16), color);
    paperEnd(ctx);
  }

  drawHint(ctx) {
    const g = this.game;
    if (g._tutorialActive() || g.help || g.paused || g._bookOpen || g._atlasOpen || !g.player?.alive) return;
    if (paintingHintBlocked(g)) return;
    const pond = this.studies[0];
    if (pond?.id === 'first-light' && g.player.x < 820 && Math.abs(g.player.y - pond.y) < 275) {
      this.drawPondHint(ctx, pond);
      return;
    }
    // Screen-space paper stays readable in the Reeds, above its darkness mask.
    // At most one panel, with no new input ownership or simulation state.
    let nearby = null, nearest = 280;
    for (const study of this.studies) {
      const d = distance(g.player, study);
      if (d < nearest) { nearby = study; nearest = d; }
    }
    if (nearby) {
      const s = nearby, w = Math.min(580, g.cw - 40), x = (g.cw - w) / 2, y = g.ch - 132;
      const c = paperPanel(ctx, x, y, w, 104, { seed: 87 });
      centerText(c, s.step < 3 ? `${s.name} · Color ${s.step + 1} of 3` : `${s.name} · Painting complete`, g.cw / 2, y + 26, uiFont(18, { weight: 700 }), INK);
      if (s.step < 3) {
        const pigment = s.colors[s.step], paint = PIGMENTS[pigment];
        const colorName = pigment[0].toUpperCase() + pigment.slice(1);
        centerText(c, `Press ${paintKey(pigment, g._usesGamepad?.())} for ${colorName} · ${s.verbs[s.step]}`, g.cw / 2, y + 51, uiFont(18), INK);
        const dotsX = g.cw / 2 - 170;
        for (let i = 0; i < STUDIO.coats; i++) {
          c.fillStyle = i < s.coats ? paint.color : '#e7d9c2';
          c.strokeStyle = '#665b4c'; c.lineWidth = 1.5;
          c.beginPath(); c.arc(dotsX + i * 16, y + 78, 5, 0, TAU); c.fill(); c.stroke();
        }
        centerText(c, `${s.coats} / ${STUDIO.coats}`, g.cw / 2 - 94, y + 84, uiFont(16, { weight: 700 }), INK);
        centerText(c, s.wrongT > 0 ? `Use ${pigment} on the circle` : (g._usesGamepad?.() ? 'Move close · Hold RT on the circle' : 'Move close · Hold left click on the circle'), g.cw / 2 + 93, y + 84, uiFont(14), s.wrongT > 0 ? '#893d29' : '#3b5651');
      } else {
        const line = s.id === 'rain-choir' ? 'Brush-hop to send a splash ahead with your froglet.'
          : this.newt && s.id === 'echo-pool' ? 'Splash to send your newt looking for unpainted plants.'
          : 'Your postcard is saved. The swamp remembers.';
        centerText(c, line, g.cw / 2, y + 53, uiFont(18), '#304b45');
        centerText(c, (g._usesGamepad?.() ? 'Back' : 'J') + ' · Open your sketchbook     Keep exploring when ready →', g.cw / 2, y + 82, uiFont(16), INK);
      }
      paperEnd(ctx);
      return;
    }
    if (this.owl?.drawHint(ctx) || this.garden.drawHint(ctx)) return;
    const first = this.studies[0];
    if (!first || first.step === 3 || g.player.x > 1000 || this.unlocked) return;
    const w = Math.min(540, g.cw - 32), c = paperPanel(ctx, (g.cw - w) / 2, g.ch - 62, w, 40, { seed: 87 });
    centerText(c, this.sheltered() ? 'Paint the pond circles with their matching colors.' : 'Explore right → Paint flowers and mushrooms any color.', g.cw / 2, g.ch - 36, uiFont(14), INK);
    paperEnd(ctx);
  }
}

// Small, deterministic watercolor scenes. The book uses the same paths and
// a fixed time so a saved print has the same light and wildlife on every visit.
function dab(ctx, x, y, rx, ry, ink, angle = 0) {
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, angle, 0, TAU); ctx.fill();
}

// A lily opens from the three collected drops. Its petals sit under
// the actors, then dissolve into the painted bank.
function drawKoiLily(ctx, lily) {
  const t = lily.age, open = Math.min(1, t * 2.8), fade = Math.min(1, 2.5 - t);
  const radius = .15 + .85 * open + .14 * Math.sin(Math.PI * open);
  ctx.save();
  ctx.translate(lily.x, lily.y);
  for (let n = 0; n < 3; n++) {
    const wave = clamp((t - n * .13) / .95, 0, 1);
    ctx.globalAlpha = (1 - wave) * .8;
    ctx.strokeStyle = '#fff4c2'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.ellipse(0, 0, 50 + wave * 95, 30 + wave * 55, 0, 0, TAU); ctx.stroke();
  }
  ctx.globalAlpha = fade * .9;
  ctx.scale(radius, radius * .72);
  dab(ctx, 1, 8, 69, 61, '#23564788');
  for (let j = 0; j < 9; j++) {
    ctx.rotate(TAU / 9);
    dab(ctx, 0, 36, 20, 29, j % 2 ? '#49845a' : '#628f4d');
    dab(ctx, 0, 43, 1.3, 19, '#c5d777');
  }
  ctx.rotate(t * .35);
  for (let j = 0; j < 12; j++) {
    ctx.rotate(TAU / 12);
    const pig = PIGMENTS[PIGMENT_ORDER[j % 3]];
    ctx.beginPath(); ctx.moveTo(0, 5);
    ctx.bezierCurveTo(-8, 14, -20, 34, 0, 59);
    ctx.bezierCurveTo(20, 34, 8, 14, 0, 5);
    ctx.fillStyle = pig.light; ctx.fill();
    ctx.strokeStyle = '#fff0cb'; ctx.lineWidth = 2; ctx.stroke();
    dab(ctx, 0, 25, 6, 18, pig.color);
    dab(ctx, 0, 37, 1, 12, '#fff3c2');
  }
  for (let j = 0; j < 8; j++) {
    ctx.rotate(TAU / 8); dab(ctx, 0, 15, 7, 13, '#fff6d4');
    dab(ctx, 0, 11, 4, 10, '#ffa459');
  }
  dab(ctx, 0, 0, 11, 11, '#ffd04d');
  ctx.restore();
}

export function drawKoi(ctx, fish) {
  const { x, y, age, angle, colors } = fish;
  const ink = PIGMENTS[colors[0]], bend = Math.sin(age * 11), scale = Math.min(1, age * 5);
  ctx.save();
  if (fish.trail) {
    for (let i = fish.trail.length - 1; i >= 1; i--) {
      const mark = fish.trail[i], next = fish.trail[i - 1], size = 1 - i / 12;
      ctx.globalAlpha = size * .43;
      dab(ctx, mark.x, mark.y, 11, 7 * size, PIGMENTS[mark.color].light,
        Math.atan2(next.y - mark.y, next.x - mark.x));
      ctx.globalAlpha = size;
      dab(ctx, mark.x, mark.y + 5 * Math.sin(i * 2), 2, 1.5, '#fff6bc');
    }
  }
  ctx.translate(x, y); ctx.scale(scale, scale);
  // Disturbed water stays horizontal while the fins turn with the current.
  for (let i = 0; i < 2; i++) {
    const t = (age * 1.2 + i * .5) % 1;
    ctx.globalAlpha = .65 * (1 - t);
    ctx.strokeStyle = '#fff9d9'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(0, 3, 16 + t * 25, 7 + t * 10, 0, .3, 2.9); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const height = fish.jump ? 4 * fish.jump * (1 - fish.jump) : 0;
  dab(ctx, 0, 7, 19 - 5 * height, 6, 'rgba(27,62,64,.25)', angle);
  if (fish.bonded) {
    ctx.translate(0, -40 * height);
    ctx.scale(1.14 + .18 * height, 1.14 + .18 * height);
    for (let i = 0; i < fish.inks.length; i++) {
      const theta = age * 3 + Math.PI * i;
      const dx = 24 * Math.cos(theta), dy = 17 * Math.sin(theta);
      dab(ctx, dx, dy, 5, 5, '#fff6c0');
      dab(ctx, dx, dy, 3.5, 3.5, PIGMENTS[fish.inks[i]].color);
      dab(ctx, dx - 1, dy - 1, 1, 1, '#fff');
    }
  }
  ctx.rotate(angle + .55 * Math.cos(angle) * Math.sin(TAU * (fish.jump || 0)));
  for (const side of [-1, 1]) {
    dab(ctx, -19, bend * 5 + side * 4, 10, 3.6, '#fff1cf', -side * .5 - bend * .4);
    dab(ctx, -19, bend * 5 + side * 4, 8, 2, ink.light, -side * .5 - bend * .4);
    dab(ctx, -2, side * 9, 7, 3, '#fbecc9', -side * (.7 + bend * .18));
  }
  ctx.fillStyle = '#fff6de'; ctx.strokeStyle = '#4c604e'; ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.moveTo(-16, bend * 4);
  ctx.bezierCurveTo(-3, -12, 14, -11, 16, -1);
  ctx.bezierCurveTo(17, 9, -2, 13, -16, bend * 4);
  ctx.fill(); ctx.stroke();
  dab(ctx, 8, -1, 6, 5, ink.color);
  dab(ctx, -1, 2, 4, 5, PIGMENTS[colors[1] || colors[0]].light, -.5);
  dab(ctx, -8, bend * 2, 4, 3, PIGMENTS[colors[2] || colors[0]].color);
  for (const side of [-1, 1]) dab(ctx, 11, side * 4, 1.6, 1.6, '#132e35');
  dab(ctx, 6, -3, 2.5, 1.1, '#fff4ce', -.3);
  ctx.restore();
}

function arcStroke(ctx, x, y, cx, cy, endX, endY, ink, width) {
  ctx.strokeStyle = ink; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(cx, cy, endX, endY); ctx.stroke();
}

function poolEdge(ctx) {
  ctx.beginPath(); ctx.moveTo(-119, -2);
  ctx.bezierCurveTo(-118, -36, -69, -34, -40, -51);
  ctx.bezierCurveTo(3, -72, 25, -41, 69, -44);
  ctx.bezierCurveTo(126, -46, 141, 10, 99, 31);
  ctx.bezierCurveTo(69, 47, 71, 64, 19, 60);
  ctx.bezierCurveTo(-27, 56, -54, 71, -72, 50);
  ctx.bezierCurveTo(-90, 32, -125, 37, -119, -2);
  ctx.closePath();
}

const POOL_INKS = { pond: '#559ba4', rain: '#5a86a0', sky: '#76a6bd', lantern: '#36657b', echo: '#42577e' };

function drawPool(ctx, motif, blue, green, now) {
  // Bleed past the bank with a second offset wash. Clip the light bands to
  // the water itself so the edges keep the shape of a single brush stroke.
  ctx.save(); ctx.translate(1, 6); ctx.scale(1.18, 1.26);
  poolEdge(ctx); ctx.fillStyle = 'rgba(40,65,61,.2)'; ctx.fill(); ctx.restore();
  ctx.save(); ctx.scale(1.13, 1.19); poolEdge(ctx);
  ctx.fillStyle = green ? '#91af72' : '#bbbca0'; ctx.fill();
  ctx.lineWidth = 1.2; ctx.strokeStyle = green ? '#506f52' : '#748173'; ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(0, 2); ctx.scale(1.055, 1.09); poolEdge(ctx);
  ctx.fillStyle = green ? '#cdd28a' : '#d6d2b4'; ctx.fill(); ctx.restore();
  ctx.save(); poolEdge(ctx);
  ctx.fillStyle = blue ? POOL_INKS[motif] : '#929f99'; ctx.fill();
  ctx.strokeStyle = blue ? '#345c6b' : '#6c807b'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.clip();
  dab(ctx, -20, -24, 156, 36, 'rgba(30,53,71,.18)', -.08);
  dab(ctx, 19, 41, 103, 25, 'rgba(230,225,158,.14)', -.1);
  for (let i = 0; i < 20; i++) {
    const x = i * 79 % 257 - 128, y = i * 43 % 104 - 49;
    dab(ctx, x + (blue ? Math.sin(now + i) * 6 : 0), y, 10 + i % 6 * 7, 1 + i % 4,
      i % 3 ? 'rgba(232,244,213,.13)' : 'rgba(41,73,74,.12)', Math.sin(i) * .08);
  }
  if (blue) for (let i = 0; i < 9; i++) {
    const x = (i * 59 % 212) - 96 + Math.sin(now * .7 + i) * 5, y = i * 31 % 91 - 42;
    arcStroke(ctx, x - 8, y, x, y + 2, x + 7 + i % 3 * 3, y - 1, 'rgba(220,253,238,.65)', 1.2);
  }
  ctx.restore();
  // Two tufts of marsh grass and loose grains of ochre on the bank.
  for (let side = -1; side <= 1; side += 2) {
    const x = side * 116, y = side * 27;
    for (let i = -2; i <= 2; i++) {
      const tip = x + i * 10 + Math.sin(i + now) * 2;
      arcStroke(ctx, x + i * 3, y, x + i * 5, y - 19, tip, y - 39 + i * i * 5,
        green ? i % 2 ? '#416957' : '#658649' : '#7e886c', i % 2 ? 2 : 4);
    }
    for (let i = 0; i < 6; i++) dab(ctx, x - side * (i * 5 - 8), y + 4 + Math.sin(i * 5) * 4,
      2 + i % 3, 1.7 + i % 2, i % 2 ? '#e8d49a' : '#7b8866', i);
  }
}

function lily(ctx, x, y, size, lit) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  dab(ctx, 1, 4, 30, 12, 'rgba(24,62,59,.32)');
  ctx.beginPath(); ctx.moveTo(-2, 0); ctx.ellipse(0, 0, 28, 12, -.08, .7, TAU + .2); ctx.closePath();
  ctx.fillStyle = '#81a448'; ctx.fill(); ctx.strokeStyle = '#345f45'; ctx.lineWidth = 1.5; ctx.stroke();
  arcStroke(ctx, -22, 1, -13, 8, 4, 8, '#b9c76f', 1.6);
  // Petals flare from the same calyx, the outermost petals nearly horizontal.
  for (let i = -2; i <= 2; i++) {
    ctx.save(); ctx.translate(0, -2); ctx.rotate(i * .62);
    ctx.beginPath(); ctx.moveTo(0, 2);
    ctx.quadraticCurveTo(-12, -10, 0, -24); ctx.quadraticCurveTo(11, -10, 0, 2);
    ctx.fillStyle = lit ? i % 2 ? '#ffbea6' : '#fff0c9' : '#f6edcb'; ctx.fill();
    ctx.strokeStyle = lit ? '#be6462' : '#b4976a'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.restore();
  }
  dab(ctx, 0, -4, 7, 4, '#e59841'); dab(ctx, -1, -6, 5, 2, '#ffe881');
  ctx.restore();
}

function drawFirstLight(ctx, blue, green, red, now, bloom) {
  if (blue) for (let i = 0; i < 2; i++) {
    // A pair of minnows turn with the current, beneath the new lily pads.
    const a = now * .7 + i * Math.PI;
    ctx.save(); ctx.translate(78 * Math.cos(a), 27 * Math.sin(a));
    ctx.rotate(Math.atan2(27 * Math.cos(a), -78 * Math.sin(a)));
    dab(ctx, 0, 0, 12, 4.5, '#efdaaa');
    dab(ctx, 4, 0, 4, 4, red ? '#d96550' : '#a2c6be');
    dab(ctx, 8, -1, 1, 1, '#425762');
    const tail = Math.sin(a * 9) * 2;
    dab(ctx, -13, tail - 2, 5, 2, '#efdaaa', .55);
    dab(ctx, -13, tail + 2, 5, 2, '#efdaaa', -.55); ctx.restore();
  }
  if (green) {
    const scale = red ? 1 : 1 - bloom ** 4 * .44;
    lily(ctx, -72, -13 + Math.sin(now) * 2, 1.12 * scale, red);
    lily(ctx, 66, -16 + Math.cos(now) * 2, .85 * scale, red);
    lily(ctx, -15, 42 + Math.cos(now) * 2, 1.2 * scale, red);
  } else for (let i = 0; i < 4; i++) {
    dab(ctx, -82 + i * 52, i % 2 ? 42 : -14, 17, 6, '#949b7a', i * .24 - .4);
  }
  if (red) for (let i = 0; i < 11; i++) {
    const a = now * .74 + i * 2.4, x = Math.sin(a) * (72 + i * 4);
    const y = -35 + Math.cos(a * 1.5 + i) * 40 + bloom * 18;
    const r = 2.1 + Math.sin(now * 2 + i) * .75;
    dab(ctx, x, y, r * 4, r * 4, 'rgba(255,205,71,.16)');
    dab(ctx, x, y, r * 2, r * 2, 'rgba(255,208,70,.41)');
    dab(ctx, x, y, r, r, '#fff6b0');
  }
}

function drawRainChoir(ctx, green, blue, red, now) {
  for (let i = 0; i < 7; i++) {
    const x = i * 30 - 90, y = 25 + Math.sin(i * 2.3) * 14;
    const sway = Math.sin(now * 1.4 + i) * 5, h = green ? 56 + (i % 3) * 16 : 22;
    const tip = x + sway, top = y - h;
    arcStroke(ctx, x, y, x - 12, top + 3, tip, top, green ? '#375f50' : '#7e866b', 3);
    dab(ctx, x - 9, y - 10, 4, 16, green ? '#89aa52' : '#a7ac8a', -.65);
    if (!green) continue;
    dab(ctx, x + 4, y - 19, 4, 14, '#baca64', .7);
    arcStroke(ctx, tip, top, tip + 9, top - 5, tip + 10, top + 9, '#375f50', 2);
    const bx = tip + 10 + sway * .35, by = top + 11;
    dab(ctx, bx, by + 10, 3, 3, red ? '#ffcf6c' : '#dcc698');
    ctx.beginPath(); ctx.moveTo(bx - 9, by + 7);
    ctx.bezierCurveTo(bx - 5, by - 15, bx + 4, by - 15, bx + 9, by + 7);
    ctx.quadraticCurveTo(bx, by + 11, bx - 9, by + 7);
    ctx.fillStyle = red ? '#e87d59' : '#e5ddb2'; ctx.fill();
    ctx.strokeStyle = '#795c4b'; ctx.lineWidth = 1.5; ctx.stroke();
    dab(ctx, bx - 2, by - 1, 2, 4, '#ffe6a4', .26);
  }
  if (blue) for (let i = 0; i < 17; i++) {
    const x = -92 + i * 12, y = 36 - i % 4 * 17, t = (now * .68 + i * .37) % 1;
    if (t < .8) {
      const drop = -84 + (y + 84) * t / .8;
      arcStroke(ctx, x + 4, drop - 9, x + 1, drop, x, drop, '#c6e9ee', 1.6);
    } else {
      ctx.strokeStyle = '#a9dfea'; ctx.lineWidth = 1.2; ctx.beginPath();
      ctx.ellipse(x, y, 2 + (t - .8) * 54, 1 + (t - .8) * 10, 0, 0, TAU); ctx.stroke();
    }
  }
}

function drawSky(ctx, red, blue, green, now) {
  dab(ctx, 36, -40, 46, 45, red ? 'rgba(249,179,87,.3)' : 'rgba(221,213,175,.24)');
  dab(ctx, 36, -40, 32, 32, red ? '#ee935a' : '#c8c2a3');
  dab(ctx, 36, -45, 30, 27, red ? '#ffce70' : '#d9d4b8');
  for (let i = 0; i < 5; i++) {
    const x = (i % 2 ? -44 : 67) + Math.sin(now * .32 + i) * 8;
    dab(ctx, x, -56 + i * 11, 37 - 4 * i, 2 + i % 3, red ? '#ffe6bb' : '#cccdb9', -.04);
  }
  if (blue) for (let i = 0; i < 9; i++) {
    dab(ctx, 36 + Math.sin(now * 1.3 + i * 2) * 7, i * 7 - 5, 25 - i * 2, 2.2, i % 2 ? '#ffbd77' : '#ffe1ac');
  }
  if (green) for (let i = 0; i < 5; i++) {
    const x = -84 + i * 24 + Math.sin(now * .52) * 15, y = -35 - i * 9 + Math.sin(now + i) * 6;
    const lift = 4 + Math.sin(now * 3 + i) * 6;
    for (let d = -1; d <= 1; d += 2)
      arcStroke(ctx, x, y, x + d * 5, y - 10, x + d * 12, y - lift, '#305a50', 2.6);
  }
}

function drawLanterns(ctx, green, blue, red, now) {
  let lastX, lastY;
  for (let i = 0; i < 5; i++) {
    const x = i * 46 - 92, top = (green ? -51 : -11) + Math.cos(i * 1.7) * 14;
    const tip = x + Math.sin(now * .8 + i) * 5;
    arcStroke(ctx, x, 27, x - 11, top + 34, tip, top, green ? '#315749' : '#757963', 4);
    if (!green) continue;
    dab(ctx, tip + 6, top - 4, 12, 5, '#a4ba60', -.6);
    dab(ctx, x - 10, 9, 5, 15, '#79a967', -.54);
    if (blue && i > 0) {
      arcStroke(ctx, lastX, lastY, x - 23, top + 36, tip, top, '#a8d9db', 1.6);
      const lx = (lastX + tip) / 2, ly = (lastY + 3 * top) / 4 + 31;
      dab(ctx, lx, ly, 19, 23, 'rgba(107,230,245,.22)');
      dab(ctx, lx, ly, 11, 14, '#419ebe'); dab(ctx, lx, ly, 7, 13, '#84ddec');
      dab(ctx, lx - 1, ly, 3, 10, '#fcf9cd'); dab(ctx, lx, ly + 15, 5, 2, '#efb766');
    }
    lastX = tip; lastY = top;
  }
  if (red) for (let i = 0; i < 7; i++) {
    const x = Math.cos(now * .71 + i * 2.69) * 92, y = -16 + Math.sin(now + i * 2) * 44;
    const wing = 4 + Math.cos(now * 5 + i) * 2;
    for (let d = -1; d <= 1; d += 2) {
      dab(ctx, x + d * wing, y - 2, wing, 4, '#ffb273', -d * .58);
      dab(ctx, x + d * 3, y + 3, 3, 2.5, '#ffdf96');
    }
    dab(ctx, x, y, 1.5, 5, '#834b4c');
  }
}

function drawEcho(ctx, blue, red, green, now) {
  for (let i = 0; i < (blue ? 4 : 1); i++) {
    const r = blue ? 9 + ((now * 18 + i * 24) % 96) : 30;
    ctx.strokeStyle = blue ? 'rgba(151,222,231,.6)' : '#819492'; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.ellipse(0, 5, r, r * .44, -.07, 0, TAU); ctx.stroke();
  }
  if (red) for (let i = 0; i < 11; i++) {
    const x = -91 + i * 18, y = 1 + Math.sin(i * 2.7) * 34;
    const r = 4 + Math.sin(now * 1.7 + i) * 2;
    dab(ctx, x, y, r * 2, r * 2, 'rgba(255,196,86,.23)');
    dab(ctx, x, y, r, 1.6, '#fff4be'); dab(ctx, x, y, 1.7, r * 1.5, '#ffda84');
  }
  if (green) for (let side = -1; side <= 1; side += 2) {
    // Two waterbirds glide past their own reflections in opposite directions.
    const a = now * .38 + side * Math.PI / 2, x = Math.sin(a) * 55, y = side * 21 + Math.cos(a) * 8;
    ctx.save(); ctx.translate(x, y); ctx.scale(side, 1);
    dab(ctx, 0, 8, 21, 3, 'rgba(220,237,216,.42)');
    dab(ctx, 0, 0, 19, 7, '#eef1cf', -.06);
    dab(ctx, -4, -3, 15, 5, '#a6cfb4', .24);
    arcStroke(ctx, 12, -2, 8, -25, 19, -22, '#eef1cf', 5);
    dab(ctx, 24, -21, 7, 1.8, '#ffba59'); dab(ctx, 18, -22, 6, 4, '#fff5da');
    dab(ctx, 20, -23, 1, 1, '#244047'); ctx.restore();
  }
}

export function drawLivingStudy(ctx, s, now) {
  const blue = s.colors.indexOf('blue') < s.step;
  const green = s.colors.indexOf('green') < s.step;
  const red = s.colors.indexOf('red') < s.step;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  drawPool(ctx, s.motif, blue, green, now);
  switch (s.motif) {
    case 'pond': drawFirstLight(ctx, blue, green, red, now, s.bloom || 0); break;
    case 'rain': drawRainChoir(ctx, green, blue, red, now); break;
    case 'sky': drawSky(ctx, red, blue, green, now); break;
    case 'lantern': drawLanterns(ctx, green, blue, red, now); break;
    case 'echo': drawEcho(ctx, blue, red, green, now); break;
  }
  if (s.bloom > 0) {
    ctx.strokeStyle = PIGMENTS[s.colors[s.step - 1]].light;
    ctx.lineWidth = 3; ctx.globalAlpha = s.bloom;
    ctx.beginPath(); ctx.ellipse(0, 0, 140 + (1 - s.bloom) * 100, 82 + (1 - s.bloom) * 55, 0, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

export function sketchbookButton(g) { return { x: 24, y: 18, w: 184, h: 34 }; }
export function bookLayout(g) {
  const x = (g.cw - 1080) / 2, y = (g.ch - 680) / 2;
  return { x, y, w: 1080, h: 680,
    prev: { x: x + 280, y: y + 610, w: 135, h: 38 }, next: { x: x + 435, y: y + 610, w: 135, h: 38 },
    export: { x: x + 595, y: y + 610, w: 215, h: 38 }, close: { x: x + 850, y: y + 610, w: 180, h: 38 },
    // Q6: the pin toggle — above the postcard's top-right corner (it acts on
    // the open page, so it is only drawn/enabled when a page exists).
    pin: { x: x + 876, y: y + 82, w: 154, h: 34 },
    rename: { x: x + 270, y: y + 82, w: 180, h: 34 },
    exhibit: { x: x + 466, y: y + 82, w: 250, h: 34 },
    confirm: { x: g.cw / 2 - 230, y: g.ch / 2 + 38, w: 210, h: 40 },
    cancel: { x: g.cw / 2 + 20, y: g.ch / 2 + 38, w: 210, h: 40 }
  };
}

// In the space normally occupied by the willow, the finished garden climbs
// in alternating pairs, in the same order as the flowers beside the bell.
const ARCH_BLOOMS = [[72, 162], [99, 141], [80, 111], [91, 75], [58, 63], [24, 55]];
function drawClearingArch(ctx, garden) {
  ctx.save(); ctx.translate(164, 0);
  const wood = '#543b32', gold = '#ffcf65';
  dab(ctx, 0, 187, 126, 13, 'rgba(27,68,58,.3)');
  dab(ctx, 0, 125, 59, 59, 'rgba(255,238,148,.26)');
  dab(ctx, 0, 126, 48, 48, 'rgba(255,245,177,.38)');
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side, 1);
    dab(ctx, 80, 180, 43, 10, '#446347');
    ctx.beginPath(); ctx.moveTo(72, 181);
    ctx.bezierCurveTo(58, 132, 111, 53, -1, 60);
    ctx.moveTo(74, 132); ctx.quadraticCurveTo(76, 112, 118, 76);
    ctx.strokeStyle = wood; ctx.lineWidth = 15; ctx.stroke();
    ctx.strokeStyle = '#a5693c'; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = '#edb86d'; ctx.lineWidth = 2; ctx.stroke();
    arcStroke(ctx, 70, 168, 100, 166, 99, 141, '#487048', 4);
    arcStroke(ctx, 70, 91, 72, 69, 91, 75, '#487048', 4);
    dab(ctx, 81, 67, 12, 5, '#548344', .62);
    dab(ctx, 93, 155, 10, 4, '#67954b', -.55);
    // Fine drooping sprays break up the silhouette of each bough.
    for (let i = 0; i < 4; i++) {
      const x = 106 + 6 * i, y = 78 - i * 5, h = 53 - i * 7;
      arcStroke(ctx, x - 11, y + 10, x + 9, y - 13, x + 3, y + h, '#285347', 2.3);
      for (let j = 0; j < 3; j++) {
        dab(ctx, x + 4, y + h * (.22 + .35 * j), 4, 10, j % 2 ? '#769449' : '#35653e', (j - 1) * .55);
      }
    }
    for (let i = 0; i < 6; i++) {
      dab(ctx, 45 + i * 12, 175 + Math.sin(i) * 4, 7, 18, i % 2 ? '#49754c' : '#86a64d', (i - 2) * .53);
      dab(ctx, i * 10, 60, 7, 13, i % 2 ? '#457349' : '#72984f', -.86);
    }
    ctx.restore();
  }
  // Glazed bell with a bright rim and the actual color of the last ring.
  arcStroke(ctx, 0, 61, 0, 70, 0, 96, wood, 5);
  ctx.lineWidth = 3; ctx.strokeStyle = wood;
  dab(ctx, 0, 95, 9, 8, gold); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-31, 145);
  ctx.bezierCurveTo(-17, 128, -31, 97, 0, 97);
  ctx.bezierCurveTo(31, 97, 17, 128, 31, 145); ctx.closePath();
  ctx.fillStyle = PIGMENTS[garden.bell].color; ctx.fill(); ctx.stroke();
  dab(ctx, 13, 125, 7, 18, 'rgba(31,39,53,.25)', -.17);
  dab(ctx, -13, 117, 4, 10, 'rgba(255,250,208,.67)', .29);
  dab(ctx, 0, 145, 34, 8, gold); ctx.stroke();
  dab(ctx, 0, 148, 28, 5, wood);
  dab(ctx, 0, 154, 8, 9, gold); ctx.stroke();
  dab(ctx, -3, 151, 2.5, 2, '#fff9cf');
  for (let i = 0; i < garden.flowers.length; i++) {
    const [x, y] = ARCH_BLOOMS[i >> 1];
    ctx.save(); ctx.translate(i % 2 ? x : -x, y); ctx.rotate(i * .67);
    for (let j = 0; j < 5; j++) {
      ctx.rotate(TAU / 5);
      dab(ctx, 0, -8, 6.4, 8.4, garden.flowers[i]);
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff3cd'; ctx.stroke();
      dab(ctx, -2, -11, 1.5, 3, 'rgba(255,250,229,.58)', .38);
    }
    dab(ctx, 0, 0, 5.2, 5.2, wood);
    dab(ctx, 0, -.6, 4, 4, gold);
    dab(ctx, -1, -2, 1.6, 1.6, '#fff9c8');
    ctx.restore();
  }
  ctx.restore();
}

// Each print uses its own fixed light. The exact same drawing is shared by
// the book, title exhibit, and full-resolution PNG.
function drawPostcardMarsh(ctx, page) {
  const night = page.biome !== 'swamp', seed = page.seed % 997;
  const wash = ctx.createLinearGradient(0, 24, 0, 506);
  wash.addColorStop(0, night ? '#293959' : '#78b5b6');
  wash.addColorStop(.24, night ? '#8677a1' : '#ffe4af');
  wash.addColorStop(.32, night ? '#e2a595' : '#ffc68b');
  wash.addColorStop(.34, night ? '#9c87a0' : '#e4cd98');
  wash.addColorStop(.68, night ? '#445e86' : '#71b1af');
  wash.addColorStop(1, night ? '#1f445d' : '#30696b');
  ctx.fillStyle = wash; ctx.fillRect(24, 24, 952, 482);
  const sun = 355 + seed % 220;
  for (let i = 0; i < 27; i++) {
    const x = (i * 193 + seed) % 1000, y = 29 + i * 37 % 128;
    dab(ctx, x, y, 28 + i * 41 % 119, 2 + i % 7, i % 3 ? 'rgba(255,238,185,.16)' : 'rgba(83,117,133,.12)', -.03);
    if (night) dab(ctx, x, y, 1.5, 1.5, '#fff6d3');
  }
  for (let i = 3; i > 0; i--) dab(ctx, sun, 122, 35 + i * 20, 35 + i * 15, 'rgba(255,231,154,.18)');
  dab(ctx, sun, 122, 35, 35, night ? '#fff5dc' : '#fffcd6');
  // Distant trees dissolve into two low banks. Leave the middle open to light.
  for (let d = 0; d < 2; d++) {
    const shore = d ? (night ? '#324965' : '#537f75') : (night ? '#686487' : '#94a987');
    ctx.globalAlpha = .82;
    for (let i = 0; i < 32; i++) {
      const x = i * 32 + 10 * Math.sin(i + seed);
      const height = 8 + Math.abs(x - sun) * (.12 + .08 * Math.sin(i * 7 + seed + d));
      const y = 180 + 20 * d;
      if (d && Math.abs(x - sun) < 110) continue;
      dab(ctx, x, y - height * .39, 32, height * .62, shore, Math.sin(i) * .21);
      dab(ctx, x + 6, y, 47, height * .32, shore);
    }
  }
  ctx.globalAlpha = 1;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const x = sun + 94 + i * 46, y = 92 - Math.sin(i * 1.6) * 14 - i * 4;
    const wing = 12 + 4 * Math.cos(i);
    for (const d of [-1, 1]) arcStroke(ctx, x, y, x + d * wing * .37, y - 10, x + d * wing, y - 6, night ? '#ded6bf' : '#4a6d68', 2.4);
  }
  for (let i = 0; i < 84; i++) {
    const x = (i * 149 + seed) % 1000, y = 188 + i * 47 % 302;
    dab(ctx, x, y, 10 + i * 17 % 57, .8 + i % 4, i % 2 ? 'rgba(255,250,209,.18)' : 'rgba(33,73,84,.15)', Math.sin(i) * .045);
    if (i < 18) dab(ctx, sun + Math.sin(i * 5) * i, 182 + i * 7, 9 + i * 23 % 36, 1.4 + i % 3, 'rgba(255,246,187,.63)');
  }
  if (page.clearing) {
    drawClearingArch(ctx, page.clearing);
    return;
  }
  // The edge of a willow hangs just inside the page.
  const leaf = night ? '#273950' : '#305855';
  arcStroke(ctx, 18, 126, 89, 29, 328, 15, leaf, 20);
  for (let i = 0; i < 13; i++) {
    // Place each stem on the same quadratic as the bough.
    const t = (i + 1) / 14, s = 1 - t;
    const x = 18 * s*s + 178 * s*t + 328 * t*t, y = 126 * s*s + 58 * s*t + 15 * t*t;
    const h = (166 - i * 10) * (.75 + .24 * Math.cos(i * 4 + seed));
    arcStroke(ctx, x, y, x + 19, y + h * .6, x - 6, y + h, leaf, 1.7);
    for (let j = 0; j < 5; j++) {
      const side = j % 2 ? -1 : 1;
      const u = (j + .65) / 5;
      dab(ctx, x + side * 5 + 38 * u * (1 - u) - 6 * u*u, y + h * u, 4.3, 14,
        j % 3 ? leaf : night ? '#536273' : '#65845a', -.48 * side);
    }
  }
}

function drawPostcardBank(ctx, page) {
  const night = page.biome !== 'swamp';
  for (const side of [-1, 1]) {
    ctx.save(); ctx.translate(side < 0 ? 22 : 978, 505); ctx.scale(-side, 1);
    dab(ctx, 66, 7, 205, 49, night ? '#294956' : '#406f55', .13);
    for (let i = 0; i < 10; i++) {
      const x = 22 + 14 * i, y = -64 + i * 5, h = (230 - i * 18) * (.76 + .23 * Math.sin(i * 5 + side));
      const tip = x + 24 * Math.cos(i * 7 + side);
      const ink = i % 2 ? '#203f40' : night ? '#386065' : '#537748';
      arcStroke(ctx, x, y, x - 6, y - h * .57, tip, y - h, ink, 3.6);
      if (i % 3 === 0) {
        dab(ctx, tip, y - h, 6.5, 23, i % 2 ? '#a66636' : '#854e36', (tip - x) / h);
        dab(ctx, tip - 2, y - h - 5, 1.8, 12, '#f3bd69', (tip - x) / h);
      }
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(x, y + 20);
        ctx.quadraticCurveTo(x + d * 14, y - h * .6, x + d * 43, y - h * .7);
        ctx.quadraticCurveTo(x + d * 22, y - h * .43, x + d * 8, y + 20);
        ctx.fillStyle = ink; ctx.fill();
      }
    }
    for (let i = 0; i < 15; i++) {
      const x = 40 + i * 12, y = -39 + Math.sin(i * 7) * 17;
      dab(ctx, x, y, 29, 9, i % 2 ? '#487555' : '#84a75d', -.26);
      dab(ctx, x - 10, y - 3, 11, 1.7, 'rgba(249,240,150,.5)', -.28);
    }
    ctx.restore();
  }
  // Use the same parts as the live garden. No motion, marks or world state
  // are needed to preserve which petals and caps the player colored.
  for (const kind of ['lily', 'mushrooms']) {
    const flower = kind === 'lily', colors = flower ? page.petals : page.caps;
    if (!colors) continue;
    const parts = repaintParts(kind);
    parts.forEach((p, i) => { p.pigment = colors[i]; });
    ctx.save(); ctx.translate(flower ? 149 : 828, 406); ctx.scale(2, 2);
    const prop = { kind, parts, x: 0, y: 0, seed: flower ? 0 : 1.73, pulse: 0,
      pigment: colors.find(c => c !== 'dry'), brushA: 0, marks: [] };
    drawRepaintProp(ctx, prop, 1);
    if (flower) printSwallowtail(ctx, prop);
    else drawGardenSnail(ctx, colors, -66, 25, 1.12);
    ctx.restore();
  }
}

// Center short trips in the same field as long expeditions. Protect the
// study above the brushwork, keeping the real stroke positions and colors.
function drawPostcardStrokes(ctx, points, studied) {
  let minX = 1000, maxX = 0, minY = 1000, maxY = 0;
  for (const p of points) {
    minX = Math.min(minX, p[0], p[2]); maxX = Math.max(maxX, p[0], p[2]);
    minY = Math.min(minY, p[1], p[3]); maxY = Math.max(maxY, p[1], p[3]);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const sx = 490 / Math.max(82, maxX - minX), sy = (studied ? 78 : 172) / Math.max(62, maxY - minY);
  const y = studied ? 433 : 368;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], x0 = 500 + (p[0] - cx) * sx, y0 = y + (p[1] - cy) * sy;
    const x1 = 500 + (p[2] - cx) * sx, y1 = y + (p[3] - cy) * sy;
    const ink = PIGMENTS[PIGMENT_ORDER[p[4]]], size = p[5] * (points.length > 60 ? .55 : 1);
    const a = Math.atan2(y1 - y0, x1 - x0), dx = Math.sin(a) * size, dy = -Math.cos(a) * size;
    const bend = .75 * Math.sin(i * 2.4);
    const mx = (x0 + x1) / 2 + dx * bend, my = (y0 + y1) / 2 + dy * bend;
    // Begin with the loaded brush and lift to a point. The lighter edge
    // and a few flecks of pigment keep repeated coats visible in the wash.
    ctx.globalAlpha = .62;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx + dx * 1.35, my + dy * 1.35, x1, y1);
    ctx.quadraticCurveTo(mx - dx, my - dy, x0, y0);
    ctx.fillStyle = ink.color; ctx.fill();
    ctx.globalAlpha = .37;
    arcStroke(ctx, x0, y0, mx + dx * 1.4, my + dy * 1.4, x1, y1, ink.light, size * .39);
    dab(ctx, x0, y0, size * .47, size * .31, ink.color, a);
    dab(ctx, x1 + Math.sin(i) * size, y1 + Math.cos(i) * size, size * .34, size * .22, ink.light, i);
  }
  ctx.globalAlpha = 1;
}

export function drawPostcard(ctx, page, x, y, w, h, signed = false, bordered = false, stamped = false) {
  ctx.save(); ctx.translate(x, y); ctx.scale(w / 1000, h / 600);
  ctx.fillStyle = '#efe4cb'; ctx.fillRect(0, 0, 1000, 600);
  if (bordered) {
    // Q3: the reeds border — a woven double frame + corner knots, cosmetic
    // only. Drawn first so the card content sits inside it.
    ctx.strokeStyle = '#2f6a4f'; ctx.lineWidth = 3; ctx.strokeRect(12, 12, 976, 576);
    ctx.strokeStyle = '#527552'; ctx.lineWidth = 1.5; ctx.strokeRect(18, 18, 964, 564);
    ctx.fillStyle = '#2f6a4f';
    for (const [cx, cy] of [[12, 12], [988, 12], [12, 588], [988, 588]]) {
      ctx.beginPath(); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 7, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx - 7, cy); ctx.closePath(); ctx.fill();
    }
  }
  ctx.save(); ctx.beginPath(); ctx.rect(24, 24, 952, 482); ctx.clip();
  drawPostcardMarsh(ctx, page);
  const memories = FIELD_STUDIES.filter(s => page.studies.includes(s.id));
  drawPostcardStrokes(ctx, page.strokes, memories.length > 0);
  memories.forEach((s, i) => {
    ctx.save(); ctx.translate((i + 1) * 1000 / (memories.length + 1), 278 + Math.sin(i * 2) * 19);
    const scale = memories.length === 1 ? 1.53 : Math.min(1.12, 3.2 / (memories.length + 1));
    ctx.scale(scale, scale);
    drawLivingStudy(ctx, { ...s, step: 3, bloom: 0 }, (page.seed % 50) / 10);
    if (s.id === 'echo-pool' && page.newt) {
      ctx.save(); ctx.translate(-52, 38); drawNewt(ctx); ctx.restore();
    }
    if (s.id === 'rain-choir') {
      ctx.save(); ctx.translate(46, 36); ctx.scale(1.42, 1.42);
      drawFroglet(ctx, PIGMENTS.blue);
      ctx.restore();
    }
    if (s.id === 'first-light' && page.koi?.length) {
      drawKoi(ctx, { x: 26, y: 12, angle: -.28, age: 1.25, colors: page.koi });
    }
    ctx.restore();
  });
  if (page.koi?.length && !page.studies.includes('first-light')) {
    ctx.save(); ctx.translate(page.newt && memories.length === 1 ? 555 : 470, memories.length ? 356 : 261); ctx.scale(2.35, 2.35);
    drawKoi(ctx, { x: 0, y: 0, angle: -.25, age: 1.25, colors: page.koi });
    ctx.restore();
  }
  if (page.owl) {
    ctx.save(); ctx.translate(744, 144); ctx.rotate(.16); ctx.scale(1.82, 1.82);
    drawOwl(ctx, page.owl, .78);
    ctx.restore();
  }
  drawPostcardBank(ctx, page);
  ctx.restore();
  ctx.strokeStyle = '#766047'; ctx.lineWidth = 3; ctx.strokeRect(24, 24, 952, 482);
  if (stamped) {
    // Q5: the crossing's STAMP — a perforated postage stamp in the card's
    // top-right corner: the leafy arch (the safe crossing) over a water line,
    // with 'CROSSING' beneath. Cosmetic only; drawn after the frame so it
    // sits crisp on the card. Bounded: 2 arcs + 3 leaves + 1 line + text.
    ctx.save(); ctx.translate(852, 34);
    ctx.fillStyle = '#f6efdb'; ctx.fillRect(0, 0, 100, 118);
    ctx.strokeStyle = '#8a6f4d'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    ctx.strokeRect(4, 4, 92, 110); ctx.setLineDash([]);
    ctx.strokeStyle = '#4a6d43'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(16, 62); ctx.quadraticCurveTo(38, 26, 50, 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(84, 62); ctx.quadraticCurveTo(62, 26, 50, 24); ctx.stroke();
    ctx.fillStyle = '#5b8952';
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.55;
      ctx.beginPath(); ctx.ellipse(50 + Math.cos(a) * 20, 38 + Math.sin(a) * 15, 8, 3.6, a + 0.5, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = '#468caa'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(24, 74); ctx.quadraticCurveTo(50, 81, 76, 74); ctx.stroke();
    ctx.font = uiFont(13, { weight: 700 }); ctx.fillStyle = '#6b5a3e'; ctx.textAlign = 'center';
    ctx.fillText('CROSSING', 50, 97);
    ctx.restore();
  }
  ctx.font = uiFont(25, { italic: true }); ctx.fillStyle = '#364d43'; ctx.textAlign = 'center'; ctx.fillText(page.title, 500, 545, 920);
  centerText(ctx, `${page.strokes.length} remembered ${page.strokes.length === 1 ? 'stroke' : 'strokes'} · ${page.studies.length} living ${page.studies.length === 1 ? 'study' : 'studies'} · ${page.result === 'unfinished' ? 'in progress' : page.result}`, 500, 574, uiFont(14), '#645e50');
  ctx.textAlign = 'right'; ctx.font = uiFont(16, { italic: true }); ctx.fillStyle = signed ? '#a87825' : '#53654b';
  ctx.fillText(signed ? '✦ Frogue' : 'Frogue', 960, 574);
  ctx.restore();
}

export function drawSketchbook(g, ctx) {
  const b = bookLayout(g), pages = g.save.sketchbook || [], page = pages[g._bookIndex];
  ctx.fillStyle = 'rgba(20,31,28,0.88)'; ctx.fillRect(0, 0, g.cw, g.ch);
  const c = paperPanel(ctx, b.x, b.y, b.w, b.h, { seed: 91 });
  centerText(c, 'The Field Sketchbook', g.cw / 2, b.y + 48, uiFont(31, { weight: 700 }), '#304b45');
  centerText(c, 'A painting only you could make.', g.cw / 2, b.y + 70, uiFont(16, { italic: true }), '#61705e');
  c.textAlign = 'left'; c.fillStyle = '#304b45'; c.font = uiFont(18, { weight: 700 }); c.fillText('Living studies', b.x + 34, b.y + 144);
  FIELD_STUDIES.forEach((s, i) => {
    const done = (g.save.studio?.completed || []).includes(s.id);
    const gap = FIELD_STUDIES.length > 3 ? 33 : 38;   // Q3: five rows fit the panel
    c.fillStyle = done ? '#3f7551' : '#7b796a'; c.font = uiFont(16); c.fillText((done ? '✓ ' : '○ ') + s.name, b.x + 34, b.y + 183 + i * gap);
  });
  c.font = uiFont(14); c.fillStyle = '#665f50';
  const lines = (g.save.studio?.completed.length || 0) > 0
    ? ['Brush-hop learned', 'Hold paint + Space.', 'Red burns pursuers.', 'Blue interrupts flies.', 'Green roots ground bugs.']
    : ['Find First Light near', 'the start of the swamp.', 'Paint its three circles', 'to learn the brush-hop.'];
  lines.forEach((line, i) => c.fillText(line, b.x + 34, b.y + 350 + i * 25));
  const pinned = !!page && (g.save.sketchPins || []).includes(page.id);
  if (page) {
    drawPostcard(c, page, b.x + 270, b.y + 125, 760, 456, studyRewardEarned(g.save.studio?.completed || [], 'swamp'), studyRewardEarned(g.save.studio?.completed || [], 'reeds'), !!(g.save.flags && g.save.flags.crossingPainted));
    // Q6: a pinned page gets a little brass pin stuck into the postcard's
    // top-left corner + a word in the caption — unmistakable that this page
    // will never age out of the book.
    if (pinned) {
      c.save(); c.translate(b.x + 292, b.y + 112);
      c.strokeStyle = '#a87825'; c.lineWidth = 2.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-7, 9); c.lineTo(2, -5); c.stroke();       // pin body
      c.beginPath(); c.arc(3.5, -8, 4.5, 0, TAU); c.stroke();           // pin head
      c.fillStyle = '#a87825';
      c.beginPath(); c.arc(-7, 9, 2.4, 0, TAU); c.fill();               // where it's stuck
      c.restore();
    }
    centerText(c, `Page ${g._bookIndex + 1} / ${pages.length} · latest eight expeditions kept` + (pinned ? ' · PINNED' : ''), b.x + 650, b.y + 595, uiFont(12), '#665f50');
  } else {
    centerText(c, 'Your first page is still waiting.', b.x + 660, b.y + 300, uiFont(25, { italic: true }), '#53654b');
    centerText(c, 'Paint a field study or finish an expedition to keep your strokes.', b.x + 660, b.y + 338, uiFont(15), '#665f50');
  }
  const bookBtns = [['prev', '← Previous'], ['next', 'Next →'], ['export', 'Save postcard · PNG'], ['close', 'Close · J / Esc']];
  if (page) bookBtns.push(['pin', pinned ? 'Unpin page · X' : 'Pin page · X']);   // Q6
  if (page) bookBtns.push(['rename', 'Name page'], ['exhibit', g.save.sketchExhibit === page.id ? 'Remove from title screen' : pinned ? 'Exhibit on title screen' : 'Exhibit · pin page first']);
  for (const [key, label] of bookBtns) {
    const r = b[key], disabled = key !== 'close' && (!page || (key === 'exhibit' && !pinned) || (key === 'prev' && g._bookIndex === 0) || (key === 'next' && g._bookIndex >= pages.length - 1));
    uiButton(ctx, r.x, r.y, r.w, r.h, label, g._mouseIn(r.x, r.y, r.w, r.h), disabled, { seed: 92, size: 14 });
  }
  paperEnd(ctx);
  if (g._bookEditor) {
    ctx.fillStyle = 'rgba(20,31,28,0.92)'; ctx.fillRect(0, 0, g.cw, g.ch);
    centerText(ctx, 'Name this postcard · 48 characters', g.cw / 2, g.ch / 2 - 70, uiFont(25), '#f6efdb');
    centerText(ctx, 'Enter saves · Esc cancels · keyboard / on-screen keyboard to type', g.cw / 2, g.ch / 2 + 15, uiFont(15), '#f6efdb');
    for (const [key, label] of [['confirm', 'Save title'], ['cancel', 'Cancel']]) {
      const r = b[key]; uiButton(ctx, r.x, r.y, r.w, r.h, label, g._mouseIn(r.x, r.y, r.w, r.h), false, { size: 18 });
    }
    const r = g.canvas.getBoundingClientRect(), input = g._bookEditor.input;
    Object.assign(input.style, { left: `${r.left + (g.cw / 2 - 260) * r.width / g.cw}px`, top: `${r.top + (g.ch / 2 - 45) * r.height / g.ch}px`, width: `${520 * r.width / g.cw}px`, height: `${42 * r.height / g.ch}px`, fontSize: `${24 * r.width / g.cw}px` });
  }
}

export function editPostcardTitle(g) {
  const page = g.save.sketchbook?.[g._bookIndex];
  if (!page || g._bookEditor) return;
  const input = document.createElement('input'); input.type = 'text'; input.value = page.title;
  input.maxLength = 96; input.setAttribute('aria-label', 'Postcard title');
  input.style.cssText = 'position:fixed;z-index:10;box-sizing:border-box;background:#f6efdb;color:#304b45;border:2px solid #a87825;border-radius:4px;padding:4px;';
  g.input.reset(); g.input._textOwner = true;
  g._bookEditor = { id: page.id, input };
  input.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); finishPostcardTitle(g, e.key === 'Enter'); }
    e.stopPropagation();
  });
  const boundDraft = () => { input.value = Array.from(input.value).slice(0, 48).join(''); };
  input.addEventListener('input', e => { if (!e.isComposing) boundDraft(); });
  input.addEventListener('compositionend', boundDraft);
  input.addEventListener('keyup', e => e.stopPropagation());
  document.body.appendChild(input); input.focus(); input.select();
}
export function finishPostcardTitle(g, confirm = false) {
  const editor = g._bookEditor;
  if (!editor) return;
  if (confirm && renameSketchPage(g.save, editor.id, editor.input.value)) SaveSys.save(g.save);
  editor.input.remove(); g._bookEditor = null; g.input._textOwner = false; g.input.reset();
}

export function exportPostcard(g) {
  const page = g.save.sketchbook?.[g._bookIndex];
  if (!page) return;
  const canvas = document.createElement('canvas'); canvas.width = 1600; canvas.height = 960;
  drawPostcard(canvas.getContext('2d'), page, 0, 0, 1600, 960, studyRewardEarned(g.save.studio?.completed || [], 'swamp'), studyRewardEarned(g.save.studio?.completed || [], 'reeds'), !!(g.save.flags && g.save.flags.crossingPainted));
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `frogue-${page.seed}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
