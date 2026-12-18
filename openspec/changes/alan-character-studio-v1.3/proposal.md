# Alan Character Studio V1.3 · Video capture and retargeting

## Why
A captured performance should be an editable Alan project, not a video billboard or a prerecorded action. Preserve protected G4 assets, timeline semantics, prior previews and the production branch.
## What changes
Add local video decode, real MediaPipe inference, bounded cleanup and an isolated unit-tested retarget compiler. Put the source video and actor on the same project time. Apply only explicit version-bound proposals, retain source metadata separately and use existing project and baked exports.
## Impact
Adds MediaPipe Tasks Vision dependencies with original licenses and digest-pinned model resources. Uploaded video and derived landmarks do not leave the browser. A finite clip and one subject are solved per take.
