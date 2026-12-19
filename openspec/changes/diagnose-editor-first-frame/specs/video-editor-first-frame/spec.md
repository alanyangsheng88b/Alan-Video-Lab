## ADDED Requirements

### Requirement: Distinguish real preview readiness and failure

The editor SHALL declare preview readiness only after the normal renderer commits a frame, and SHALL expose a preview-local error and retry when frame rendering fails without mutating the project.

#### Scenario: Normal Chromium first frame

- **WHEN** an editor with a working software WebGL2 stack opens the empty workspace
- **THEN** the editor commits the welcome scene to the actual preview canvas and the visible scene contains varied rendered RGB pixels

#### Scenario: Missing graphics support then recovery

- **WHEN** required graphics context creation fails and is then restored
- **THEN** the monitor describes the failure and offers a retry, preserves project state, and clears the failure only after successful preview rendering
