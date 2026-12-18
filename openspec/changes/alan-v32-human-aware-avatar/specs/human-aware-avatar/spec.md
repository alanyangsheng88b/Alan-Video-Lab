## ADDED Requirements

### Requirement: Optional alternate view has explicit consent
The private server SHALL accept one optional alternate image only when enabled by its operator and both images are explicitly approved for processing.

#### Scenario: Owner uploads a front and rear reference
- **WHEN** the operator enables the feature and a user submits an authorized front and distinct rear view
- **THEN** the service shall independently normalize and hash both inputs, return an artifact only after both registered views appear in its receipt, and purge both originals on success, cancellation or rejection.

#### Scenario: Extra source cannot be aligned
- **WHEN** source bytes are duplicate or the requested view cannot be aligned reliably
- **THEN** the service shall reject the pair rather than silently ignore the view or invent mesh changes.

### Requirement: Parts and materials preserve independent review
Candidate geometry, material and animation changes SHALL be kept auditable and not replace the default unless same-camera visual review accepts them.

#### Scenario: Fixed lighting hides defects
- **WHEN** the review changes view or lighting
- **THEN** the viewer shall display the actual artifact under the selected camera and light, not swap to authored stills or change its source geometry.
