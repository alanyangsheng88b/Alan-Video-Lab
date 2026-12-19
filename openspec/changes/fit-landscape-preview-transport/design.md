## Context

UI-ED-09, D-VIS-01 / T03-VIS-01 / AT-VIS-01. Frozen baseline: PR #26 `69292cefba556b6364d269488c756db9b0c8cf15`. At 844×390 the 50px header, 49px module rail and 5px gap start the monitor at y104. The inherited 326px split budget puts native 44px play and seek at y381–425, exposing only 9px.

## Goals / Non-Goals

- Keep native controls in normal document order under the live screen and reachable without auto-scroll.
- Do not move or duplicate the playing controls, alter their parent-side code, overlap them with the rendered film, change the scroller or remove any track.
- Preserve portrait, full/immersive/focus, advanced and expanded-action layouts without redesigning the editor.

## Decisions

- Apply one height cap to the active folded landscape Claude monitor based on its top chrome budget and safe-area margins. Keep the sibling timeline on its original layout so its controls and scrolling are unchanged.
- Confirm real play/pause/seek using a native import of a controlled two-scene project, real viewport touch coordinates, actual pixel samples and explicit pause stability. Existing direct subtitle touch/undo test remains intact.
