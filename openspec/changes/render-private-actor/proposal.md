## Why
A minute of native 1080p30 animation can outlive a rendering session. Browser-only actor state does not travel with a JSON project. An explicit local-only workflow is needed to avoid embedding owner-supplied models in the app or rendering with the wrong actor.

## What Changes
- Add a separate opt-in, local frame recipe for 16:9 1080p30 scene/text projects with a local skinned GLB. Existing render and upload behavior stays unchanged.
- Keep every input/output outside the web root, validate self-contained assets, and resume verified pictures using source/project/model hashes.
- Document a deterministic standard-library music ducking and speech-mix recipe and FFmpeg assembly.

## Capabilities
### New Capabilities
- `local-private-film`: reproduce a private project without exposing an actor binary.

## Impact
Local commands and tests only. No private data, generated media, additional dependencies, hosted endpoint or CI permission changes.
