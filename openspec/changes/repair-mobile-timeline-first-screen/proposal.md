## Why
UI-ED-09: at 844×390 the native timeline toolbar is mostly below the initial
viewport even though previously tested app navigation and controls exist.
## What Changes
Within the compact landscape main editor only, retain the same toolbar and
place it before the ruler and scrollable lanes according to the approved
timeline hierarchy. No command, data model, asset, or rendering changes.
## Impact
- Affected specs: alan-video-lab
- Affected code: Claude main editor layout; native browser regression
- Trace: VIS-01 / D-VIS-01 / T03-VIS-01 / AT-VIS-01 / UI-ED-09
