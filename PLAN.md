# PROJECT V-MOBILE — build plan

Build: `npm run build` → `dist/index.html` (single file; `three@0.170` loaded via import map from jsDelivr).
Checks: `npm run typecheck` · `npm test` (node:test via tsx) · `npm run smoke` (headless Chrome with a stand-in three module).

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

## Not done (scope cut for this run)
- [ ] Phase 6: Terrace, Oasis Relay, Spire, Sanctum
- [ ] Phase 7: Store + Store Rotation Configurator; full crosshair builder (only colour preset now); button layout editor
- [ ] Phase 8: skin system, skin lines, Pulse Balisong, kill banners, skin packs
- [ ] Phase 9: perf pass on throttled mobile profile; memory baseline check
- [ ] Inspect (Y) animation; bots using door switches; utility-AI scoring beyond the current rule-based brain
