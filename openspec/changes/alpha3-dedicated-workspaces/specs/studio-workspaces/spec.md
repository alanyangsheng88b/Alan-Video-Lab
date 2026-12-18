## ADDED Requirements

### Requirement: Direct workspaces
The editor SHALL open the selected task workspace directly without requiring a secondary module menu.

#### Scenario: Edit an Alan character
- **WHEN** the user chooses Character from editing
- **THEN** an interactive character view and its primary controls open without additional navigation

### Requirement: One project and history
A workspace transition SHALL NOT modify or clone the saved project.

#### Scenario: Applying a draft and returning
- **WHEN** the user applies a valid draft then returns to editing
- **THEN** the target is updated once and existing undo and playhead state remain available

### Requirement: Preserve legacy access
The editor SHALL preserve explicit legacy routes and stage private assets only in owner-authorized deployments.

#### Scenario: Open a legacy editor link
- **WHEN** the user uses an explicit native editor link without an Alpha 3 layout preference
- **THEN** the existing workspace entry and tool routes remain available
