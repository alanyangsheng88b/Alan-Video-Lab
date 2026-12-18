## ADDED Requirements

### Requirement: Local model audit
The command SHALL inspect only local self-contained GLB data and report actual joint compatibility, distinct moving facial channels and measured deformations without modifying assets.

#### Scenario: Named targets do not imply coverage
- **WHEN** a mesh repeats a target, supplies an empty placeholder or spans an existing channel across multiple primitives
- **THEN** the report distinguishes duplicate slots, empty geometry, shared bindings and identical shapes without counting extra canonical channels

#### Scenario: Subject-relative and mixed poses
- **WHEN** a supported model has facial motion
- **THEN** the report measures displacement, side distribution and sampled mixed-pose bounds separately from any claim about contacts or artistic quality

#### Scenario: Input isolation
- **WHEN** the input is malformed or contains an external resource
- **THEN** the command refuses it without resolving URLs or changing the file

#### Scenario: Equal joint count does not imply compatibility
- **WHEN** a candidate has 65 joints but a different joint or bind pose
- **THEN** the audit does not certify it as an original-rig match
