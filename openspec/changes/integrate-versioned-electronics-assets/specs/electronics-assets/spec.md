## ADDED Requirements
### Requirement: Separately staged assemblies
A versioned electronic assembly SHALL retain its source hierarchy, materials and identity, and SHALL load only from the same-origin authorized deployment with verified bytes and SHA-256.
#### Scenario: A saved assembly points to different bytes
- **WHEN** a user's saved scene hash differs from the staged model
- **THEN** loading stops with an explicit error instead of substituting either exhibit
### Requirement: Reusable timeline assets
The asset shelf SHALL expose both independently selectable candidates and provide real 3D preview and native 3D timeline insertion.
#### Scenario: Reopen a project
- **WHEN** a project with a pinned assembly is saved and reopened on an authorized deployment
- **THEN** its asset identity, transform, scene duration and assembly animation are restored
### Requirement: Honest lesson export
A lesson SHALL compose the actual 3D asset, native subtitles and clearly attributed Mandarin narration through the application's renderer.
#### Scenario: A renderer lacks a required codec
- **WHEN** the configured codec is unavailable
- **THEN** the app reports the limitation and does not substitute an unrelated or prerendered video
