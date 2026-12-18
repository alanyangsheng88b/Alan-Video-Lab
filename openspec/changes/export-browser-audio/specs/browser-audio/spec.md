## ADDED Requirements

### Requirement: Explicit compatible browser export
The editor SHALL preserve MP4 as its default, require user consent for a container change and never silently omit an unmuted audio clip.

#### Scenario: Missing AAC
- **WHEN** the current encoded profile lacks AAC but supports WebM with Opus
- **THEN** the original failure remains visible, and the creator can decline or explicitly export a correctly named WebM with audio

#### Scenario: No supported pair
- **WHEN** neither requested container can encode both required tracks
- **THEN** the creator sees an actionable error and no misleading successful download

#### Scenario: Cancel
- **WHEN** the creator cancels an active export
- **THEN** no file is downloaded and both export controls are available for a new attempt

### Requirement: Timed audio and video
The browser exporter SHALL mix dedicated audio from the authored start and source offset, aligned to the rendered frame clock.

#### Scenario: Timed recording at production resolution
- **WHEN** rendering a 1080p project with a 0.2 second marker at 30 or 60 fps and a trimmed test tone starting at the same time
- **THEN** decoded sound and the visible marker start within one frame and the decoded audio contains both signal and silence
