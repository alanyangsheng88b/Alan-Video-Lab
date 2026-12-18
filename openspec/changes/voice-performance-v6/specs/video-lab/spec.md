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

### Requirement: Continue editing when a Mac is unavailable
The editor SHALL keep user-supplied recordings and verified project media usable without a Mac, AI provider or cloud-voice request.
#### Scenario: Recordings already exist
- **WHEN** the Mac is unavailable and a user has a local recording
- **THEN** the user can choose, audition, and apply that recording without switching voice providers
- **AND** reopening the project on another device requires the original referenced media, not JSON alone.
### Requirement: Give cached audition frames a timely paint opportunity
The audition scheduler SHALL allow cached frames to present while GPU work is congested without lowering output quality or blocking user-driven seek, pause and orbit updates.
#### Scenario: An overloaded preview has a newly composed motion thumbnail
- **WHEN** cached pixels have been updated and the prior graphics batch was slow
- **THEN** the scheduler can yield one turn to the browser before starting another graphics batch
- **AND** a second consecutive yield or an interactive edit does not preempt useful graphics work.
