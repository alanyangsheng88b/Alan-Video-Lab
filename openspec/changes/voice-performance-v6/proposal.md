## Why
V5 retains actual audio when a caption changes, but legacy readiness inferred freshness solely from coverage. V6 makes staying with a deliberate mismatch an explicit decision instead of deleting the original recording or endorsing an accidental stale export. Work from the native workspace and one SceneIR timeline.

## What Changes
- A per-sentence acknowledgment that preserves the original asset and all actor tracks.
- Browser-local editable pacing, pitch, leading silence and T5 gain, with a real staged WAV.
- On-device Qwen requests can be handed to the existing local CLI and imported back without a cloud audio or script service.
- Native, post-processed and unsupported expression controls are not conflated.
- Final waveform and alignment evidence are distinct; no claim of automatic true phoneme alignment or full private actor streaming.
