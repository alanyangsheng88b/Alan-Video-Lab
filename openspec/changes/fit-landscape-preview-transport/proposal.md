## Why

In folded mobile landscape, the live monitor uses a height budget from the legacy compact shell, but the current Claude editor has a separate project header and module rail. The real native play/pause and seek controls fall below the initial viewport even though the parallel timeline actions are now accessible.

## What Changes

- Fit just the folded Claude landscape monitor to its available height while keeping the live picture above its native transport.
- Assert actual native touches, pause stability and a genuinely different scene frame after seek.
- Preserve all timeline, rendering, storage, desktop and portrait behavior.

## Capabilities

### New Capabilities

- `editor-landscape-transport`: reach real playback and timeline seek from the editor's first folded landscape screen.

### Modified Capabilities

None.

## Impact

Scoped presentation rule and browser regression only. No scene, asset, transport code, renderer, export or project schema changes.
