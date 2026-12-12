## Why
On Alpha 12, CI run 48994105868 observed a moved camera X of 3.54939 in the renderer but restored the earlier X of 2.5 on reload. Camera editing reported “saved”, and the Save button left that old notice in place while IndexedDB was still writing.

## What Changes
- Distinguish applying a camera path from saving the full project to this browser.
- Clear old success feedback synchronously on manual Save. Confirm persistence only after the queued IndexedDB transaction commits.
- Surface transaction aborts and allow the user to retry.
- Strengthen the end-to-end camera restore assertion without skipping or loosening existing motion and track comparisons.

## Capabilities
### New Capabilities
- `project-save`: Unambiguous manual project-save confirmation.

## Impact
Editor Save feedback, camera path notification, IndexedDB write errors, and Playwright coverage only. Project data, keyframes, storage schema and save order stay unchanged.
