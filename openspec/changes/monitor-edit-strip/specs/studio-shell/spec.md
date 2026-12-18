## ADDED Requirements

### Requirement: Compact editing controls
The timeline SHALL expose six primary controls on a single compact row with at least 44 by 44 CSS pixels per action.

#### Scenario: Edit a subtitle
- **WHEN** a user adds and splits a subtitle, reveals zoom, duplicates, deletes, collapses, opens full screen and exits
- **THEN** real clip counts, scale and accessible action names follow the edits

### Requirement: Usable desktop monitor
The monitor SHALL expose its main editing tools with a visible canvas on desktop and preserve tool state through resizing.

#### Scenario: Inspect and resize
- **WHEN** a user changes transform options, opens inspection, dismisses it and switches to a compact viewport
- **THEN** the canvas remains visible during inspection and the original transform options remain set
