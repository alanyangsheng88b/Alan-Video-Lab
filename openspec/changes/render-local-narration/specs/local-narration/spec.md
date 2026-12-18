## ADDED Requirements

### Requirement: Explicit offline narration
The local renderer SHALL accept a single explicit regular PCM WAV file for MP4, preserve the original silent behavior without that option, and never resolve media from the project.

#### Scenario: Visual-only project with a short recording
- **WHEN** a user explicitly supplies a shorter valid WAV alongside a scene and text project
- **THEN** the MP4 contains H.264 and non-silent AAC for the recording followed by silence to the final video frame

#### Scenario: Guided narration clip
- **WHEN** one track-5 clip is present and its matching recording is explicitly supplied
- **THEN** its start, source offset, gain and duration are respected and the visual project remains unchanged

#### Scenario: Unsupported media
- **WHEN** a user supplies a URL, non-WAV, invalid file, unsupported mix or an out-of-range narration
- **THEN** rendering fails with a clear error and no silent substitution
