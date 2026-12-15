# Cloth simulation boundary
Goal: the garment, not a translated hand or hidden body, yields at contact.
World metres, seconds, kg/m². Feed an indexed garment proxy, immutable animated
skin and capsule paths. Keep render material, capture provenance and rig separate.
1. Establish a pin-preserving press/release regression and old hand-avoidance guard.
2. Integrate kinematic seams, stretch, bias/shear, adjacent-face bending, skin
   tethers and moving capsule contact; bound numerical budgets by tier.
3. Audit residuals after projection, including infeasible fixed points, and
   separately report particle contacts vs any independent mesh audit.
4. Replay identical timestamps to verify determinism, without changing keyframes.

**Acceptance:** A fixed tracked hand must deform free cloth locally. An unreachable
pin must report penetration instead of changing source pose. High quality uses
swept tests and particle separation; do not certify continuous triangle or edge
contact, cloth safety, or a whole-model 2 mm threshold from particle results.

## Runtime and limits
Use `createCloth({positions, indices, anchors, material, quality})`. Call
`step(seconds,{targets,colliders,layers,project})` and scatter `positions`
back to render vertices. The optional triangle projection hook is a trusted
caller-side operation before velocity update; preserve fixed points. Use
`reset(currentSkin)` after seeking, or replay from the same initial state,
with the same input times and stable collider IDs. Dynamic positions,
velocities and cached paths are *not* a GLB or a universal cloth bake.

- Weights are inverse of areal density times the one-third incident face
  areas; seam anchors and orphan vertices have zero inverse mass. All coordinates
  are world metres. The moving skin is the rest reference for lengths, bias
  angles and curvature. Strain is incremental relative to that frame's
  skinned edges, not a measurement of deformation relative to a flat pattern.
- XPBD multipliers are accumulated over iterations and cleared each physical
  substep. The three compliance values are independent, not RGB sliders.
  Damping attenuates velocity continuously; a mass-scaled soft positional
  constraint limits lag behind accelerated skin. These are tuned numerical
  approximations, not fabric certification. Profiles for cap and shoe do not
  imply a bridge has simulated those garment panels.
- Low: tether, stretch and contact. Medium adds shear and discrete bending.
  High adds swept particle tests and a spatial hash of non-adjacent particles.
  The per-frame solver budget is capped; dropped duration is reported rather
  than silently increasing the step size. Quality switches do not mutate rig
  or keyframes. Inter-layer contacts treat the other layer as kinematic and
  depend on solve order. They do not establish a guarantee for mesh faces.
- A collider is `{id,a:[x,y,z],b?:[x,y,z],radius}`. A bind-geometry body
  proxy may supply `radii` per particle, with −1 marking excluded internal
  closure pairs. Keep hand and wrist radii unmodified. Diagnostics include
  pinned residuals and count final contacted particles, not unique physical
  events. Layer and self contact counts are projection operations per step.
  Penetration is measured *after* all projections: max(0, radius + half
  thickness − shortest distance to capsule axis) × 1000 mm. It excludes
  layer/self residuals; inspect the separate triangle witness for wrists.

Smoke: `node --test packages/alan-cloth/solver.test.mjs`.
Numerical replay: `node packages/alan-cloth/solver-fixture.mjs /tmp/cloth.json`.
The fixture is a square swatch with a scripted sphere, not the G4 sequence.
