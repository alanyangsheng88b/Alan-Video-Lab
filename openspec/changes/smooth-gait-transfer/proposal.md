## Why
In the 30 s natural performance, Alan's torso pops sideways as a foot leaves the ground. On the original 65-bone GLB the largest hip displacement at 60 fps was 0.101859 scene units at 7.75 s; a window just two microseconds wide at toe-off still showed a 0.094182 jump.

## What Changes
- Ease the pelvis balance influence during walking and running without changing contact times, animation clips or the user's IK targets.
- Guard against support discontinuities with tests on the actual model and inspect frames from the editor's natural-performance button.

## Capabilities
### New Capabilities
- `presenter-gait`: Continuous, history-independent load transfer in recorded locomotion.

## Impact
The body solver only. No alterations to Alan assets, face channels, speech timing, root tracks, export or camera paths.
