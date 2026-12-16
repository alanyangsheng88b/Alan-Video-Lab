## ADDED Requirements
### Requirement: Intentional retention of changed narration
The application SHALL distinguish audio coverage from narration freshness and preserve the original waveform until an explicit replacement is applied.
#### Scenario: Retain the existing voice for an edited caption
- **WHEN** a user edits an already voiced caption
- **THEN** the native project retains the audio and identifies the narration as pending
- **AND** intentional retention is tied to the applicable project state, not treated as a replacement or phoneme alignment.
### Requirement: Audition an actual post-processed WAV
The Voice workspace SHALL keep audio audition separate from a single bounded edit to the native timeline.
#### Scenario: Modify timing with a local recording
- **WHEN** a user changes audio pacing or adds explicit silence and prepares a fitting sentence candidate
- **THEN** the candidate used for comparison is the processed sound
- **AND** an explicit transaction publishes the candidate without overwriting neighbors or bypassing locks.
#### Scenario: Timing does not fit
- **WHEN** the candidate contains content beyond the available caption range
- **THEN** the operation fails without clipping or mutating the source.
