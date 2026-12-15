## ADDED Requirements

### Requirement: Dynamically bound character appearance
The workbench SHALL keep the rigged mesh as the editable source of truth and render the optional high-fidelity appearance as mesh-triangle-bound Gaussian samples.

#### Scenario: Preview an animated expression
- **WHEN** the user switches to the Gaussian or Hybrid representation and plays a supported clip
- **THEN** the appearance follows the current deformed mesh and does not change the editable animation state

#### Scenario: Move the character to a fresh browser session
- **WHEN** a matching local GLB and Gaussian package is opened
- **THEN** the viewer verifies hashes and attachment topology, retains the original rig, and does not retrieve any personal image or outside model resource
