## ADDED Requirements

### Requirement: Readable compact recording panel
The shell SHALL lay out help and status at full width and align the joystick with touch-sized directional buttons.

#### Scenario: A narrow phone
- **WHEN** a user opens recording at 320 or 390 CSS pixels wide
- **THEN** help occupies at least 85% of the panel, buttons are at least 44px each way and the native disclosure still toggles

### Requirement: Direct clip inspection
The shell SHALL keep clip timing reachable without scrolling through AI or advanced blend controls.

#### Scenario: Adjust an inserted action
- **WHEN** the user inserts an action, opens the inspector, changes duration, visits scene objects and AI and returns to timing
- **THEN** the project duration reflects that edit and the same duration remains visible after a desktop resize

#### Scenario: Expanded blending options
- **WHEN** the clip has a non-linear animation section with its own inputs
- **THEN** the following Three.js disclosure starts below the last property control and does not overlap it
