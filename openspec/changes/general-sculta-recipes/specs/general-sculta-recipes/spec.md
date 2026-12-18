## ADDED Requirements

### Requirement: Restricted construction
The model service SHALL accept typed millimetre solids, simple extrusions and monotonic capped revolutions with finite constructive operations.

#### Scenario: Valid recipe
- **WHEN** an independent plate and bushing are requested
- **THEN** the compiler emits deterministic operations and stable names in the pinned Sculta dialect

#### Scenario: Unsupported or unsafe input
- **WHEN** a user submits raw source, unknown fields, malformed dimensions or an invalid profile
- **THEN** the input is rejected before invoking any provider

### Requirement: Scoped consent
The studio SHALL apply a proposal only on matching revision, target and explicit approval.

#### Scenario: One selected part
- **WHEN** only one named solid is approved
- **THEN** unrelated solids remain unchanged and the previous draft can be restored
