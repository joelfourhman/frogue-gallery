import assert from 'node:assert/strict';
import { CLEARING, WEATHER_PHASES, STORM_SURGE, stormSurgeFor, weatherFor } from '../src/logic.js';

export function testWeatherFlow(Game, makeCanvas) {
  const g = new Game(makeCanvas());
  g.options.shake = false;
  g._beginExpedition();
  const rain = WEATHER_PHASES.find(w => w.id === 'rain');
  const drought = WEATHER_PHASES.find(w => w.id === 'drought');
  const announced = [];
  const banner = g.addBanner.bind(g);
  g.addBanner = (text, ...args) => {
    if (WEATHER_PHASES.some(w => w.desc === text)) announced.push(text);
    banner(text, ...args);
  };

  // Seed 2 normally schedules drought in zone zero, then rain in Reed Flats.
  g.runSeed = 2;
  g.spawnT = 999;
  assert.equal(weatherFor(g.runSeed, 0).phase, drought);
  for (const x of [g.player.x, g.studio.studies[0].x, CLEARING.x]) {
    g.player.x = x;
    g._updateExpedition(1 / 60);
    g.runT += 45;
    g._updateExpedition(1 / 60);
    assert.equal(g.weatherPending, null);
    assert.equal(g.weatherActive, null);
  }
  assert.deepEqual(announced, [], 'the starting bank stays calm even after a long wait');
  g.player.x = g.world.w * g.zones[0].x + 1;
  g._updateExpedition(1 / 60);
  assert.equal(g.weatherPending.phase, rain);
  assert(g.weatherTriggerAt > g.runT, 'time spent painting does not use up the weather delay');
  const radius = g.tuning.splashRadius;
  for (let i = 0; i < 300; i++) {
    g.runT += 0.25;
    g._updateWeather(0.25);
  }
  assert.deepEqual(announced, [rain.desc], 'one weather announcement per zone');
  assert.equal(g.weatherActive, null);
  assert.equal(g.tuning.splashRadius, radius);

  // Both orders of overlapping rain, and an unrelated buff on another field.
  for (const [phase, zoneAt, stormAt] of [[rain, 0, 10], [rain, 2, 0], [drought, 2, 0]]) {
    g._beginExpedition(false, { campaignFloor: 1 });
    g.runSeed = 2;
    g._updateExpedition(1 / 60);
    assert.equal(g.weatherPending.phase, drought, 'other regions retain their opening weather');
    g._zoneI = g.zones.length;
    g.player.x = g.world.w - 950;
    g.weatherPending = { phase, atSec: zoneAt };
    g.weatherTriggerAt = zoneAt;
    g.runT = 0;
    g.tuning.splashRadius *= 1.15; // preserve an earned Broad Brush gift
    const { splashRadius, burnDps } = g.tuning;
    for (let i = 0; i < 160; i++) {
      if (g.runT === stormAt) g.surge = { ...stormSurgeFor(42), leadIn: 0 };
      g._updateWeather(0.25);
      g._updateSurge(0.25);
      g.runT += 0.25;
      const stormFull = g.runT >= stormAt + 1 && g.runT <= stormAt + STORM_SURGE.duration - 2;
      const zoneFull = g.runT >= zoneAt + 1 && g.runT <= zoneAt + phase.duration - 2;
      assert(g.tuning.splashRadius <= splashRadius * rain.mult, 'rain never stacks with itself');
      if (stormFull || (zoneFull && phase === rain)) assert.equal(g.tuning.splashRadius, splashRadius * rain.mult);
      if (zoneFull && phase === drought) assert.equal(g.tuning.burnDps, burnDps * drought.mult);
    }
    assert.equal(g.surge, null);
    assert.equal(g.weatherActive, null);
    assert.equal(g.tuning.splashRadius, splashRadius, 'no lingering storm or loss of the gift');
    assert.equal(g.tuning.burnDps, burnDps);
  }
}
