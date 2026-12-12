## ADDED Requirements

### Requirement: Bounded waveform reuse
The editor SHALL reuse an unchanged clip waveform without repainting its columns while responding to changes to the sample range or raster width.

#### Scenario: Mute, zoom and split
- **WHEN** a user toggles mute repeatedly on an audio clip
- **THEN** the editor keeps that waveform without repainting its columns
- **AND** zoom and splitting into two clips display the respective source windows at the new scale

### Requirement: Frame-aligned trim preview
A trim gesture SHALL preview the quantized audio range before release and restore the original waveform on cancel.

#### Scenario: Remove leading silence
- **WHEN** a user drags the clip start past its silent first half
- **THEN** the visible waveform shows sound in its first quarter before the gesture is committed

### Requirement: Asynchronous decode completion
A decoded recording SHALL populate matching live clips without tearing down the current lane or relying on a future editor refresh.

#### Scenario: Decode resolves during playback
- **WHEN** audio peaks arrive after playback starts
- **THEN** the waveform appears on the existing clip without replacing its lane
