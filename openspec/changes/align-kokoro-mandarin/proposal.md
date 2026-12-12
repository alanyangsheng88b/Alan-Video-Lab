## Why
A volume envelope can show pauses but cannot identify consonants or vowels. Equal-length Pinyin estimates drift across uneven Mandarin speech. A stock Kokoro model can return duration tokens from the same inference as its PCM.

## What Changes
- Add an explicit, offline Mandarin synthesis adapter and a six-viseme compiler. Match only the source PCM and timing from the same pass.
- Keep the public model, voice default, editor and fallback paths unchanged. Do not claim forced alignment of arbitrary speech.

## Capabilities
### New Capabilities
- `mandarin-token-time`: traceable native duration cues with measured pause gating.

## Impact
Optional local server modules and tests. No bundled model, online service, actor asset or recording upload.
