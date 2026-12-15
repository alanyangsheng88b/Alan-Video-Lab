## ADDED Requirements

### Requirement: Committed current-source lineage
The avatar desk SHALL distinguish a bundled sample image, locally uploaded image and existing GLB or AGB pair. For generated avatars, the UI and exported provenance SHALL refer to the same committed input, settings and artifact.

#### Scenario: Replace a photo during work
- **WHEN** a user selects a different picture while an analysis or generation request is pending
- **THEN** the older task cannot repopulate the confirmation, viewer or export button

#### Scenario: Try a sample
- **WHEN** a bundled reference picture is selected
- **THEN** the desk analyzes that reference and waits for confirmation before generating new geometry, without loading an existing actor

#### Scenario: Export the current generated actor
- **WHEN** the user downloads a GLB or paired archive from a committed source
- **THEN** the locally downloadable receipt records the input digest, analysis and settings digests, and actual geometry, material, texture and artifact digests without source-image bytes

### Requirement: Acknowledge uncertain visible garment evidence
The avatar desk SHALL display unknown or ambiguous observations and allow review of the supported garment categories before generation. Geometry optimization SHALL not certify identity, garment texture, hidden surfaces or garments it cannot compare.

#### Scenario: Unknown clothing or possible slot conflict
- **WHEN** the source does not provide a reliable garment category or the garment conflicts with the generated or confirmed slot
- **THEN** the desk exposes the limit rather than hiding it in a composite score, and any permitted refinement remains scoped to reliably comparable regions
