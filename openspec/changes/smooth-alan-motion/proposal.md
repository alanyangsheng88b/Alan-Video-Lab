## Why
The original 65-joint presenter snaps during the 30 s natural performance. At 60 fps the old 10.9 s wave wrap moves a fingertip 1.62 scene units on a 2.8-unit actor. On the 21 s pointing-to-pinch cut the wrist drops by 0.67 units before the pose blend even starts. Running palms also invert as the forearm passes the forward axis.

## What Changes
- Interpolate the known looping action clocks through wrap-around.
- Keep the outgoing gesture, stance context and head attention at the motion boundary.
- Stabilize automatic hand orientation during running and waving.
- Keep authored controls, existing clip format, model, browser and export paths. No new facial asset or production deployment.

## Capabilities
### New Capabilities
- `presenter-motion-continuity`: seekable pose transitions and cyclic gestures.
### Modified Capabilities
- None.

## Impact
Shared presenter sampler and rig, scene and original-GLB tests, editor browser checks. No new dependencies.
