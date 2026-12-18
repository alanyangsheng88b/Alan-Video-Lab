## Why
An expression reference is not a count of independent blendshapes. One channel may span a lip, teeth and tongue, or appear twice on one mesh. A named but empty target and an identical copy of another target must not be presented as additional expressive range.

## What Changes
- Provide a local, read-only JSON audit for the original and user-supplied self-contained Alan GLBs.
- Check correspondence to the original 65-joint rig, actual nonzero position morphs, the editor bindings and subject-relative displacement. Compare sampled combinations without claiming anatomical correctness or absence of collisions.
- Add reproducible checks with the original authorized GLB and in-memory test shapes. No new dependencies or private files.

## Capabilities
### New Capabilities
- `face-rig-audit`: evidence for local facial mesh and rig reviews.
### Modified Capabilities
- None.

## Impact
Node developer command, tests and documentation only. No change to rendering, asset persistence, original rig, projects or deployment.
