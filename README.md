# Project V-Mobile

An original mobile-first 5v5 tactical shooter (attackers plant the Core, defenders defuse it), built with React + Three.js.

## Play
Open `dist/index.html` in a browser. It is fully self-contained (three.js r170, MIT, is bundled in; license in `vendor/three/LICENSE`).

- **Desktop:** click to lock the mouse · WASD move · Shift walk · Ctrl crouch · Space jump · LMB fire · RMB aim · R reload · 1/2/3 weapons · hold F plant/defuse · E door switch · B buy · Tab scoreboard · Esc pause
- **Touch:** left joystick (inner = walk, outer = run), drag right side to look, on-screen buttons; light aim assist on touch (toggle in Settings).

## What's in it
Main menu, Foundry map, 12 weapons + knife, full round loop and economy, plant/defuse, 5v5 bots, synthesized audio. See `PLAN.md` for what's done and what's next (store, skins, more maps).

## Develop
Requires Node 20+. Sources are in `src/`; `scripts/build.mjs` bundles everything into a single `dist/index.html` with esbuild.

```
npm run typecheck
npm test
npm run build
```

The Claude Code agent spec used to build it is in `.claude/agents/tactical-shooter-architect.md`.
