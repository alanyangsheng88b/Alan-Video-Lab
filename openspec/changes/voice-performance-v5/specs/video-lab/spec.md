## ADDED Requirements
### Requirement: Sentence-first voice workspace
The Voice workspace SHALL expose caption edits and local-audio comparison without altering neighboring narration or body/hand tracks.
#### Scenario: Stage one local recording
- **WHEN** an editor selects a caption and stages a valid local recording
- **THEN** the editor can compare original and candidate without overwriting the project
- **AND** explicit application writes only the selected interval and respects track locks, project revision, and undo.
