## ADDED Requirements

### Requirement: Precise non-destructive feedback
The editor SHALL store review marks separately from film content with normalized points, exact frame and target identity.

#### Scenario: Draw on the fitted monitor
- **WHEN** a user points, drags, changes viewport dimensions or edits text
- **THEN** the mark remains aligned to the rendered picture rather than letterboxing and is not written to the output canvas

#### Scenario: Localized handoff
- **WHEN** the user explicitly sends a marked range to the assistant
- **THEN** the packet identifies the active clip, track, optional target, inclusive frame scope, fps and request, without accepting a proposed edit

#### Scenario: Project lifecycle
- **WHEN** annotations are changed, undone, redone, saved or reopened
- **THEN** the metadata follows the same project history, and malformed input cannot replace the open project
