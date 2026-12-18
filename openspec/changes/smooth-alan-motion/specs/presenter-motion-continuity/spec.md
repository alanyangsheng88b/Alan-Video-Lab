## ADDED Requirements

### Requirement: Looping gesture clocks
The presenter SHALL interpolate an authored wave or jump across a cycle boundary without playing the full previous cycle in reverse.

#### Scenario: Wave wrap
- **WHEN** seeking halfway between a 1.8 s wave sample and its next 0 s sample
- **THEN** the action stays at the end of the outgoing wave, rather than returning to the high pose

### Requirement: Crossfade and wrist continuity
The presenter SHALL retain outgoing gesture, stance and automatic look direction at the start of a motion crossfade, and avoid sudden palm inversions during natural running.

#### Scenario: Natural performance
- **WHEN** stepping into each mode boundary of the 30 s take
- **THEN** the outgoing body pose is continuous, including the planted feet, fingers and automatic attention

#### Scenario: Nonlinear seeking
- **WHEN** jumping forward and back to the same frame
- **THEN** the sampled bone positions and hand orientations match without playback history

#### Scenario: Running arms
- **WHEN** a running forearm swings through forward alignment
- **THEN** its palm does not flip between successive frames
