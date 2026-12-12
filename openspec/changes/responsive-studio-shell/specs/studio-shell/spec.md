## ADDED Requirements

### Requirement: First edit layout
The editor SHALL show four balanced starter cards near the preview and place the existing timeline before optional authoring panels.

#### Scenario: Desktop first edit
- **WHEN** the user opens a fresh project at 1440 × 900
- **THEN** all four examples share one row and at least the first timeline lane is in the viewport

#### Scenario: Small portrait phone
- **WHEN** the editor is viewed at 320 × 568
- **THEN** the four examples form two equal rows without a horizontally overflowing page

### Requirement: Compact workspace
The editor SHALL expose the real project tools, library, AI and playback controls without a clipped transport on a tablet or landscape phone.

#### Scenario: Rotate a populated workspace
- **WHEN** an editor inserts a starter on an 820 × 1180 tablet and switches to 844 × 390 landscape
- **THEN** its duration is retained and frame controls stay inside the transport with at least 44 px of height

#### Scenario: Dismiss overlays
- **WHEN** a user opens a compact project menu or drawer and presses Escape
- **THEN** it closes, reports collapsed state and restores focus to its opener

### Requirement: Direct manipulation and action shortcuts
The compact editor SHALL use the existing canvas tools and reusable motion pipeline for its on-screen controls.

#### Scenario: A first gesture
- **WHEN** the user selects a transform on the monitor, hides the rails, chooses an action and then undoes it
- **THEN** the real canvas mode changes, the rails stop covering the canvas, a character clip is inserted and undo removes it

#### Scenario: AI panel and rotation
- **WHEN** the editor activates AI creation, dismisses it and resizes to desktop
- **THEN** the existing prompt receives focus, and each transform returns once to its desktop toolbar
