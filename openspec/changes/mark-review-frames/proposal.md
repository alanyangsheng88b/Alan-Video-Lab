## Why
A screenshot and a comment do not identify a project frame, clip or 3D object reliably. A review note must not be rendered into the film.

## What Changes
- Draw a circle, rectangle, arrow or text label above the existing monitor. Record normalized coordinates, a zero-based frame, timecode, an inclusive frame range, an active track and exact clip, object identity and the requested change.
- Provide touch-friendly frame controls, explicit targeting, real scene picking and a review handoff. Preserve annotations in project history, JSON and local saves.

## Capabilities
### New Capabilities
- `frame-feedback`: bounded frame annotations with stable project references.
### Modified Capabilities
- None.

## Impact
Editor state, local monitor controls, optional annotation metadata, focused tests. The underlying render, project assets and production are unchanged.
