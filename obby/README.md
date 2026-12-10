# Rainbow Obby

A colourful 3D obstacle course (Three.js). Open `index.html` in a browser — it is fully self-contained (no server, no network).

7 stages: Rainbow Road → Beam Me Up → Lava Lake → Spin Cycle → Crumble Crunch → Bounce House → Victory Lap.
Checkpoints between stages, 11 gems to collect, timer + fall counter.

**Controls:** WASD run · Space jump (hold = higher) · drag mouse / arrow keys / Q E to look · wheel zoom · R back to checkpoint. Touch: on-screen stick + jump button, drag to look.

## Rebuild
Source is in `src/` (`main.js`, `template.html`). From this folder:
```
npm i --no-save three esbuild && node build.mjs
```
