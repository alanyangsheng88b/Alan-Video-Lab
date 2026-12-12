## Why

The alpha 11 editor puts authoring panels ahead of the timeline. In a clean Chromium session at 1440 × 900 the timeline began at y=1534. At 820 × 1180 the project toolbar wrapped individual Chinese characters vertically. In 844 × 390 landscape the transport shrank to 23 px while its 35 px buttons overlapped adjacent rows. Four starter examples occupy a 3+1 grid.

## What Changes

- Keep the real preview, four starters and timeline together before optional authoring tools.
- Share one compact layout for phones, narrow windows and tablets, with full-width monitor, focusable project menu and dismissible, reusable library and AI drawers.
- Improve step/playback buttons, tool hints, keyboard focus and short-screen control sizing in both themes.

## Capabilities

### New Capabilities
- `studio-shell`: responsive first edit, playback, and disclosure controls.

## Impact

Presentation, accessibility semantics and Playwright layout tests only. Reuse the editor's project, tracks, preview canvas and actions; no new dependencies, serialization or render changes.

## Reference-guided follow-up
- Restyle dark mode, add direct AI access, and keep the real transform and camera controls at the edges of the compact monitor. Expose character action and recording shortcuts next to the timeline.
