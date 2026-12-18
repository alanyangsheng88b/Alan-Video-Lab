## Context
The prior controller linearly rewound the entire action clock during the final sample of a cycle. The blend solver built a synthetic one-frame take. Its last timestamp was already in the past, which zeroed the outgoing gesture envelope and discarded real gait anchors. Automatic head attention was selected by the incoming mode regardless of blend. A fixed forward thumb reference lost its projection as the running forearm crossed that axis.

## Decisions
- Use clip-time sampling rather than carrying the previous render frame. Scrubbing, NLA and export must agree.
- Recover the outgoing limit from the original take, not a fabricated take. Keep root progression and the existing smooth blend; blend automatic attention only when no explicit head target is set.
- Use the actor's lateral axis for a stable running wrist and a bounded forward arc to clear the elbow pole during a wave; do not replace the skeleton, artist IK or custom finger tracks.

## Risks and rollback
Tests sample the actual skin and motion take at seams and after seeking. Numeric continuity is not an anatomical guarantee. This is not a new gait, facial rig, or physics engine. No permissions or external services are added. Revert this patch to restore prior sampling; no project migration is needed.
