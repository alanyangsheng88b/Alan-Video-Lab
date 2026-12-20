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