## ADDED Requirements

### Requirement: One native workflow
The studio SHALL provide home, guided production, a tool-specific workspace and professional editing without maintaining divergent copies of the current timeline.

#### Scenario: Start or resume from home
- **WHEN** an editor starts a new project or selects a saved project
- **THEN** the corresponding document opens without overwriting other local projects
- **AND** they can navigate back to their project without clearing in-progress content

#### Scenario: Discover and use a professional module
- **WHEN** an editor selects a module from the professional workspace
- **THEN** its actual controls operate against the current project or show why an action cannot run
- **AND** navigating modules alone does not change the timeline

### Requirement: Truthful execution mode
The studio SHALL distinguish browser editing from a verified connected executor and SHALL NOT submit a Cloud job based solely on mode selection.

#### Scenario: No verified connection
- **WHEN** an editor visits home without an active authorized Local Worker or Cloud bridge
- **THEN** the studio does not label that environment connected
- **AND** browser editing remains usable without AI

### Requirement: Preserve historical projects and assets
The upgrade SHALL maintain historical editor links and keep private character assets protected.

#### Scenario: Open a portable project
- **WHEN** a valid legacy or current JSON document is opened
- **THEN** the editor opens the existing project, reports success, and retains media relink instructions
- **AND** unknown schema versions cannot silently replace the active project
