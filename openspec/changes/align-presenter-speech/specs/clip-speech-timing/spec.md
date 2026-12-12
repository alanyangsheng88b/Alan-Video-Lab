## ADDED Requirements

### Requirement: Clip-relative Mandarin timing
The editor SHALL treat imported seconds as relative to the selected visible actor clip and preserve source keys outside it.

#### Scenario: Split or trimmed actor
- **WHEN** an imported word begins at 0.4 s on the second clip after a five-second split
- **THEN** its onset is at source 5.4 s, with silence in the specified gaps and no interference from a previous speech estimate

#### Scenario: Invalid import
- **WHEN** an interval exceeds the selected material or the replacement exceeds the scene key budget
- **THEN** the previous animation remains intact and an actionable error is shown

### Requirement: Local recording pauses
The editor SHALL allow the creator to apply a measured audio activity gate to the selected actor without changing the authored visemes or claiming phoneme detection.

#### Scenario: Timed recording
- **WHEN** the creator calibrates using one overlapping track-5 recording
- **THEN** the gate respects both clips' offsets, closes during measured quiet gaps, and survives save and reload

#### Scenario: Ambiguous recording
- **WHEN** no suitable recording or more than one overlapping narration clip is present
- **THEN** calibration reports the limitation without modifying the animation
