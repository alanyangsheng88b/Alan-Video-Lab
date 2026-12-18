## ADDED Requirements

### Requirement: Deterministic scientific CAD generation
The system SHALL identify the engine version and generate named, dimensioned geometry from bounded source parameters, returning verified formats only.

#### Scenario: Generate the teaching package
- **WHEN** a user opens the MOSFET example or submits a supported reviewed dimension
- **THEN** the stable assembly parts and metric units remain recognizable, and the user can distinguish real engine output from animation-only transformations

### Requirement: Reversible scoped CAD changes
The system SHALL validate and review versioned operations before applying them, and SHALL preserve unrelated project content.

#### Scenario: Refuse a stale or invalid edit
- **WHEN** a proposal references an older revision or includes unsafe geometry arguments
- **THEN** the operation is refused with a visible reason and the previously rendered project remains intact

### Requirement: Independently operable preview and providers
The owner-only preview SHALL expose an editable built-in example without a Mac dependency, and SHALL distinguish verified live and fallback modeling paths.

#### Scenario: Run without a local service
- **WHEN** the editor is opened on a phone without the local connector
- **THEN** the user can open, edit and animate the sample and see which engine operations require an available provider
