## ADDED Requirements

### Requirement: Guided portrait expression studio
The editor SHALL show real facial geometry, available expression presets, adjustable strength and timing, and an editing route for the current Alan clip.

#### Scenario: Audition an expression
- **WHEN** a user selects a supported preset
- **THEN** the real character visibly changes in the portrait and no project edit occurs before adding or updating the interval

#### Scenario: Model capability differs
- **WHEN** a model does not support the required facial geometry
- **THEN** the UI identifies that limitation and does not commit a misleading expression

### Requirement: Non-destructive and scoped expression layering
The workspace and structured review SHALL write scoped expression intervals without replacing speech timing, source model, or imported facial capture.

#### Scenario: Edit and revert a spoken expression
- **WHEN** a user adds a timed expression to a speaking actor then undoes and redoes it
- **THEN** the expression can be toggled without modifying the original authored visemes, audio or other tracks

#### Scenario: Review a group-limited marked edit
- **WHEN** a proposal targets an identified actor, a legal frame range and one group of facial controls
- **THEN** the effect is confined to those controls and frames, displays before and after, and is committed only when accepted
