## Context
`draw()` is already shared by preview and export, so picture parity is structural. Sound is not: preview uses media elements and export uses an offline mix. Both must take level from one function.

## Decisions
- `project-limits.mjs` owns the limit. 10 minutes at 6 Mbit/s is about 450 MB in the in-memory target; longer films need a streaming target first.
- `clip-audio.mjs` owns audibility, level and envelope. `fadeAt` is piecewise linear, so its breakpoints reproduce it exactly as Web Audio ramps.
- `sourceAudio:true` is written only on newly added video clips. Absence means silent, preserving the sound of every existing project.
- Footage audio is read through mediabunny for only the used range. A file without an audio track is skipped, so it does not force an audio codec.
- Each recording is decoded once per export, however many clips use it.
- Ripple delete closes the gap on the same track only, and is labelled so. Whole-shot removal across tracks remains the storyboard operation.
- Paste and library insertion use the first free interval at or after the playhead: overlapping 3D scenes hide each other.
- Follow pages only when the head itself crosses the right edge. A manual scroll releases it.
- Library thumbnails are the preview images inside the reviewed packages, or captures of the real scene. No decorative stand-ins.
- `/` keeps its legacy shell. Changing the default route is an owner decision.

## Risks and rollback
Revert the feature commits; no migration. An older build ignores `sourceAudio` and plays that footage silently.


## Controlled browser delivery increment (2026-12-24)
The 10-minute shared project target remains unfinished. First expand **only native direct browser export** to a 120-second conservative candidate cap, not 600 seconds. Preserve 60 seconds for generated scenes, whole generation requests, guided/storyboard/automatic-insertion budgets, voice generation/import, motion recording, and independent local/offline rendering. Longer manually composed/loaded projects remain editable, but direct export refuses over 120 seconds before encoding. The structured render route uses the same browser cap; structured narration keeps its own 60-second gate.

Memory assumptions (not measured peak): at the configured 6 Mbit/s, 120 seconds of encoded video is about 90 MB; one complete stereo 48 kHz float PCM mix is 46.08 MB, not including input decoding and per-occurrence buffers. At 600 seconds these terms alone become 450 MB and 230.4 MB. The mux library's BufferTarget can double capacity while growing and final Blob construction can copy bytes. Real heavy/multi-source audio, high-resolution, physical mobile and 600-second acceptance remain deferred; a streaming mux target and bounded/chunked audio mix must be investigated before promising that limit. The interim test uses one synthetic still and two authored captions, 75 seconds at 720p30; no private media and no providers.
