## ADDED Requirements

### Requirement: Optional bounded cue speeds
The local producer SHALL accept one explicit speed from 0.75 to 1.50 per narrated cue only in native Kokoro mode, preserving the previous behavior when not set.

#### Scenario: Ambiguous or invalid rates
- **WHEN** the caller requests a conflicting global speed, invalid value, wrong provider or mismatched count
- **THEN** production fails before inference rather than silently overriding or repeating a speed

### Requirement: Coupled synthesis and timing
The native adapter SHALL obtain PCM and duration tokens from the same inference at the selected speed and SHALL retain the original cue boundaries.

#### Scenario: Two readings use different delivery speeds
- **WHEN** the same line is requested twice at different speeds
- **THEN** each waveform length matches its own token sum and the audit states the corresponding speed

#### Scenario: Speech exceeds the available time
- **WHEN** a generated waveform would run past its cue
- **THEN** production fails rather than trimming the speech or reusing mismatched timing
