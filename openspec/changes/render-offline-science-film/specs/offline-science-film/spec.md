## ADDED Requirements

### Requirement: Offline one-prompt science film
The producer SHALL offer an explicit local render option that turns a supported Chinese science request into an editable storyboard, captions, timed Mandarin speech and a voiced MP4, without calling an online service.

#### Scenario: Timed GaN request
- **WHEN** the user requests a six-second GaN film with the offline render option and a 720p output
- **THEN** it produces a 180-frame 30 fps H.264 film and matching 48 kHz AAC, with audible speech matching the WAV inside each caption and the same cuts in the project and SRT

#### Scenario: Editable sources
- **WHEN** the creator supplies a local scene and text project instead of a prompt
- **THEN** the producer derives speech timing from its captions and preserves the supplied aspect ratio and frame rate

#### Scenario: Legacy mode
- **WHEN** the producer runs without the render option
- **THEN** it continues to generate editable assets without launching the MP4 renderer

### Requirement: Safe rendering and recovery
The offline bridge SHALL reject incompatible inputs and prevent a failed video encode from replacing existing output or being mistaken for a finished film.

#### Scenario: Unsupported or conflicting request
- **WHEN** a paid provider, invalid render option, URL, colliding output or simultaneous prompt and project is requested in render mode
- **THEN** the command fails before contacting a provider or replacing prior output

#### Scenario: Missing renderer prerequisite
- **WHEN** a required program is unavailable or encoding fails
- **THEN** the command reports a failure, retains any completed editable assets and delivers no silent substitute MP4
