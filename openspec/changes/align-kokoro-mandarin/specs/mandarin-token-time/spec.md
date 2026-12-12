## ADDED Requirements

### Requirement: Same-pass Mandarin token timing
The local adapter SHALL produce timing and audio from the same inference, verify matching PCM, and reject mismatches.

#### Scenario: Synthesized Mandarin
- **WHEN** the model returns audio and integral per-token durations
- **THEN** duration frames cover the complete native recording and drive only existing viseme channels

#### Scenario: Wrong recording
- **WHEN** the checksum, sample count, format or voice is incompatible
- **THEN** no event-derived curve is returned

#### Scenario: Measured pauses
- **WHEN** the synthesized signal is quiet between phrases or padded at the end
- **THEN** the resulting speech gate closes the mouth rather than extending a vowel across silence
