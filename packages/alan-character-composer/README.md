# Character Composer 1.2

A retimeable, five-beat **authored motion grammar**. This is a local command
generator, not a model provider or a general-purpose physics solver. Use the
director for Chinese prompt interpretation. Every recipe must pass the host
transaction engine, even if it was created locally.

```js
import {composeDemonstration, validatePerformanceAsync} from 'alan-character-sdk/composer';
import {createCommandEngine} from 'alan-character-sdk/command';

const engine = createCommandEngine(actor.getState(), {scene, locks});
const base = engine.snapshot();
const draft = composeDemonstration({...base, duration:10, fps:30});
const review = engine.preview(draft.commands, {
  source:'ai', expectedVersion:base.version, scope
});
// Render review.state + review.scene on your sandbox actor first.
// Do not call engine.commit(review) until the human accepts.
await sandbox.restoreState(review.state);
const {warnings, metrics} = await validatePerformanceAsync(sandbox, {
  scene:review.scene, fps:15, signal
});
```

Use a complete take, not a local edit selection: the score explicitly clears
existing keyed lanes and the old PCB only. The engine still rejects locked or
out-of-scope edits. Each beat is an absolute `{start,end,label}` in seconds.
Provide five consecutive beats covering the requested duration. The default
clock is 0–2 observe, 2–4 pick up, 4–6 indicate the IC, 6–8 realize and smile,
8–10 present to camera. This one-way task is deliberately non-looping; enabling
repeat without a reset/release would teleport the board. Face, hand, gaze and
other keys survive ordinary Studio edits. The speech lane is a Mandarin text
estimate, not audio alignment, TTS, a recording, or a transcript.

The score uses the G4 neutral standing solver, offsets through the thorax
instead of translating the root, explicit bilateral IK pins, per-finger FK,
an outward arc to avoid rapid pronation, and a wrist orientation/attachment
solver. Call `createInteraction(parent, actor).update(sceneData, time)` after
posing the actor in a custom host; retain that interaction between frames and
dispose it when done. The package player does this automatically. Use the
same `sceneData` in the full GLB, motion-only and ZIP exporters.

### Sampling and limits

- The checker leases an **independent actor** on the same verified resource
  catalogue and yields to the host between batches. It never changes the live
  pose, selected commit or clock. 1–60 samples per source second; include both
  endpoints. Speed and acceleration use wall-clock seconds including speed.
- Joint limits are authored FK offsets, not medical anatomy. Foot slip tracks
  grounded ankle horizontal motion; the floor is the nominal horizontal
  ground, not a full modeled environment. Speed includes distal fingers. Loop
  checks measure selected joint position continuity only.
- Hand contact uses sampled skinned vertices against simplified device shells.
  The eyelid check samples moving margin vertices against projected sclera
  triangles in eye-local space, not the iris, eyelashes or the entire head.
  A pass is **not** proof of force closure, absence of mesh collisions, style,
  natural motion or visual equivalence. Review the visible clip as well.
- The score and validator never lift a lock or silently rewrite existing
  manual edits. Include the report in review; corrections to authored takes
  require a new proposal.

### Verification

```sh
node --test packages/alan-character-composer/*.test.mjs
# Owner-only, approved G4 files kept outside the checkout:
node packages/alan-character-composer/check-private.mjs INPUT [NEW_PRIVATE_OUTPUT]
```

The private check samples 301 frames through the real solver on the Medium
G4 model, compares selected world transforms, the PCB and face weights after
Three.js GLB/clip parsing and offline ZIP loading, then tests reverse seeks.
The optional output contains **unencrypted** owner-only files and must never
be committed or published publicly. The checks run without external network
requests or access to UI state; they do not substitute for GPU or device QA.
