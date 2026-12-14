# PROJECT V-MOBILE — build plan

Build: `npm run build` → `dist/index.html` (single self-contained file; three.js r170 is vendored in `vendor/three` (MIT) and bundled).
Checks: `npm run typecheck` · `npm test` (node:test via tsx) · `npm run shots` (real WebGL screenshots in headless Chrome/SwiftShader → /tmp/shots).

## Phase 0 — scaffold, configs, tests
- [x] Configs: weapons (full arsenal), economy, timings/modes, movement, bot difficulties, maps
- [x] Pure sim: RoundStateMachine, Economy, Damage, Spread, Recoil, Charge (plant/defuse/checkpoint), Collision (BVH), NavGraph
- [x] Tests: economy, rounds, damage, spread/recoil, charge, map/nav connectivity, headless 5v5 bot match (45 passing)

## Phase 1 — engine, Foundry, controller
- [x] Fixed 60 Hz sim + render interpolation, pause on blur/Esc
- [x] Foundry (original layout: mid courtyard, A lane + catwalk, market hall to B), merged map mesh, sky shader, shadows
- [x] Spawn barriers (animated shader + colliders), site doors with wall switches (10 s), minimap from map data, callouts
- [x] Desktop pointer-lock controls; touch controls (floating joystick walk/run, drag look, fire-as-aim pad, jump, crouch, reload, ADS, weapon bar, plant/defuse hold, door, buy, scoreboard, pause)

## Phase 2 — gunplay
- [x] Full arsenal data (12 weapons + melee) with exact damage, falloff, equip/reload times
- [x] Spread (base + movement + jump + crouch/ADS + spray), deterministic recoil pattern + recovery
- [x] Hitscan with head sphere / torso + leg capsules, wall penetration tiers
- [x] Tracers, muzzle flash (+ point light on desktop), decals (instanced ring buffer of 64), impact puffs
- [x] Web Audio synth SFX (gun classes, footsteps, beeps, door rumble, detonation, UI), spatial panners, 24-voice cap

## Phase 3 — round loop
- [x] BUY → LIVE → PLANTED → END → HALFTIME → … → MATCH_END, Standard (13) and Swiftplay (5), overtime
- [x] Economy, buy menu with sell-back, shields
- [x] Charge carry/drop/pickup, plant 4 s, defuse 7 s with 3.5 s checkpoint, 45 s timer with accelerating beeps, detonation sphere
- [x] HUD (health/shield/ammo/credits/timer/score/alive), round banners (CLUTCH/ACE/FLAWLESS/THRIFTY + reason), kill feed, scoreboard, combat report

## Phase 4 — bots (first playable checkpoint)
- [x] Auto-generated multi-level nav graph + A*, door-aware
- [x] Attack plan (site pick, staging routes, entry, carrier plants, post-plant holds, charge recovery)
- [x] Defense (anchors per site + mid, retake and defuse after plant), perception (view cone + LOS + hearing)
- [x] Difficulty profiles Easy/Medium/Hard/Elite, real economy buying

## Round 2 — feel & visuals
- [x] Aiming: camera shows the full recoil offset so crosshair = next bullet; hitboxes re-fit (torso no longer covers the lower head); lower moving spread; crosshair gap maps the real error through the FOV
- [x] Raw pointer-lock input with spike filtering; 1:1 touch look (no multiplier), finger-down never jumps; Fire button aims with the same deltas; joystick dead zone + follow
- [x] Touch aim assist (slow-down near visible enemies, default on, toggle in Settings) + touch look sensitivity
- [x] Tests: crosshair ray alignment, first-shot accuracy (200/200 heads at 25 m), spray bullets follow the crosshair
- [x] Operators: helmet + visor, plated torso, shoulder pads, backpack, jointed limbs, two colourways, walk/run/crouch/shoot/death
- [x] Viewmodel: gloved hands, per-class weapon silhouettes (receiver/barrel/handguard/mag/stock/optic), mag-out reload, equip raise, ADS
- [x] Map: per-surface procedural textures, instanced barrels, sun + ambient + hemisphere lighting
- [x] UI: new menu with lobby operator, HUD (pips, bars, ammo with icon), buy grid with rendered silhouettes, icon touch buttons, 844x390 layout

## Round 3 — compact Foundry + lighting
- [x] Foundry rebuilt on an 88 × 112 m footprint (was 100 × 100 with far more open floor): 4 m chokes, offset tunnels, zig-zag catwalk, roofed hall and tunnel, mixed-height cover (1.0 / 1.4 / 2.2 m), B loading dock as the elevated B spot
- [x] Pacing measured through the nav graph and asserted in `src/test/mapscale.test.ts` (spawn→site, mid→site, rotation, site size, sightline distribution)
- [x] Lighting: warm low sun with a texel-snapped 52 m shadow box, hemisphere + cool bounce + ambient, baked vertex AO (crease + overhead occlusion), emissive light strips + 3 point lights on desktop, horizon-tinted fog, separate viewmodel light rig

## Round 4 — moment-to-moment feel
- [x] Movement: run 5.4 / walk 3.0 / crouch 2.0 m/s; counter-strafe brake (64 m/s², accuracy back in <0.1 s) vs slower key-release coast; limited air control (no speed gain); landing inaccuracy window; tagging slow (to 28% speed, recovers over 0.5 s)
- [x] Footsteps: walk/crouch silent; running steps spatialised with a linear falloff to silence at 30 m (bots hear the same 30 m)
- [x] Gunplay: perfect first bullet at rest (single-projectile weapons), rifles/SMGs keep a tight 2–3 bullet opening before the climb + sway, crouch tightens spray, run-and-gun error raised
- [x] Feedback: distinct synth headshot vs body hit sounds, headshot/wallbang icons + weapon icons in the kill feed, enemy hit flash, tracking damage-direction arcs, kill banner with an escalating 1–5 kill sting, death recap (killer, weapon, HP left, damage both ways with H/B/L), spectate killer for 3 s then teammates (click/tap cycles), cleaner combat report
- [x] Full crosshair builder with live preview (still/moving/firing), colour presets + hex, outline, centre dot, inner/outer lines, movement/firing error per line set, PVX1 import/export codes
- [x] Tests: counter-strafe timing, air/landing, tagging, first shot vs spray pattern, crosshair code round trip

## Not done (scope cut for this run)
- [ ] Phase 6: Terrace, Oasis Relay, Spire, Sanctum
- [ ] Phase 7: Store + Store Rotation Configurator; button layout editor
- [ ] Phase 8: skin system, skin lines, Pulse Balisong, kill banners, skin packs
- [ ] Phase 9: perf pass on throttled mobile profile; memory baseline check
- [ ] Bloom post-process (needs EffectComposer addons; skipped to keep mobile cheap)
- [ ] Inspect (Y) animation; bots using door switches; utility-AI scoring beyond the current rule-based brain
