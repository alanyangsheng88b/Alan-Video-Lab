## ADDED Requirements
### Requirement: V10 localized geometry preserves the project contract
The application SHALL use actual mesh and shape deltas in V10 and retain the V9 rig and existing viseme tracks.
#### Scenario: Reviewing V10 from multiple angles
- **WHEN** the owner opens the V10 staged sample
- **THEN** the existing editable studio shows actual Alan geometry and enables neutral, all twelve expressions, frontal, oblique, side and detail framing.
#### Scenario: Speaking and animating at the same time
- **WHEN** the playhead moves through the authored narration, a mixed expression or a saved timeline
- **THEN** supplied viseme curves and existing edit semantics remain unchanged, with continuous seekable runtime performance.
### Requirement: Private V9 and original design comparison
The owner-only example SHALL show the authentic V9 asset under the same portrait controls as V10, with original reference art offered separately as a comparison.
#### Scenario: Enable live comparison
- **WHEN** the owner enables V9 review and changes frame, expression or pose strength
- **THEN** both genuine model previews use matched controls without overwriting the actor or project.
#### Scenario: Access without private permission
- **WHEN** an unauthenticated guest requests an example, model or the art asset
- **THEN** the preview and owner assets are unavailable; neither raw model nor art is committed to the public repository.
### Requirement: Independent release and testability
V10 SHALL be built from an independent branch and privately deployed with test evidence while preserving existing releases.
#### Scenario: Regression check
- **WHEN** the V10 candidate is evaluated for release
- **THEN** the existing suite remains intact and the private build is checked for provenance, asset integrity and genuine editability.
