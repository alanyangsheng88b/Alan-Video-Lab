## ADDED Requirements
### Requirement: Native motion library
The editor SHALL expose all ten editable samples across landscape and portrait and SHALL insert editable clips through the existing timeline, preserving existing clips, aspect ratio and track locks.
#### Scenario: Insert in an existing project
- **WHEN** an editor chooses a landscape template in an existing portrait project
- **THEN** the project remains portrait and template clips become editable in one undo step
### Requirement: Optional AI collaboration
The editor SHALL support explicit authorization for a provider proposal without requiring AI to make, save or export a project.
#### Scenario: Provider is unavailable
- **WHEN** the provider cannot be reached
- **THEN** manual editing and local template use remain available without applying partial changes
### Requirement: CAD remesh preservation
CAD remesh SHALL preserve non-CAD scene state, and locked or stale proposals SHALL NOT modify it.
#### Scenario: Lock after proposal
- **WHEN** the target track is locked after reviewing a proposal
- **THEN** the stale proposal is rejected and the user-selected lock and scene remain unchanged
