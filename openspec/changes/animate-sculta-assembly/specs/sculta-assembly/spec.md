## ADDED Requirements

### Requirement: Editable Scientific CAD scene
The editor SHALL retain separately named, dimensionally checked parts and ordinary scene tracks for approved Sculta teaching assemblies.

#### Scenario: Preview and append
- **WHEN** the owner previews a valid assembly and explicitly appends it
- **THEN** preview leaves the project intact and append adds one generated shot at the end with stable node names, millimetre metadata, source parameters and digest

#### Scenario: Edit and restore
- **WHEN** the owner scrubs an animated cut, splits the shot, undoes or reloads it
- **THEN** the original timeline, animation offset and independently editable scene parts survive without a Sculta server

#### Scenario: Invalid or stale result
- **WHEN** an invalid, tampered, incompatible or stale result reaches the adapter
- **THEN** the live project remains unchanged and a localized error explains the refusal
