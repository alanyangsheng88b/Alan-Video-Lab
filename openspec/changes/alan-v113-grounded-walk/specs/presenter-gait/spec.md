## ADDED Requirements

### Requirement: Grounded short-proportion walk
The character studio SHALL compile a deterministic, editable walk whose sole contact is expressed in world space throughout roll, load and release.

#### Scenario: Adjusting stride
- **WHEN** a creator changes step length without changing cadence
- **THEN** the traveled root distance changes but step phase and authored gestures retain their timing

#### Scenario: Testing a shoe
- **WHEN** a shoe rolls from heel through full plant to toe-off
- **THEN** its support point remains on the floor, the free end clears the floor, and visual inspection uses the actual skinned shoe

#### Scenario: Returning to a saved take
- **WHEN** the scene is reopened or sampled out of order
- **THEN** the same pose and planted points are recovered without a stateful integrator, and old unmarked takes remain unmodified
