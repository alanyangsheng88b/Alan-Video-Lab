## ADDED Requirements

### Requirement: Distinguish editing from persisted project state
A manual project save SHALL invalidate old success feedback immediately and report local success only once its own transaction completes.

#### Scenario: Save a camera drag and reopen
- **WHEN** a user changes, drags and saves a camera keyframe
- **THEN** the camera edit feedback cannot be mistaken for completed persistence
- **AND** reloading after save confirmation restores all camera track data exactly

### Requirement: Recover from aborted project writes
The editor SHALL report a transaction abort as a failure and allow subsequent saves to proceed.

#### Scenario: Aborted write after a successful put
- **WHEN** a project transaction aborts after its put request succeeded
- **THEN** the editor reports failure, re-enables Save and allows a successful retry
