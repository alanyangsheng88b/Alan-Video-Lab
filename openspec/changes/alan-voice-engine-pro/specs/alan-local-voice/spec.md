## ADDED Requirements
### Requirement: Local voice fails closed
The system SHALL process private voice references locally with an explicitly configured Base checkpoint, and SHALL NOT fall back to a paid or cloud provider.
#### Scenario: Missing local model
- **WHEN** local synthesis is unavailable
- **THEN** generation fails with a local error and no cloud call.
### Requirement: Explicit preview and application
The existing voice workspace SHALL allow audition of a local canonical waveform and require separate application to change project state.
#### Scenario: Project changed during audition
- **WHEN** a different revision is present at apply time
- **THEN** application prompts re-selection and does not mutate the current project.
