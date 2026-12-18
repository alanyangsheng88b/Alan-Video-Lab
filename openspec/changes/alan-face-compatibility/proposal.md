## Why
The default Alan mesh has no embedded face shapes. Existing code reported face support from names alone, used viewer-relative labels on a legacy eye rig, and interpolated speech through pauses. Users need a clear account of what a loaded GLB can actually move.

## What Changes
- Audit nonzero position targets once per model. Support importing ordered weights for the 52 ARKit blend shape names without manufacturing missing shapes.
- Apply subject-relative eyelids and a deterministic close/hold/reopen blink; preserve neutral gaps between Mandarin word cues.
- Retain the original model and existing controls. Do not bundle private GLBs, remote links, tracking services, or new dependencies.

## Capabilities
### New Capabilities
- `presenter-face-compatibility`: verified per-asset coverage and seekable face motion.
### Modified Capabilities
- None.

## Impact
Presenter, face rig, scene validation and trim, local importer, tests. No change to production or existing project files.

## Editing follow-up
Expose the existing imports, measured bindings, blink controls and keyframe editing in an independent face panel without adding another WebGL context.
