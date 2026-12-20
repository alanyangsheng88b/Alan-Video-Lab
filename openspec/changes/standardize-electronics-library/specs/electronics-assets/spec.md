## ADDED Requirements

### Requirement: Official catalog and archival identity are independent
The default catalog SHALL show verified active records, not legacy creator-specific records. Archived records SHALL remain resolvable by exact ID, version, and SHA-256.

#### Scenario: Reopen an existing project
- **WHEN** a project references either prior ESP32 record
- **THEN** resolve the original immutable record and fail explicitly if it cannot be verified

#### Scenario: Find the new board
- **WHEN** a user searches ESP32 after canonical release
- **THEN** show one verified canonical board and do not list the creator-specific archives

### Requirement: Scientific representation has claim-level provenance
The asset registry SHALL identify evidence for each claim and support separate exact physical geometry and display exaggeration.

#### Scenario: Display a typical internal structure
- **WHEN** a user selects a typical or educational cross-section
- **THEN** display its classification and cite its source without presenting it as measured or simulating undisclosed behavior
### Requirement: Validated batches follow the standing private release authorization
The Alan Video Lab project SHALL release ready batches through main and the existing owner-only channel under its recorded standing owner authorization. Required exact-version CI, real operation, asset integrity, historical compatibility, and rollback gates SHALL NOT be skipped. A different audience, channel, budget, or project SHALL NOT be inferred from this authorization.

#### Scenario: A ready batch does not wait for later devices
- **WHEN** the batch passes its required gates and the standing authorization is still valid
- **THEN** merge main, build the formal package, deploy to the same private Site, verify actual live use and record the release without waiting for unrelated devices or repeat approval

#### Scenario: A release gate fails or production regresses
- **WHEN** required verification fails, or the live batch suffers a serious regression
- **THEN** do not switch on preflight failure; on live regression restore the prior verified release, verify it, and retain auditable source history and the next corrective action
