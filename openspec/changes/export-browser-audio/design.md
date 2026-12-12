## Decisions
Choose a complete container/codec pair before drawing. Never skip audio to bypass a codec failure. Default to the user's requested MP4 and require a second explicit action for a fallback download. The alternate button also works when the browser supports both containers. Reuse the same Web Audio mix and timeline frame clock for both. Anchor sample positions to 48 kHz and pad to the video frame count. Cancel without offering a fallback or downloading a partial file.

## Evidence and limits
Check the encoded artifact, not just a success toast. Compare decoded onset to a visual marker after a nonzero timeline start and source trim. Embedded source-video sound is still outside the independent audio mix. Browser WebCodecs support varies; real WebM does not imply support for AAC, iOS, or an online voice model.

## Rollback
Revert the optional format path and UI together. It adds no project fields.

## Focused acceptance on the production build
- Chromium 158, local static preview: 7/7 targeted Playwright cases passed. The original silent H.264 MP4 downloaded and played back. The recorded-audio MP4 request still reported missing AAC. Decline produced no download; acceptance produced a real WebM. A 390 × 844 viewport exercised cancellation through the project menu; a JSON file missing the linked audio could not silently export.
- The 1920 × 1080 synthetic marker fixture used a 0.100 s source trim, 0.200 s timeline start and 0.400 s length. Both 30 and 60 fps downloads decoded as VP9 + 48 kHz Opus, with 30 and 60 pictures. FFmpeg 7.1.6 found the first bright subtitle frame at 0.200 s and first sample above the test threshold at 0.200042 s, output RMS 4241 (signed 16-bit). WebM duration read 1.020 s including final packet padding for the one-second video. This file-based timing check does not measure speaker latency or phoneme alignment.
- Reproduce via Playwright (Chromium, tests/browser-audio.spec.ts), then run `node tests/browser-audio.probe.mjs` on its downloads before another Playwright run replaces test-results. CI performs this after its renderer smoke. Native MP4 with AAC is probed only if the browser actually downloads it. This runner did not provide an AAC encoder.
