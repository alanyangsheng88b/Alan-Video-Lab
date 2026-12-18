# Blender plus browser cloth

## ADDED Requirements

### Requirement: Original actor remains authoritative
Offline asset preparation SHALL preserve the original asset digest, 65-bone topology contract and 52 face-channel identifiers. No compatibility claim may be based on placeholder shapes.
#### Scenario: Reuse a Video Lab project
- **GIVEN** a historic G4 project and the original private model
- **WHEN** the user opens the hybrid preview
- **THEN** the old editor still loads the pinned actor without using a new unverified replacement rig

### Requirement: Real geometric cloth and held actor motion
A live preview SHALL deform independent fabric vertices using compliance, inertia and contact, with visual material distinct from physical material. Comparisons SHALL use the same motion and disclose unsupported contacts.
#### Scenario: Hand presses on shorts
- **GIVEN** the same actor and scripted pose in the comparison modes
- **WHEN** the hand presses near the fabric
- **THEN** the cloth solver reports its own deformation and any residual rather than improving the score by moving the hand, hiding garment or changing body scale

### Requirement: Offline evidence provenance
Rendered images, editable assets and verification receipts SHALL distinguish native Blender, independent browser and measured versus inferred source data.
#### Scenario: Review Blender against browser output
- **GIVEN** an actual Blender output and an instrumented browser capture
- **WHEN** evidence is staged for the owner
- **THEN** both renderers, test fixture provenance and metric scope are labeled and no source video, credentials or private assets enter public source control
