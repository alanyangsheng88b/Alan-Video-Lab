## ADDED Requirements

### Requirement: Visible evidence only
The browser workbench SHALL evaluate an eligible frontal reference using actual rasterized candidate geometry, retain the best supported revision, and exclude hidden and unverifiable regions from the reported score.

#### Scenario: No qualified view
- **WHEN** a reference does not yield a reliable frontal subject contour
- **THEN** no match score is reported and the original model remains available

#### Scenario: An automatically proposed candidate makes a region worse
- **WHEN** re-rendering fails the configured local non-regression checks or yields no meaningful improvement
- **THEN** the active editable avatar is kept rather than overwritten

#### Scenario: Inspect a retained revision
- **WHEN** an eligible candidate improves the current visible geometry match
- **THEN** the user can compare real model renders with a common review camera, recover the previous model, and export the still-compatible rig

### Requirement: Purpose-based guidance and scoped updates
The workspace SHALL translate a selected purpose into supported resource budgets without promising unimplemented modes. Local anatomical commands SHALL change only their validated scope.

#### Scenario: A first-time user requests an animation model
- **WHEN** the user opens Simple mode and chooses the animation-video use case
- **THEN** the recommended options actually configure the generator without requiring professional fields

#### Scenario: Edit a single facial or wardrobe region
- **WHEN** a validated instruction is issued for an unlocked region
- **THEN** the relevant mesh changes while the unrelated region geometry, morph controls and skeleton remain stable
