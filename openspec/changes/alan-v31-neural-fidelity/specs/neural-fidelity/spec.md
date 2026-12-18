## ADDED Requirements

### Requirement: Fidelity promotion shall require visual evidence
The system SHALL keep candidate geometry, texture and animation distinct from released defaults until independent same-input review confirms quality, including side views, accessory separation and appearance under motion.

#### Scenario: A finer mesh still loses face or garment structure
- **WHEN** a candidate adds triangles or source color detail but face, apparel, visible accessories, or off-angle geometry are worse
- **THEN** the candidate shall not replace the existing defaults, and the recorded result shall describe the regression without a composite quality score.

#### Scenario: Texture projects only onto observed pixels
- **WHEN** single-image texture projection is used
- **THEN** it shall preserve the source mesh and distinguish observed projection from inferred/backfacing regions.

### Requirement: Owner-operated upload is fail-closed
The application SHALL require authenticated same-origin access and explicit consent, show actual job status, verify the returned artifact, and purge source images at terminal status.

#### Scenario: Static preview has no Worker
- **WHEN** no available compatible private Worker exists
- **THEN** uploading shall remain disabled and the UI shall not substitute an old character or imply animation support.
