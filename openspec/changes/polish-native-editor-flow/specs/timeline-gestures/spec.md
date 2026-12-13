## ADDED Requirements
### Requirement: Stable timeline navigation
The editor SHALL preserve project data and selection when fitting a timeline or seeking within an already-selected clip, and SHALL keep clip midpoint selection stable under browser coordinate rounding.

#### Scenario: Focus an exact clip midpoint
- **WHEN** the user taps the visual midpoint of an already selected four-second clip on a 30 fps timeline
- **THEN** the timeline seeks to the midpoint frame without recording a project edit

#### Scenario: Fit the entire timeline
- **WHEN** the user activates Fit Timeline on a non-empty project
- **THEN** the timeline zooms to fit within supported scale limits without changing selection, playback time, or edit history

### Requirement: Matching drag preview
A touch move SHALL preview the same snap calculation that will be used when committing a clip without touching the document during the drag.

#### Scenario: Cancel a drag
- **WHEN** a touch drag is cancelled instead of released
- **THEN** the preview reverts without changing the clip or creating a history entry
