## ADDED Requirements
### Requirement: Version provenance is accessible on both entry points
The studio SHALL allow a user to open the same release information from the default home and the editor. It SHALL NOT link to a commit from a wrong-version, unavailable, or malformed build manifest.
#### Scenario: Inspect the active build
- **WHEN** the user selects Version and a valid same-origin manifest is available
- **THEN** the dialog shows the application version, build time, and full marked Git commit if available
#### Scenario: A prior result cannot become false evidence
- **WHEN** the manifest is unavailable or invalid on a subsequent opening
- **THEN** the dialog explains missing provenance and does not expose the previous commit link
