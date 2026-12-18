## Context
The default offline route and its AAC smoke must run without neural weights. Timing estimates are not evidence of a native alignment.

## Goals / Non-Goals
Give the user an explicit stock voice, a verifiable reading and editable output. No voice cloning, website model delivery or paid inference.

## Decisions
Validate normalized speech independently of source subtitles. Feed bounded JSON over stdin to one CPU process per film, verify the selected files, and measure the complete 48 kHz track. Native Kokoro requires the matching sidecar and unchanged samples before resampling. Deliberately refuse fallback rather than label estimated motion as native.

## Risks / Trade-offs
Native timing may not fit a short cue. Fail with a request to shorten the line or adjust synthesis speed. Model output may vary across runs; pair every utterance with its own timing. Unset the stock voice configuration to return to eSpeak.
