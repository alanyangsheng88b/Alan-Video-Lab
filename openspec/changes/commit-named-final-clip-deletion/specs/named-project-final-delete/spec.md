## ADDED Requirements

### Requirement: Confirm a named project's last clip deletion only after native commit

For a native named project or the plain local current slot, deleting the last clip SHALL start a scoped ordered write without waiting for the normal autosave debounce. The editor SHALL distinguish the edit, protected pending write and successfully committed deletion.

#### Scenario: Refresh after a committed deletion

- **WHEN** the user deletes the last clip of a named project and the editor acknowledges its durable save
- **THEN** refreshing immediately loads zero clips, without deleting its assets or overwriting another project

#### Scenario: A page tries to leave before the write completes

- **WHEN** the user tries to reload with an uncommitted critical deletion
- **THEN** while supported by the browser, native unsaved-changes protection warns instead of representing the deletion as durable

#### Scenario: A newer revision belongs to another page

- **WHEN** another page has committed a newer version of the same named project
- **THEN** a stale last-delete write does not overwrite that version and reports the save conflict
