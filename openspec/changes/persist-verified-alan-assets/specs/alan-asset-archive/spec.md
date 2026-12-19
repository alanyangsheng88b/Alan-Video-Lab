## ADDED Requirements

### Requirement: Versioned source identity
The system SHALL preserve an immutable source ID, release tier, SHA-256, measured capabilities, access restrictions, source and rollback for each approved model.

#### Scenario: Release bytes differ
- **WHEN** the authorized bytes do not match the locked release ID or geometry support
- **THEN** the model is not applied and no other model is silently replaced

### Requirement: Authorized independent playback
The system SHALL permit authorized browsers to load the exact approved bytes without the Mac and SHALL deny the same path to anonymous requests.

#### Scenario: Browser is authorized and Medium is archived
- **WHEN** the viewer opens the asset workspace and selects the verified Medium
- **THEN** it uses the same-origin authorized file, verifies its pinned SHA and loads the original rig

#### Scenario: Resource is unavailable
- **WHEN** the host denies access or the model does not exist
- **THEN** the UI explains the result and gives an explicit retry or local source option

### Requirement: Evidence and no automatic billing
The system SHALL distinguish observed archival and runtime evidence from blocked or unknown states and SHALL NOT provision a billable resource automatically.

#### Scenario: Archive quota or authorization absent
- **WHEN** the account cannot establish authorized free archival
- **THEN** publication remains blocked and the registry identifies a pending archival state
