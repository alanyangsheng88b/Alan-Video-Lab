# Alan V5.3 native asset viewer

## ADDED Requirements

### Requirement: Verified local assets
The V5.3 studio SHALL preserve the exact original binary Gaussian asset. A compatible desktop session SHALL be able to load and display a verified million-splat fixture without an automatic irreversible reduction.

#### Scenario: Million-splat import
- **WHEN** a user locally selects a valid million-splat asset within supported budgets
- **THEN** the viewer shows its decoded count, renders it, and reports quality and asset status without uploading the file

#### Scenario: Invalid or excessive input
- **WHEN** an asset is incomplete, malformed or exceeds the declared resource budget
- **THEN** the viewer reports why and never reports partial input as a completed import

### Requirement: Safe native integration
The new viewer SHALL preserve the existing six-studio routes. It SHALL not ship any SHARP-derived assets, controlled research checkpoints, or private user photographs.

#### Scenario: Unsupported platform
- **WHEN** the selected renderer or device cannot load the chosen asset
- **THEN** the UI describes the limit and offers only supported functionality; unsupported modes do not appear to produce results
