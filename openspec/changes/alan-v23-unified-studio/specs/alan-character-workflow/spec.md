## ADDED Requirements

### Requirement: One progressive character workbench
The workbench SHALL preserve the loaded character and real-time viewport while the user switches between generation, model editing, materials, skeleton, expressions, animation and export.

#### Scenario: First-time generation
- **WHEN** a first-time user opens the workbench and chooses a local picture or a bundled demo
- **THEN** the simple mode shows generation presets, precision and the primary generate action without showing the advanced parameters

#### Scenario: Inspect professional settings
- **WHEN** the user requests a supported mesh budget or fabric texture size
- **THEN** the generated and exported asset reflects the applied choices or clearly reports a budget conflict without removing the rig and shape controls

### Requirement: Scoped editable local refinements
The workbench SHALL restrict instructions to the supported local editing grammar and retain the unmodified actor geometry during a wardrobe correction.

#### Scenario: Prevent an unintended edit
- **WHEN** a garment edit targets a locked garment or uses an unsupported instruction
- **THEN** the workbench rejects the instruction without changing model geometry or sending an image to another service

#### Scenario: Reopen an explicitly saved wardrobe recipe
- **WHEN** the same source picture is used in a later session and a matching local recipe is restored
- **THEN** the supported wardrobe, visibility and color changes are restored without persisting the original image
