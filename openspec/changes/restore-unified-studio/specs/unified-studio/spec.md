## ADDED Requirements
### Requirement: Existing tools in one editor release
The integrated build SHALL expose the existing character, CAD, motion, and production tools from the original editor.
#### Scenario: Editing a project
- **WHEN** the user opens the actor or CAD tools from the material shelf
- **THEN** the current timeline remains available there and importing a verified actor package does not replace it

### Requirement: Private asset use
The editor SHALL load a private model only in a deployment expressly configured with that verified asset and leave public builds functional.
#### Scenario: Opening the private editor
- **WHEN** the private actor build opens without requesting the bundled example
- **THEN** the verified actor is loaded without replacing the user's project or filling a blank timeline

### Requirement: Honest reconstruction
The integrated build SHALL keep reconstruction sessions on the same origin and disable uploads without an available authenticated service.
#### Scenario: Static deployment
- **WHEN** the private Worker is not present
- **THEN** the reconstruction controls remain unavailable without falling back to another host or a prerecorded model
