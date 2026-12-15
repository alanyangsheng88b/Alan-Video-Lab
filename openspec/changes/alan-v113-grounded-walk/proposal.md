## Why

The existing four-second character walk turns away from its translation vector, fits all speeds to the same 0.92-unit distance, and pivots in the air instead of rolling over the shoe. A 60 Hz skin probe on the V11.2 medium model at height 2.8 measured up to 0.0680 scene units/s of outsole motion during ankle lock. Heel vertices carried shin and thigh influences.

## What Changes

- Fit each new character walk to Alan's leg length and step cadence, retaining editable root/phase samples and legacy score playback.
- Roll around sole contacts, ease onto and off the gait, transfer weight through the trunk, and counter-swing relaxed arms.
- Author a local-only boot weight correction; verify actual animated outsole points in addition to bone diagnostics.

## Capabilities

### Modified Capabilities

- `presenter-gait`: planted shoe transitions during a newly authored Alan walk.

## Impact

Existing SceneIR take controller and presenter; character studio motion controls. No change to the original asset, previous projects, production or public distribution of owner data.
