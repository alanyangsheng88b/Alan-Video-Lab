## ADDED Requirements
### Requirement: Procedural science scenes are editable
The editor SHALL use actual 3D geometry and render controls for reusable lab, studio and solid backgrounds. Template changes SHALL preserve the scientific objects, geometry provenance and clip timing.

#### Scenario: Try a different background on one existing shot
- **WHEN** an editor changes the current 3D shot's set and undoes the edit
- **THEN** the previous set is restored without changing adjacent clips, the timeline timebase or CAD source data

### Requirement: Viewing and rendering controls remain distinct
The editor SHALL present four real preview quality settings with bounded adaptive policy and SHALL continue to support the WebGL export path. The system MUST NOT report WebGPU capability or emulated layout tests as GPU parity or physical-device measurements.

#### Scenario: Inspect the project on a phone-width layout
- **WHEN** the same lesson is opened in portrait with a lower quality budget
- **THEN** the real viewport, timeline and edit review remain usable
- **AND** the quality change does not become an editorial change or change export dimensions
