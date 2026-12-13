## ADDED Requirements

### Requirement: Capture a precise editor review mark
The editor SHALL record drawn or written review feedback with normalized viewport coordinates, a timeline frame/time reference, and the explicitly selected stable object or clip ID when available.

#### Scenario: Review survives a layout change
- **WHEN** a reviewer marks the displayed frame and then resizes the editor
- **THEN** the mark remains anchored to the corresponding frame coordinates and its target identifier and frame are unchanged

### Requirement: Review scoped structured proposals
The editor SHALL validate revision and operation scope before previewing a proposal and SHALL require explicit acceptance before applying it to the shared editor state.

#### Scenario: Accept a scoped subtitle change
- **WHEN** a current proposal changes only the marked subtitle clip according to review
- **THEN** the editor shows the previous and proposed values without committing, accepts only when requested, preserves unrelated content, and permits shared undo

#### Scenario: Reject an out-of-scope or stale proposal
- **WHEN** a proposal targets unmarked content or was generated before the project changed
- **THEN** the editor reports the rejection and no part of that proposal is applied

### Requirement: Open an editable owner-only example
When the authorized preview package is present, the editor SHALL offer its complete editable model, video timeline, narration and music without requiring external asset import.

#### Scenario: Play without replacing another project
- **WHEN** an authorized reviewer opens the preview and presses Play on the sample
- **THEN** its scene and audio play together and the existing ordinary autosave remains separate
