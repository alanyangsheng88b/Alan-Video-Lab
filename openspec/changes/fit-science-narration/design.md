## Context
The source GaN sequence runs for 30 seconds. Multiplying its last key by (31 / 30) produces 31.000000000000004, outside a strict 31-second range. Short films also need less speech, not simply faster playback.

## Decisions
Normalize source times before scaling, keeping the final endpoint exact without weakening validation. Use authored Chinese short cuts selected against a conservative six displayed characters per second, including punctuation. Keep the longer version whenever it fits; align shorter boundaries to half seconds shared by 30 and 60 fps. Derive speech estimates, presenter, captions and export from one shot list. Do not clip a final sentence in the general-purpose narration planner.

## Risks and rollback
Character density is a readability proxy, not measured voice speed or phoneme alignment. These presets are qualitative explanations, not simulated data. Revert the generator and scaling changes together to restore the previous templates; no project migrations are required.

## Framing follow-up
Use a dedicated GaN camera path and standing mark on the left of the device. Compensate for narrower project ratios by widening the vertical field of view, then increasing camera distance when the Scene IR limit is reached. Compact left-side annotations only for electrical scenes where the presenter occupies that column. Keep the rig, seven labels and signal plots intact.
