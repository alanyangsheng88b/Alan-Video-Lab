# Neural reconstruction
## ADDED Requirements
### Requirement: Launch controls are evidence based
The worker SHALL keep unavailable models disabled and SHALL enforce existing authorization and upload constraints.
#### Scenario: GPU settings lack a verified hard ceiling
- **WHEN** no approved GPU provider with bounded billing is installed
- **THEN** high-quality and Ultra submission is not accepted.
### Requirement: Independent asset use
A portable asset SHALL declare exactly which members and capabilities are present and verify the content against the manifest.
#### Scenario: Standard CPU result without animation
- **WHEN** a static CPU GLB is exported
- **THEN** consumers can reload it offline and no rig or dynamic Gaussians are represented as present.
