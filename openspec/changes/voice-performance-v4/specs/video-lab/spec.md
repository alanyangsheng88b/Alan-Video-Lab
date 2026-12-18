## ADDED Requirements
### Requirement: Local reference footage
The Voice workspace SHALL support local video review without modifying the project.
#### Scenario: Review before capture
- **WHEN** the editor selects a supported local video
- **THEN** it shows a muted preview with adjacent-frame controls and indicates that motion has not been analyzed
- **AND** it neither uploads the source nor modifies the narration, mouth shapes, or timeline.
