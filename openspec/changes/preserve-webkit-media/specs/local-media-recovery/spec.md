## ADDED Requirements

### Requirement: Atomic recovery for local media
The editor SHALL preserve bytes and file metadata when native IndexedDB File preparation fails, without reporting success before commit.

#### Scenario: Limited media and explicit Blob preparation failure
- **WHEN** local media total at most 32 MiB and the native Blob/File preparation fails
- **THEN** the editor tries at most one binary transaction and reconstructs the same File on reload

#### Scenario: Other failures
- **WHEN** a write is aborted or the byte conversion exceeds the limit
- **THEN** the editor reports failure and does not overwrite the last successful snapshot with a partial project
