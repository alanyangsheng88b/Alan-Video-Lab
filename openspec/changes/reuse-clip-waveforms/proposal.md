## Why
The editor already decodes real audio. Rebuilding unrelated controls discards every waveform canvas and repaints every column. A trim stretches the old picture while dragging, and a decode that finishes during playback may never be drawn.

## What Changes
- Keep the current decoded waveform raster per live clip while its sample window and pixel width are unchanged.
- Render the active trim window at most once per animation frame, using the same frame-quantized offset as the commit.
- Insert late waveform results in the current clip without rebuilding the editor or losing an active gesture.

## Capabilities
### New Capabilities
- `audio-waveforms`: Efficient signal-based waveform views across timeline interactions.

## Impact
Timeline waveform display and browser tests only. No persisted project, source audio, or export format changes.
