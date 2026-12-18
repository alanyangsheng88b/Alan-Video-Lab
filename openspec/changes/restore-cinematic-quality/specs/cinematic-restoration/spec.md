## ADDED Requirements
### Requirement: Engineering and teaching appearances stay distinct
The studio SHALL preserve the measured engineering source, part IDs and reviewed engineering exports independently of presentation appearances. Non-manufacturing internals SHALL be identified as teaching geometry.

#### Scenario: Compare the same part
- **WHEN** a user switches a component between engineering CAD, Three.js visualization and hybrid
- **THEN** the same logical component remains editable
- **AND** the teaching appearance does not change the engineering dimensions or exported source

### Requirement: Editable cinematic lecture retains its audio timebase
The private lesson SHALL retain discrete timeline clips and editable camera, component and character movements while keeping the Mandarin, captions and music aligned.

#### Scenario: Scrub and revise one shot
- **WHEN** a user scrubs to a selected shot and approves an edit to one object
- **THEN** the selected object is updated at the intended scope
- **AND** undo restores the original without retiming narration, music or unrelated clips
