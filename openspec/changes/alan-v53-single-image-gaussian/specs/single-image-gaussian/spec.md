## ADDED Requirements

### Requirement: Explicit, separate single-image inference
The studio SHALL keep neural Gaussian generation, G4, TripoSR, and file import distinct, with no automatic substitution.

#### Scenario: Provider unavailable
- **WHEN** the same-origin response does not report a configured supported provider
- **THEN** single-image generation is disabled with an explanation
- **AND** manual viewer/import and the previous generation modes remain available

#### Scenario: Selecting a new file
- **WHEN** the visitor selects a supported photo without clicking Generate
- **THEN** no image bytes are submitted

### Requirement: Input-bound native display and export
The studio SHALL validate exact upload and result SHA-256 receipts, expected provider and bounded Gaussian PLY before considering the result displayed.

#### Scenario: Worker produces an authentic result
- **WHEN** a verified same-origin provider returns valid PLY for the submitted image
- **THEN** the studio passes the checked bytes to the native dock without another file picker
- **AND** provides unchanged source export and an explicit local saving action

#### Scenario: Asset is invalid
- **WHEN** the worker fails or returned hashes, type, sizes or native render admission do not match
- **THEN** no successful generation or native display is claimed
- **AND** the studio does not replace it with an older fixture

### Requirement: Distinct experimental milestones
Reports SHALL record authorized-provider inference separately from protocol fixtures, reconstruction fidelity, and animation.

#### Scenario: Research only or unverified provider
- **WHEN** no suitable engine is independently verified with freshly submitted inputs
- **THEN** the studio and release report do not claim completed image-to-3DGS
