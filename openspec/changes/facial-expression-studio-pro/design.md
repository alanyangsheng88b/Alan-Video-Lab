## Context

The existing editor already supports authored ARKit curves, visemes, an optional bound private V8, audio stem playback, exact frame annotations and editable Scene IR. The new workspace retains their semantics.

## Goals / Non-Goals

- Make twelve real presets intelligible out of the box and locally edit their duration, unit strength and fades.
- Keep support model-specific and honest; facial geometry is separate from smooth runtime motion and no real-device claim is made.
- Improve verified channels incrementally; do not silently synthesize a nonexistent blend shape or label rough audio alignment exact.

## Decisions

- Treat the expression interval as a non-destructive layer on an identified actor source. Store all settings and IDs; prevent overlaps from overwriting unrelated properties and allow existing actor/audio cuts.
- Use the genuine browser rig for portrait and cards, reserving locomotion and authored narration. Coincident imported capture and speech have priority.
- Share a staged edit token across human controls and the structured API. Existing mark reviews stay subject to actor, frame range, revision, and supported facial-channel bounds.
- Deploy a separate private frontend and private CAD service. Native owner example may include private V8 and audio only under the same audience.

## Risks / Trade-offs

- An unverified locally loaded model may not support particular cards; explicit capability feedback replaces a cosmetic imitation.
- Portrait is a view, not an authoring camera. Limb edits, ARKit imports and speech timing remain available in their own existing panels.
