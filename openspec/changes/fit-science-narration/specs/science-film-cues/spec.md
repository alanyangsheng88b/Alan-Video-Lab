## ADDED Requirements

### Requirement: Valid local science durations
The generator SHALL produce a valid scene, aligned editable presenter and caption tracks, and matching narration cues for every built-in topic at whole-second durations between 6 and 60 inclusive.

#### Scenario: Exact endpoint
- **WHEN** generating a 31-second GaN film
- **THEN** all camera, signal and gate sample times are inside the scene and the exported final cue ends at 31 seconds

#### Scenario: Compact storyboard
- **WHEN** a longer preset would exceed six displayed characters per second in a shot
- **THEN** the generator uses a shorter coherent Chinese explanation without truncating a sentence or losing a track

#### Scenario: Original full-length film
- **WHEN** generating the 60-second GaN preset
- **THEN** the original eight narration and camera beats remain available for editing
