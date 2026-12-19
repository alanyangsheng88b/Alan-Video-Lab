## Why
On the exact PR #30 build, rotating a phone after editing a science storyboard leaves the right timeline panel under the viewport. The context toolbar fit remains important, but users must be able to scroll lower tracks without moving the whole workspace.

## What Changes
- Fit the folded Claude timeline and preview to the same available height on short landscape screens.
- Keep the nine native tracks and existing toolbar, local scroll, project data, and playback actions.
- Preserve the frozen alpha2 guide-to-save-resume assertions, plus verify reachability of the last track.

## Impact
- UI-ED-09 / T03-VIS-01 / AT-VIS-01-C09 (candidate subcheck). Scoped to folded mobile landscape editing.
- No project, transport, timeline operation, content, asset, export, or desktop redesign.
