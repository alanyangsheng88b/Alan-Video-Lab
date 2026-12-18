## ADDED Requirements
### Requirement: Continuous single editor workspace
The canonical native editor SHALL use the existing project, central preview, timeline, native save state and native undo for common actions.
#### Scenario: Open or start a project
- **WHEN** a person opens the owner preview or selects create
- **THEN** the sample is directly playable or a draft opens in the native sidebar; there is no required wizard page.
#### Scenario: Plan without replacing existing media
- **WHEN** a draft starts while clips are already present
- **THEN** append is the safe default, and no committed clip changes before approval.
### Requirement: Make edit scope and time actionable
The editor SHALL distinguish the selected clip from its selected scene object and expose native controls for the actual scope.
#### Scenario: Edit a clip then undo
- **WHEN** a person selects a clip, positions the playhead, and trims or splits
- **THEN** the change is committed to the existing timeline, and undo restores the underlying edit without changing unrelated clips.
#### Scenario: Rotate the viewport
- **WHEN** a compact viewport changes between portrait and landscape
- **THEN** the editor keeps the playhead, selection and focused project, with the preview and timeline reachable.
### Requirement: Honest narration and export
The workspace SHALL distinguish edited subtitles from the voice already on the timeline.
#### Scenario: Update a caption and export
- **WHEN** a caption changes while a previous recording still covers it
- **THEN** the original audio remains intact, the mismatch is visible and export requires an explicit acknowledgement or a correct matching replacement.
