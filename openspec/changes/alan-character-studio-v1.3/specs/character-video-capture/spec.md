# Alan Character Studio video motion capture

## ADDED Requirements

### Requirement: Local video analysis with verified presentation times
The editor SHALL demux original presentation timestamps, sample only verified frames and run detection locally. The worker SHALL release detection resources on cancel.
#### Scenario: Analyze a variable frame rate clip
- **GIVEN** a local video with uneven presentation times and an audio offset
- **WHEN** the owner selects a range for analysis
- **THEN** detections retain decoded PTS and no private frame is uploaded or replaced with a nominal frame number
#### Scenario: Cancel a take
- **GIVEN** a capture is in progress
- **WHEN** the owner cancels
- **THEN** the worker closes and the live project remains unchanged

### Requirement: Retarget actual observations onto a stable rig
The compiler SHALL preserve bone lengths, original hierarchy, explicit shape tracks, and source detection evidence. Occlusion SHALL not be reported as high-confidence measured motion.
#### Scenario: Retarget a partly obscured right hand
- **GIVEN** real captured wrist and finger detections contain a brief gap and a longer occlusion
- **WHEN** a natural profile is selected
- **THEN** short repair is identified as inferred, long occlusion is flagged and real hand changes become editable rig motion

### Requirement: Review scoped changes and preserve provenance
Imported capture edits SHALL use the shared V1.2 revision and lock engine. Accepted results SHALL remain editable and a standard GLB export MUST carry the supported animation. The original video and raw keypoints SHALL NOT be embedded by default in the authoring project.
#### Scenario: Restrict a localized recapture
- **GIVEN** a capture has been accepted with the head locked
- **WHEN** a user requests a restricted right-hand correction
- **THEN** the preview either preserves the lock and range or refuses the change, and a reject never writes the requested edit
#### Scenario: Reopen an offline take
- **GIVEN** an accepted take with track keys and provenance
- **WHEN** the owner opens their saved project or bakes a transportable GLB
- **THEN** editable data survives the project save and the baked GLB independently preserves supported actor motion
