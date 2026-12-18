## ADDED Requirements

### Requirement: Evidence-backed character assets
The release SHALL distinguish actual geometry, materials and vertex deformation from names, textures and nominal control count.

#### Scenario: Comparing character precision tiers
- **WHEN** the creator compares supported precision tiers
- **THEN** the studio retains pose, expression and wardrobe, and the artifact report measures actual topology, textures and resource costs without classifying a texture-only variant as a new geometry tier

#### Scenario: Testing the core expressions
- **WHEN** QA checks the twelve core expressions against the approved character sheet
- **THEN** QA inspects actual rendered multi-view output and records visible defects and unverified cases instead of treating successful bindings as likeness acceptance

### Requirement: Preserve editable character workflow
The studio SHALL retain existing scene, project and animation functionality and present only connected, usable controls.

#### Scenario: Removing and replacing independently skinned apparel
- **WHEN** the creator changes an available garment
- **THEN** only that supported apparel part changes, and the resulting state is reversible and reflected in playback

#### Scenario: Original assets keep their access boundary
- **WHEN** a private candidate is built
- **THEN** the project does not publish the supplied reference or restricted character files to a public branch or overwrite an existing preview
