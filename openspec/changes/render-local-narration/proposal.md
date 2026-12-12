## Why
The browser can reject AAC encoding, and the local frame renderer rejects a guided project's recorded narration clip. A silent MP4 is not a substitute for a narrated film.

## What Changes
- Add an explicit local WAV option to the existing FFmpeg render path, preserving silent MP4 and PNG defaults.
- Support a single narration timeline region; reject mixed audio and unsupported inputs instead of silently omitting sound.
- Measure rendered duration, streams and decodable audio using a generated tone. No online voice, provider credentials or hosted codec changes.

## Capabilities
### New Capabilities
- `local-narration`: local WAV and H.264/AAC rendering.

## Impact
Local renderer, CLI documentation and tests. Existing frame generation, saved projects and browser export remain intact.
