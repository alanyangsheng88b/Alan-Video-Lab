## ADDED Requirements

### Requirement: Explicit local synthesis
The CLI SHALL use only a selected stock model from a checked local directory and SHALL keep offline eSpeak as the default.

#### Scenario: A model is not verified
- **WHEN** a model file is missing, mismatched or linked
- **THEN** the CLI rejects the take rather than downloading or switching providers

### Requirement: Reading and alignment provenance
The CLI SHALL preserve authored captions and record the normalized speech, timing mode and measured loudness in a separate audit.

#### Scenario: A term has a speech-only reading
- **WHEN** a caption contains GaN HEMT
- **THEN** speech expands it into Mandarin without changing that caption

#### Scenario: Native synthesis does not fit
- **WHEN** the requested Kokoro timing is unavailable, mismatched or longer than the cue
- **THEN** the take fails without estimated substitution or trimming
