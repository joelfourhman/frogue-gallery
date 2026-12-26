# Frogue Gallery · Code and gameplay review

Reviewed December 25, 2026, starting from `ffd8db9`.

**The brush is the strongest part of the game.** A player can use the same
gesture to freeze a mosquito, add a stripe to a mushroom or finish a painting
worth keeping. The biggest problems arose when what the player saw disagreed
with what the simulation counted. This pass concentrated on that mismatch.

## Findings and fixes

| Priority | What happened | What changed | Regression coverage |
|---|---|---|---|
| High | Holding paint damaged guardians every frame, even while the brush was on cooldown. A 120 Hz display could deal four times the damage of a 30 Hz display. | Only accepted strokes in reach count. Aim uses the current camera. Swipes follow the brush arc and charged splashes cover a circle. | [Guardian paint](../tests/guardian-paint.mjs) checks five red strokes, 55 damage and 75 hue in one second at 30, 60, 120 and 144 Hz. |
| High | Strikes landed outside visible warnings. Several could kill a full-health frog in one hit on Normal. | The herons commit to a target when the warning appears. Reeds rings show the actual strike radius above the darkness. Normal leaves room to recover. | [Heron warning tests](../tests/heron-warnings.mjs) check one pixel inside and outside the marker, movement during windup and interrupted attacks. |
| High | The Umbral Wyrm could strike from two positions but only one head accepted paint. An empty lantern could hide the way back into the fight. | Both open mouths share one health bar. The crossed flame signals the need for lantern light. Two fixed refill stones stay visible, and the camera keeps the frog in frame. | [Guardian tests](../tests/guardian-paint.mjs) check darkness, both heads, refill sounds and the final color reveal. |
| High | The Painted Heron stood inside A Borrowed Sky and could attack in the next arena. Storm Surge restarted every 16–18 seconds. | The bird now waits on the lower bank. Leaving cancels its attack and retains damage already dealt. Each region gets one storm. | Guardian tests and [smoke stage 74](../tests/smoke.mjs) cover retreat, re-entry, storm expiry and region reset. |
| Medium | Menu actions could turn into a splash or hop on resume. Idle motion stretched at high refresh rates. | Menus clear queued actions. Held controller buttons require a new press. Idle motion stays bounded. | [Input tests](../tests/controls.mjs) cover simulated controller input, keyboard priority and animation at 30–240 Hz. |
| Medium | Some settings labels and lesson buttons were clipped. First-time Reeds players could miss the lantern guide, which incorrectly said wisps ignored blue. | A single Sketchbook entry, aligned Options labels and a centered Field Guide now fit the playfield. The guide names the current guardian and explains the blue splash. | [Menu tests](../tests/swamp-story.mjs), smoke stages 29 and 85, plus the title, Options and both guide captures. |

## What changed for painters

The cover introduces the frog and its home before the first encounter.
The five studies now build distinct images in stages and carry those images
into postcards. Each color left on a garden object grows matching flowers.
Erasing the last trace of that color removes its flowers. Finishing a group
of four sends up butterflies in the player's palette. The final strike
brings daylight and lilies back to the water before the recap.

## Tuning and evidence

The health retune compensates for the change from damage per frame to damage
per brushstroke. A charged splash contributes two strokes of color. Moss still
deals one damage and heals once. The simulation below uses invulnerability,
ideal positioning and full lantern fuel. It excludes travel, exploration and
time spent choosing rewards.

| Guardian | Before | After |
|---|---:|---:|
| Great Gray Heron | 42.2 s | 38.6 s |
| Silt Wyrm | 99.8 s | 83.8 s |
| Hollow Warden | 94.7 s | 77.4 s |
| Umbral Wyrm | 108.3 s | 91.0 s |
| **Four fights** | **345.0 s** | **290.9 s** |

The campaign clock and individual times round independently. All seven pacing
probes stayed within their existing bands. Balance telemetry flagged no
imbalances before or after. Reproduce with `node scripts/check.mjs --browser`.
The [campaign simulation](../tests/campaignpace.mjs) documents the bot's
assumptions. [Project state](../PROJECT_STATE.md) records the tuning numbers.

## First visit follow-up

In 20 seeded simulations, a stationary frog at the starting bank died in
15–27 seconds. A late walk to First Light could bring enemies close enough
to hide the painting hint even inside its shelter. All 20 survived each of
three repeat scenarios with the revised opening. Those scenarios covered
waiting at spawn, approaching the pond slowly and reading the bell for
30 seconds. Walking beyond the bank still starts the Reed Flats encounter.
The wave clock starts there, so taking extra time to paint does not raise
the initial enemy cap.

A separate scan of 500 seeds with a 16 px clearance circle found blockers
at 20 starting positions, 35 ponds and 14 bells. After keeping the first path
open, the same scan found zero in all three groups. [Opening tests](../tests/home-bank.mjs)
include a seed that previously put a rock on the first blue target. The
[bell test](../tests/bell-invite.mjs) distinguishes carrying a stroke through
the clearing from choosing to ring the bell.

## Questions for a human playtest

- Does a new player notice the three wells and discover awakening without opening the guide?
- In the last stretch of Black Reeds, can the player find a refill stone and recognize the crossed flame in time?
- Does the first garden invite a second brushstroke after a player sees the flowers change?

The browser journeys and timing probes establish behavior. They cannot
answer those questions or measure how enjoyable a full run feels.
