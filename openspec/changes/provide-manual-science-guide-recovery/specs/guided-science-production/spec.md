## ADDED Requirements

### Requirement: Manual fallback for the local storyboard guide

For the local guided storyboard mode, the guide SHALL distinguish six local template topics from arbitrary generation. The guide SHALL provide access to manual authoring without changing the project or its reviewed proposal on navigation alone. After explicit creation, the subtitle SHALL be edited and persisted through the existing project timeline.

#### Scenario: Write the first line for an unsupported science topic

- **WHEN** the user enters an unsupported topic and requests a local template preview
- **THEN** the guide SHALL not mutate the project
- **AND** the user SHALL be able to navigate to manual caption authoring without overwriting the original topic
- **AND** after creating, entering, and saving a real subtitle, the same text SHALL appear in the reopened project
- **AND** returning to Step 1 in the same browser session SHALL restore the originally typed topic without inventing a scene, actor or voice track.
