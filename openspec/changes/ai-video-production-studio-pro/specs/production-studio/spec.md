## ADDED Requirements
### Requirement: Navigable seven-step native production
The editor SHALL show current and previously completed steps, identify why each matters, and allow non-destructive revisiting.
#### Scenario: Opening the packaged example
- **WHEN** the owner opens the private production preview
- **THEN** the editable science lesson, bundled model and soundtrack are available and the seven-step workspace points to native tools.
#### Scenario: Building a new project
- **WHEN** a creator chooses a topic, duration and frame format, optionally edits the script and confirms a draft
- **THEN** the result is stored as real scene, presenter, and caption content in the existing editor, without silently overwriting an existing work.
### Requirement: Genuine, explicit audio and exports
A completed recording or encoded video SHALL be distinguished from a preview sound, a prompt or a format capability check.
#### Scenario: Export with enabled audio
- **WHEN** an enabled video and soundtrack are exported
- **THEN** a real encoded file is produced, with codec and output status that match the actual result.
#### Scenario: Codec is unavailable or export is cancelled
- **WHEN** the selected encoder is unsupported or a creator cancels
- **THEN** the result is not marked complete and any alternative format requires a deliberate choice.
### Requirement: Structured and reviewed shared operations
The new mode SHALL use the same editable project state and guarded runtime controls as professional editing.
#### Scenario: Operator accepts a scoped draft
- **WHEN** a plan has been checked against the current project and the user explicitly accepts it
- **THEN** native changes can be reviewed, edited and reversed without mutating newer unrelated work from a stale plan.
### Requirement: Isolation and asset integrity
Production preview distribution SHALL keep existing preview sites, source default branch and authorized media boundaries unchanged.
#### Scenario: Unauthenticated access
- **WHEN** a guest attempts to load the private example or its fingerprinted assets
- **THEN** owner media and the private editor remain unavailable.
