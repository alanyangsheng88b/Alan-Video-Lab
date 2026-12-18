## ADDED Requirements

### Requirement: Guided scene and motion authoring
The editor SHALL expose a responsive three-step workspace for selecting a real scenery preset, previewing Alan movements, and configuring the resulting editable clips.

#### Scenario: Select scenery and observe an actual performance
- **WHEN** a user chooses a scenery preset and an action
- **THEN** the workspace renders the real actor and the chosen scenery and allows playback, pause, scrubbing, looping and changing the viewing angle without editing the timeline

#### Scenario: Use a narrow portrait viewport
- **WHEN** the user opens the workspace on a narrow portrait viewport
- **THEN** it provides ordered step controls and a readable preview without page-level horizontal scrolling

### Requirement: Shared atomic edit command
The library SHALL use a closed structured insertion command for both the user interface and authorized local clients, while preserving old timeline contents.

#### Scenario: Add a scene and chosen movement
- **WHEN** a valid current request adds a configured motion
- **THEN** the editor commits one scene and one actor clip with the same start time, duration and previewed motion; it preserves all previous clips and the operation is undoable and redoable

#### Scenario: Guard a stale or locked command
- **WHEN** the project or playhead changed after planning or either target track is locked or muted
- **THEN** the command fails without affecting either track
