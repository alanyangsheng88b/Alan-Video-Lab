## ADDED Requirements

### Requirement: Look adjustments are typed and reversible
A proposal SHALL modify only allowlisted, finite parameters of the exact marked part or lighting rig and SHALL use the native review and undo history.

#### Scenario: Adjust a CAD part
- **WHEN** a complete shot is explicitly marked on an existing object and its material change is accepted
- **THEN** only the requested base factors change and geometry, CAD provenance, neighboring clips, annotations and curves remain identical

#### Scenario: Adjust a light
- **WHEN** a reviewed three-point light change is committed
- **THEN** the native controls and renderer use the same independent gains with no accumulation across frames
- **AND** omitted gains are unity and undo restores the old rig

#### Scenario: Refuse unsupported scopes
- **WHEN** a partial mark, stale target, wrong track, out-of-range parameter or cross-target operation tries to change a static look
- **THEN** the proposal is refused without rewriting the mark, changing any clip or creating an undo entry
