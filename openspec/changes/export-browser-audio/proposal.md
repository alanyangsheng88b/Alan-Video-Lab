## Why
The Alpha 13 browser cannot export a recorded narration on platforms that encode H.264 but not AAC. The CLI WAV option works independently and is not a hosted solution.

## What Changes
- Preserve the existing MP4 default, original codec errors and cancellation.
- Check the requested resolution, rate and required audio codec; offer a user-selected VP9 or VP8 WebM with Opus only when supported.
- Verify real browser downloads at 1080p and 30/60 fps using an imported synthetic recording and timed visual marker.

## Capabilities
### New Capabilities
- `browser-audio`: explicit compatible audio/video export from the editor.

## Impact
Browser exporter, export controls, guided export text, tests and CI evidence only. No paid provider, upload, new codec package or remote transcoding.
