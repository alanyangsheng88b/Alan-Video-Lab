## Context
The native `#app` has one preview, timeline, asset library, undo history, scene API, and set of export controls. The packaged example and user's original projects are distinct save slots.
## Goals / Non-Goals
Help a novice start, select, preview, adjust, and export without leaving the edit view. Do not rebuild the renderer, change verified movie assets, or introduce a new seven-step page.
## Decisions
- The sidebar uses the existing trusted draft API; the first click only plans, append is default for existing clips, and replacing requires a reviewed apply. Actual edits are native undo transactions.
- The application keeps one central canvas; cues and suggested actions are UI guidance, not a new state machine or project.
- Native keyboard/touch/drag, existing project/scene APIs, video exports and prior actor/CAD capabilities remain available. On compact screens reveal the actual side tools rather than duplicate inputs.
- Preserve the previous guide at an explicit legacy address for old workflow regression only. Do not include a guide launcher in the canonical edit view.
## Risks / Trade-offs
The phone layout must keep enough real canvas and timeline to be usable. Focus may move when an explicit command opens a drawer, but playback/selected clip must not reset on rotation. Export format availability is shown by the native exporter rather than asserted from a user-agent string.
