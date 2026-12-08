# Space Attacker

A browser-based top-down space shooter built with [Phaser](https://phaser.io/) 4 + TypeScript + Vite. No external art/audio assets — every sprite is generated procedurally at boot time.

## Controls

- **Move:** WASD or Arrow Keys
- **Aim:** Mouse pointer
- **Fire:** Left click or Space (hold for continuous fire)
- **Use power-up:** F
- **Pause:** P or Escape
- **Mobile/touch:** on any touch device, the desktop controls are replaced by a dual-stick layout — the left stick moves, the right stick aims and fires continuously while held. Tap the diamond button to use a power-up, and the pause icon (top-right) to pause; the pause and game-over screens are also tap-friendly.

## Gameplay

- The main menu has three buttons: **PLAY** starts a run — first time through it opens Character Select, but once you've picked a loadout at least once, it remembers it and jumps straight to Level Select; **CHARACTERS** and **LASERS** jump directly to those select screens (to browse or spend coins) without committing to a run. Space bar is a shortcut for PLAY.
- Flow from there: **Character Select → Laser Select → Level Select → Game → Game Over**. Backspace steps back a screen, or tap/click "← MENU" (top-left on all three select screens) to jump straight back to the main menu; arrow keys/A-D move the selection, Enter or a click confirms.
- **Characters** trade off speed, fire rate, lives, and ammo: Interceptor (balanced, free), Vanguard (tankier, slower, 100 coins), Striker (fast and fragile, 150 coins). Stats are shown as bars on the select screen; locked ships show a lock icon and coin cost the same way locked lasers do.
- **Lasers** — six weapons with real tradeoffs, picked from a chip strip + detail panel showing damage/power/pierce/rate/ammo bars: Pulse (balanced default, free), Spread (3-way fan, great vs crowds, free), Twin (parallel double-tap, focused single-target DPS, 100 coins), Piercing (punches through 3 targets, 150 coins), Homing (bolts auto-steer toward the nearest enemy, 200 coins), Heavy Cannon (2x damage per hit, slow fire rate, expensive ammo, 250 coins). Locked lasers show a lock icon on their chip and a coin cost in the detail panel; selecting one spends coins to unlock it permanently instead of confirming.
- **Levels** — five sectors (Alpha through Epsilon) scaling enemy spawn rate, shooter/elite mix, and a survival-time goal from 1:30 up to 3:30, shown as a countdown bar under the HULL bar and as a 5-dot difficulty rating on each card — reach the goal and the sector clears; run out of lives first and it's Game Over instead. Only 3 cards show at once; arrow keys/A-D scroll the window (wrapping around at the ends) and a "SECTOR N OF 5" label tracks where you are.
- Destroy enemies for score. Basic enemies just drop in; **shooter** enemies (orange) are slower and tougher and worth more score, but only damage you on contact — no ranged enemy fire at all; **extra** enemies (purple) are tougher still, worth even more, and always drop a pickup on death.
- Ammo is limited — pick up green ammo packs to refill.
- Bomb, shield, and rapid-fire pickups go into one of your 4 power-up slots; press **F** to use the oldest one in the queue. Bomb clears all on-screen enemies; shield grants temporary invulnerability; rapid fire triples your fire rate for a few seconds.
- The purple "random item" pickup resolves into an instant ammo burst or one of the above slot power-ups.
- A HULL bar at the top shows remaining lives (color-coded green/amber/red), with a brief invulnerability window after each hit.
- Either way — SECTOR CLEARED or GAME OVER — retry keeps your character/level choice, or press **M** to return to the main menu and pick again.
- Your best score is saved per sector and overall (`localStorage`) — shown on the level cards and called out with a "NEW BEST!" banner on Game Over. All sound is synthesized live (WebAudio oscillators/noise, no audio files); click the speaker icon (top-right) to mute, which also persists.
- New players start with a 100-coin welcome grant; after that, clearing a sector pays out coins (50 × its difficulty tier, so 50 up to 250 across the five sectors), persisted alongside your best scores and shown as a running total on the main menu and the character/laser select screens. Dying doesn't pay out — only clearing does. Spend coins on those two screens to permanently unlock pricier ships and weapons; selecting a locked one spends the coins and unlocks it in place instead of confirming, or shakes the screen with a denied cue if you can't afford it.

## Development

Requires Node.js 18+.

```bash
npm install
npm run dev       # local dev server with hot reload
npm run build     # type-check + production build to dist/
npm run preview   # serve the production build locally
```

## Deployment

`npm run build` outputs a fully static site to `dist/` (HTML/CSS/JS only, no server-side logic). Any static host works:

- **Static hosts / CDNs:** Netlify, Vercel, GitHub Pages, Cloudflare Pages — point them at `dist/`.
- **Your own server:** serve `dist/` with nginx, Caddy, or any static file server. Example with nginx: set `root` to the `dist` directory and serve `index.html` for `/`.
- **Quick local check:** `npm run preview` serves the built output on `localhost:4173`.

There's no backend/database — it's entirely client-side, so hosting is just "serve these static files."

## Project structure

```
src/
  config.ts                  tunable constants + character/level definitions
  main.ts                    Phaser game bootstrap
  scenes/
    BootScene.ts              procedurally generates all textures
    MenuScene.ts               title screen
    CharacterSelectScene.ts     ship select with stat comparison
    LaserSelectScene.ts          weapon select with stat comparison
    LevelSelectScene.ts           sector/difficulty select
    GameScene.ts                  core gameplay loop, spawning, collisions, HUD
    GameOverScene.ts             score + retry/menu
  objects/
    Player.ts                  movement, aiming, firing, ammo, powerups, shield
    Enemy.ts                    enemy variants (basic/shooter/extra)
    Pickup.ts                    ammo/bomb/shield/random pickups
    VirtualJoystick.ts           on-screen thumbstick for touch controls
```

## Possible next steps

- More characters/levels — both are plain data arrays in `config.ts`, so new entries just need a color and stat/weight tuning.
- Settings menu (volume slider, key rebinding).

## Drive Sim (car · bike · plane)

A separate 3D driving/flying sandbox built with Three.js. Run `npm run dev` and open `/drive.html`.

- `1` / `2` / `3` switch vehicle, `R` reset, `C` camera (chase / far / cockpit), `T` jump the time of day (it also cycles by itself), `M` mute
- Car & bike: `W`/`S` gas/brake, `A`/`D` steer, `Space` handbrake
- Plane: `W`/`S` throttle, `↓`/`↑` pitch, `A`/`D` bank, `Q`/`E` rudder — take off from the runway in the middle of the ring road
- Phones: on-screen buttons appear automatically on touch devices (steer left, gas and brake on the right; the plane gets pitch and throttle pads), plus Reset and camera buttons
- Traffic cars circulate on the ring road and brake for obstacles; pedestrians wander around it — hit one and they get knocked down, then get back up

Physics/graphics notes: cars and bikes use a tyre-grip model with an automatic gearbox (RPM, gears, weight transfer, handbrake drifts); the world has a day/night cycle with a procedural sky, lit windows, street lights and headlights.

Enterable buildings: 12 office buildings with a green ENTRANCE sign sit around the ring road. Park (slow down), press `F` to get out, walk in (`W/S` walk, `A/D` turn, `Q/E` strafe, `Shift` run, drag to look), and use the cyan lift pad + `F` to change floors. `F` near your vehicle gets you back in.

Downtown: a cluster of ~20 glass skyscrapers (110–330 m; slabs, stepped, round, twin and pyramid-topped towers with blinking red beacons) stands north-east of the ring road, reached by a straight avenue. Fly over them or drive between them.

The Manor: a walled estate south-west of the ring road (follow the avenue from the ring's south-west side to the gate marked THE MANOR). It has a roundabout with a fountain, a pool, a garage with two cars and a two-storey mansion you can walk through, including a grand staircase you walk up (no lift needed).

Mansion spawn: press `H` (or tap 🏠) to appear in the mansion foyer, or open the page with `#mansion` at the end of the URL. Your vehicle is parked on the drive outside; press `F` next to it to get back in.

### The Manor (bigger, with a basement)
The mansion is now 68 × 40 m over three levels: a basement (cinema, wine cellar, gym, games room, indoor pool, server room), a ground floor (foyer with grand staircase, living, dining, ballroom, library, kitchen, pantry) and a first floor (bedrooms and a study). Press **H** to spawn in the foyer; the basement stairs are in the ground-floor east wing.
