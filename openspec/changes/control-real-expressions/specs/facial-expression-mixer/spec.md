## ADDED Requirements

### Requirement: Genuine expression support
The studio SHALL distinguish unavailable poses and optional omissions based on actual bound targets.

#### Scenario: A missing or zero target
- **WHEN** the rig lacks the defining motion for a named pose
- **THEN** the engine refuses to author that pose and does not count the absent target

#### Scenario: A real one-sided control
- **WHEN** the author keys a subject-relative left control at local time
- **THEN** the opposite side, recorded curves and other sample times are preserved on validation and extraction

### Requirement: Bounded facial combinations
The presenter SHALL sample authored controls deterministically with imported tracks, speech and blinking.

#### Scenario: Opposing lids
- **WHEN** a full blink and a wide or squint control coincide
- **THEN** the closed eyelid is not displaced by the opposing shape

#### Scenario: Strong speech and emotion
- **WHEN** an authored expression and strong visemes coincide
- **THEN** the mouth motion stays within a shared deformation budget without rewriting speech keys

#### Scenario: A silent pose receives narration
- **WHEN** a compatible actor receives narration or authored mouth capture after a silent open-mouth pose
- **THEN** the accent stops contributing without changing recorded coefficients or timing
