## ADDED Requirements
### Requirement: Contextual desktop annotation
The main Claude desktop inspector SHALL open with clip context while annotation remains available via its existing tab. Opening and leaving annotation view shall only change view state.

#### Scenario: Edit then annotate using the same project
- **WHEN** a desktop creator selects a clip and requests annotation
- **THEN** the existing native annotation tools open, and the clip stays selected
- **AND** Escape returns focus to the tab without changing clips
- **AND** legacy annotation and short mobile layouts retain their existing entry points.
