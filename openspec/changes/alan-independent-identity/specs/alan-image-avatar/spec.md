## ADDED Requirements

### Requirement: Independent identity geometry
The studio SHALL expose an independent CPU geometric reconstruction route separate from G4 template fitting and SHALL identify which dimensions and structures are inferred.

#### Scenario: Different features in two accepted photographs
- **WHEN** an owner generates characters from two inputs with different accepted face or apparel cues
- **THEN** their derived surface geometry or garment part structures differ
- **AND** the independent route does not load the G4 exterior or G4 morph deltas

#### Scenario: Side reference is provided
- **WHEN** an additional side image yields usable proportions
- **THEN** its measured geometry cue is applied and reported separately from inferred depth
- **AND** hidden or unaligned detail is not claimed as observed

### Requirement: Truthful interchange
The independent route SHALL export normalized skin weights, published Alan bone names, actual nonzero facial shapes and motions without labeling unimplemented channels as original G4 shapes.

#### Scenario: Review of an exported model
- **WHEN** an owner downloads an independent character
- **THEN** the receipt names its reconstruction method, supported channels and any pose or apparel limitations
- **AND** the file can be opened without the source picture or online inference services
