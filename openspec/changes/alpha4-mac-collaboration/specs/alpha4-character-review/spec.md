## ADDED Requirements
### Requirement: Wardrobe preview reflects the current combination
The character workspace SHALL refresh companion garment previews when an effective wardrobe value changes, without replacing their controls or committing the draft.

#### Scenario: Removing the cap with the wardrobe picker open
- **WHEN** the user auditions cap removal
- **THEN** companion garment cards render from the new combination
- **AND** the current control keeps focus, other clips remain unmodified, and an application is still required.
