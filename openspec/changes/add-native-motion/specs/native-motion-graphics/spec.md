## ADDED Requirements
### Requirement: Declarative native motion
The editor SHALL store native motion in versioned SceneIR and use the existing project clock and history.

#### Scenario: Edit and restore a template
- **WHEN** a user inserts a motion template and changes its text, settings or animation keys
- **THEN** the main preview SHALL reflect the change and saved projects SHALL reopen with the same motion values and timing

#### Scenario: Read an earlier project
- **WHEN** an existing SceneIR v1 or v2 project omits motion
- **THEN** the scene SHALL retain its previous interpretation without adding an implicit motion track

### Requirement: Independent editing and rendering
Browser editing and local exporting SHALL NOT require a Dot session, ChatGPT login, AI provider, or plugin connection.

#### Scenario: No external network
- **WHEN** the compiled app is served on loopback in a fresh browser with external requests blocked
- **THEN** a user SHALL be able to add, edit, seek, save, reopen and export a native project with a supported browser codec

#### Scenario: Unsupported content in the standalone Canvas renderer
- **WHEN** a request to the CPU-only service includes 3D or unsupported external media
- **THEN** the service SHALL reject it rather than producing an incomplete video
