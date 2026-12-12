## Context
A waveform is a view of decoded PCM peaks, not arbitrary bars. Multiple clips can use one recording with distinct offsets. The waveform is independent of clip start time, track mute state, and selection.

## Decisions
- Keep a weak, per-clip association outside project history. Reuse one canvas rather than accumulating zoom-level images. Recompute if the decoded peaks, source duration, clip offset, clip duration or raster width change.
- Keep the existing per-channel analysis, peak aggregation, colors, height and bounded raster dimensions so the original appearance is preserved.
- Track late decoded results against asset identity and currently mounted clips. Never rebuild the lane just because PCM data became available.
- Coalesce intermediate trim samples using animation frames. Cancel pending work on release/cancel and restore the real source range on cancellation.

## Risks and rollback
A detached clip must not receive stale updates after project replacement. Split, trim, zoom and undo must never share the wrong source range. Revert this feature commit if needed; no data migration.
