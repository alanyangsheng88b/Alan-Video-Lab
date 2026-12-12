## Context
A clip boundary is a production constraint. Native word-piece durations are specific to the waveform returned in the same inference call.

## Goals / Non-Goals
Allow an explicit ordered speed list. Do not infer speaking style, alter project formats, apply time stretch, shorten audio or silently substitute another provider.

## Decisions
Accept a list only when Kokoro native timing is selected and no global override is present. Validate count and range in both JavaScript and Python. Reuse one model session and supply each rate to its own synthesis pass. Require paired text, rate, duration and waveform checks before applying the curves.

## Risks / Trade-offs
Reordering captions also reorders the required list. Reject count mismatches and overlong results; require the user to revise speeds or text. Repeated synthesis may change PCM. Unset the list to restore previous behavior.
