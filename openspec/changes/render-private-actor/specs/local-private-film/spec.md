## ADDED Requirements

### Requirement: Local private actor recipe
The optional renderer SHALL require an explicitly supplied self-contained GLB outside the repository, use a loopback-only session, and reject unsupported media or external asset references.

#### Scenario: Linked asset
- **WHEN** the supplied GLB includes an external buffer or image URL
- **THEN** rendering stops before loading it into the browser

### Requirement: Reproducible frame sequence
The renderer SHALL verify the project and model before reusing complete frames and SHALL render a native 1080p picture for every requested frame time.

#### Scenario: Interrupted render
- **WHEN** a user reruns a stopped job with identical inputs
- **THEN** verified pictures are retained and missing or corrupted pictures are generated again

#### Scenario: Different actor
- **WHEN** the selected GLB has changed
- **THEN** the old directory is not reused with mismatched frames

### Requirement: Voice-aware background music
A standalone local mixer SHALL preserve the speech sample clock and attenuate music more during speech than during sustained gaps.

#### Scenario: Spoken and silent windows
- **WHEN** aligned PCM stems include narration followed by a quiet interval
- **THEN** the music is softer under the narration and the output length equals the input length
