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
