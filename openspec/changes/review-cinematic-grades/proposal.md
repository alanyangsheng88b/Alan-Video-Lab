## Why
The editor can review opacity against a mark but cannot safely review Three.js material or lighting adjustments. Replacing a scene to change its look risks changing CAD topology, shot identities and existing animation.

## What Changes
- Add explicitly scoped material and light operations to the existing annotation → proposal → frame comparison → acceptance path.
- Add optional directional-light gains to Scene IR and the native inspector. Keep existing defaults and scene data unchanged when omitted.

## Capabilities
### New Capabilities
- `cinematic-grade-review`: annotation-authorized shot lighting and individual surface overrides.

## Impact
Generated scene validation, runtime light rig, inspector, review marks, local command parser and tests. No network calls, runtime model credentials or expansion of CAD write authority.
