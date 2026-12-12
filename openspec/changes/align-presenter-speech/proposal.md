## Why
The JSON importer describes its seconds as clip-relative but writes from source zero. A word at 0.55 s on the right of a five-second split vanishes. A previously estimated speech envelope can also mask the replacement. Recorded narration needs an explicit way to close the mouth during actual pauses.

## What Changes
- Map local word and character timings to the visible source interval. Replace stale envelope keys there, not other source material or facial tracks.
- Offer a separate opt-in action that samples a single overlapping local narration recording. Save a compact activity envelope for both preview and export. No extra model channels and no remote services.

## Capabilities
### New Capabilities
- `clip-speech-timing`: source-aware local cue import and measured recording pauses.

## Impact
Existing facial timing control, bounded Scene IR curves, new tests. No asset, schema or codec change. Not speech recognition, noise isolation or phoneme alignment.
