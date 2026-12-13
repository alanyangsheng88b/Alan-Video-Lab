## Approach
Use the existing paused canvas under a separate SVG. Compute one fitted rectangle from its intrinsic size, not the letterboxed container. Pointer capture is scoped to this rectangle; resizing redraws normalized coordinates. Never bake a comment into an exported frame. Use the rendered 3D scene for hits only after its seek completes. Explicit track/clip and object choices win over a hit on a different layer.

The note frame is an integer on the global clock. Use inclusive endpoints and keep both in the same clip. Store fps and derive timecode; if the clip, object, or clock changes, do not automatically apply the old scope to a new target. Validate imported notes before replacing project data. Bound counts and text length, treat text as inert content and hand out copies. The review UI and command API remain separate.

## Risks and rollback
Picking needs a rendered generated scene. Plain video, text and audio stay clip-scoped. A note references the original scene ID, not an inferred screen-space segmentation. Revert the change to remove the UI and optional metadata, retaining the original project format.
