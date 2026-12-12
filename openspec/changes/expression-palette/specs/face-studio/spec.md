## ADDED Requirements

### Requirement: Model-aware expression palette
The face workspace SHALL present twelve clearly labeled gestures with distinct vector icons. Missing, stationary and externally controlled targets SHALL NOT become editable merely because a channel name exists.

#### Scenario: Inspect the default model
- **WHEN** the user enters the face workspace on a phone and selects the built-in actor
- **THEN** all twelve presets remain visible within the panel width, smile is usable, and a one-eye wink is unavailable

### Requirement: Independent channel keyframes
The face editor SHALL expose genuine available controls, apply each edit through project history and keep the existing live face crop and timeline authoritative.

#### Scenario: Edit an imported shape
- **WHEN** a local model with a moving jaw and stationary eyelid is loaded, the creator keys a jaw value, navigates and removes the key, then undoes the removal
- **THEN** the jaw value returns at the same time, the eyelid remains disabled and subsequently importing a jaw motion track takes priority
