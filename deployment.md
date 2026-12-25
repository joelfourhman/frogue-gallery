# Frogue Gallery deployment

Owner authorized publication on **2026-11-14**, then selected a **public GitHub
repository with Cloudflare hosting**. This supersedes the earlier Direct Upload
plan (preserved in Git history). The game is live at https://frogue-gallery.pages.dev.
Owner subsequently purchased frogue.gallery and authorized connecting it. Public
DNS and HTTPS are active. Use the Pages link for fully verified releases while
the custom domain's cache and script policy differences remain.

## Architecture and cost

Source: https://github.com/joelfourhman/frogue-gallery (public, joelfourhman).
Cloudflare Pages builds the repository and serves only `dist/frogue-gallery`.
Hosting: Pages Free, assigned HTTPS pages.dev hostname, $0 recurring.
Static requests remain free and unlimited per documentation checked 2026-11-14.
No Functions, Workers, database, analytics or remote game API.
[Pricing](https://developers.cloudflare.com/pages/functions/pricing/).

The game works while the owner's PC is off. The Windows launcher remains a
local/LAN tool. No router, firewall, tunnel or home-network exposure is needed.
Saves remain browser-local and origin-specific; this is single-player.

## Build and deployment settings

| Setting | Value |
| --- | --- |
| Repository | joelfourhman/frogue-gallery |
| Production branch | main |
| Framework preset | None |
| Root directory | Repository root |
| Build command | `node scripts/cloudflare-build.mjs` |
| Output directory | `dist/frogue-gallery` |
| Node | 22 or newer; record actual provider version |
| Git deployments | main publishes production; other enabled branches produce public previews |
| Domain | frogue.gallery active; pages.dev is the verified release address |

The build command runs the full smoke suite before building; failure blocks
deployment. Full pacing/browser gates run locally before pushing a release.
No npm installation is required. The builder normalizes text line endings so
Windows and Linux produce identical bytes.
[Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/),
[build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/).

The owner handles sign-in, MFA and GitHub app consent. Limit Cloudflare's
repository grant to this project. Never store credentials in source, logs or
output. Review paid changes separately.

## Security and artifact boundary

- External src/boot.js permits a script policy without inline/eval exceptions.
  window.__game remains available only on exact loopback hostnames.
- deploy/_headers sets CSP, nosniff, no-referrer, DENY framing, restricted camera,
  microphone/geolocation, and Cache-Control: no-cache. Scripts use only self;
  network connections are disabled. Existing inline CSS and local blob/data
  images remain allowed for UI and PNG export.
- deploy/404.html prevents the host's default SPA fallback for unknown paths.
- scripts/artifact.mjs defines the exact 29-file allowlist, rejects unexpected
  files and symlinks, checks sizes/hashes and ZIP hash, and scans common credential
  formats. Docs, tests, logs, launchers and manifests are excluded from hosting.
  Pattern scanning is not proof that every possible secret is absent.
- Art is procedural and the music is original synthesized composition. No external
  recordings, fonts or images were added. This is not a legal audit.

[Header configuration](https://developers.cloudflare.com/pages/configuration/headers/),
[404 behavior](https://developers.cloudflare.com/pages/configuration/serving-pages/).

## Release workflow

1. Read AGENTS.md and PROJECT_STATE.md; preserve unrelated work.
2. Run `node scripts/check.mjs --browser`. All **20 gates** must pass: smoke,
   campaign, seven retained pacing bands, balance, audio/UI, packaging,
   source/dist journeys, public-mode UI, 40 frames and performance.
3. Update project state, commit, and run postcommit smoke.
4. Build with `node scripts/build.mjs`; verify with
   `node scripts/artifact.mjs dist`. Stop on any nonzero exit.
5. With a clean working tree, copy the generated folder, ZIP and manifest into a
   new `.cache/releases/<full-git-sha>/` directory. Do not overwrite an existing
   frozen release. Verify with `node scripts/artifact.mjs <release-directory>`.
   Keep it unchanged. GitHub backs up source; a second artifact backup location
   requires owner selection.
6. For subsequent releases, push a codex/ branch and test its public Cloudflare
   preview before merging to main. The first Git deployment builds the selected
   production branch after local release gates pass.
7. Wait for Cloudflare and record its exact URL, deployment ID and Git SHA.
   Compare hosted assets with the frozen manifest. _headers is provider
   configuration, not a served asset: verify actual response headers.
8. Run `node tests/hosted.mjs https://ACTUAL-PROVIDER-URL` in Chrome and Edge.
   It uses isolated profiles, normal input and browser APIs, never the game-control
   handle. Checks cover HTTPS redirect, MIME/security/cache headers, 404 exposure,
   audio startup, mute/volume, native clipboard save export/import, mouse capture,
   unsupported-capture fallback, postcard PNG and saved artwork after reload.
   It rejects runtime third-party requests and unexpected uploads. Source/dist
   journeys additionally verify creative prop painting, edge reversal and combat.
9. Verify fresh and returning browsers. Obtain an independent external/cellular
   check if unavailable through tools. Record unavailable browser checks honestly.
10. Update this record and PROJECT_STATE.md, commit/push docs, and wait for that
    deployment too. Confirm identical runtime hashes for documentation-only changes.

Logs: .cache/checks/. Public-mode evidence: tests/.out/hosted/.
`node scripts/preview.mjs` serves the packaged policy on a free loopback port.
Normal dev/launcher caching is unchanged.

## Save transfer and recovery

Old local/LAN game → Options → Export. Keep the copied JSON as a backup.
New HTTPS game → Options → paste into save field → Import.
Import replaces that browser's saved artwork/progress; export its existing save
first if needed. Settings are separate. Active runs do not resume after reload.
A custom domain is another origin. Clearing browser site data removes local saves.

Local edits publish only after a push. Main pushes trigger production builds.
For an incident: Cloudflare → project → Deployments → previous successful
production → Rollback; then verify the canonical URL. Previews cannot be rollback
targets. First release has no previous production; retain its frozen artifact.
Rollback restores code, not localStorage. Keep save schema 12 unless a separately
tested migration is approved.
[Rollback](https://developers.cloudflare.com/pages/configuration/rollbacks/).

## Execution record

2026-12-25 — The custom domain served a stale logic.js alongside the new
game.js. The packaged HTML and all imports now include the same ?v= revision.
For hosted checks use the script URLs requested by the page. Compare their
bodies to the manifest and verify the revision matches across the whole graph.
The custom domain may cache versioned scripts for four hours and insert a
Cloudflare beacon. The game policy still blocks this third-party script.
Use the unmodified Pages host for the strict header and HTML hash checks.


Latest runtime release (2026-11-14): green hit-healing fix
72c29a3cb53e513b43533cf5cd6aa9f4f92c0b2b. All 20 local gates and postcommit smoke
passed. Preview f9bed17c-9b3e-4ef0-971b-1a4a38810b4d passed Chrome hosted checks
and asset hashes before merging to main. Production
fedd792d-4e50-4170-a82c-14bb95ced027 passes Chrome 157 / Edge 157 hosted probes;
all 26 served assets match the frozen release under .cache/releases/72c29a3cb53e513b43533cf5cd6aa9f4f92c0b2b/.
ZIP SHA-256: e99454e306345c5f1c4a55bfa139d7182a7796cb87a4d1ddc88e55a093ede2a5.
Cloudflare reports frogue.gallery Active; local DNS still returns ENOENT, so
custom-domain browser verification is pending. The following table records the
initial launch and its recovery target.

| Item | Result |
| --- | --- |
| Authorization | 2026-11-14: execute plan; public GitHub + Cloudflare selected |
| Repository | https://github.com/joelfourhman/frogue-gallery |
| Cloudflare account | Owner's signed-in personal account |
| Plan / spending | Hosting Free ($0); owner separately purchased the domain |
| Canonical URL | https://frogue-gallery.pages.dev |
| First successful production | 2a41a360-1607-41b4-9678-0e67f77fc76e, 2026-11-14 |
| Runtime release commit | 6ecff4b33b5ae8eebccadebbe636158cd0b6cdf5 |
| ZIP SHA-256 | 4cbbeeb2512b916748dd4e9e15acb9846cb955c00dc5f1d36c24deead7878848 |
| Local Node | 24.22.1; Wrangler not used (Git integration) |
| Browser checks | Local and live Chrome 157.0.8103.52 / Edge 157.0.4341.46 probes passed |
| Local gates | All 20 passed; .cache/checks/report.json |
| Backup | .cache/releases/6ecff4b33b5ae8eebccadebbe636158cd0b6cdf5/; full source/history on GitHub |
| Rollback target for subsequent releases | Initial production 2a41a360-1607-41b4-9678-0e67f77fc76e |
| Hosted headers / save / PNG / capture | Passed in Chrome and Edge; 26 served asset hashes match frozen release |
| External-network check | Owner replied "lgtm" to external/cellular load request |
| Secret-pattern review | 1,149 historical Git blobs scanned; no common credential matches |
| Custom domain | Owner purchased frogue.gallery, Active through 2027-11-14; approved $22.20 + tax. Renewal quote $22.20/year; saved auto-renew ON for 2027-10-15 |
| Limits | Firefox unavailable locally; mobile/touch not tested; no cloud saves |

Cloudflare's free WHOIS redaction hides name/email/street address but retains
state/province and country. GoDaddy includes proxy privacy for eligible domains,
with all contact info hidden in its On setting. Both still collect real registrant
details privately. Owner asked about this difference before completing payment.
[Cloudflare redaction](https://developers.cloudflare.com/registrar/account-options/whois-redaction/),
[GoDaddy privacy](https://www.godaddy.com/help/what-is-domain-privacy-41145).

Added frogue.gallery in Pages → Custom domains and confirmed its proposed proxied
apex CNAME to frogue-gallery.pages.dev, TTL Auto. Cloudflare authoritative DNS
answers; public DNS and certificate activation are pending. Wait for Active,
then run hosted UI and hash verification on https://frogue.gallery. Leave
pages.dev available for origin-specific save exports. Update the canonical URL
only after successful verification. The owner completed checkout with auto-renew
ON; this differs from the prepared checkout and was preserved.
