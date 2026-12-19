## ADDED Requirements

### Requirement: Project-aware navigation
The studio SHALL expose an independent project overview and SHALL retain valid legacy entry points.

#### Scenario: Enter an existing project
- **WHEN** a user opens an existing project from Home
- **THEN** they can see its overview and continue into the same editor project.

### Requirement: Semantic timeline and safe context actions
The studio SHALL expose semantic user-visible timeline categories without reassigning persisted track IDs or changing render stack order.

#### Scenario: Operate on a locked clip
- **WHEN** a context menu is opened for a clip on a locked track
- **THEN** destructive and editing commands remain blocked without mutating other tracks.

#### Scenario: Preserve playback position
- **WHEN** the user opens a clip context menu
- **THEN** opening the menu does not move the playhead and a split uses that existing playhead.

### Requirement: Native scene and motion workflows
The studio SHALL reuse existing gallery assets and native edit actions rather than simulate applying scenes or motions.

#### Scenario: Change the backdrop
- **WHEN** a user chooses a supported scene on an editable selected shot
- **THEN** the existing scene command updates the shot and participates in undo.
