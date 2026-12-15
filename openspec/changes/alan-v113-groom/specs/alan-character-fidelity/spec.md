## ADDED Requirements

### Requirement: Reversible, directional groom
Changing a verified V11.3 cap SHALL reveal the actor's own skinned hairstyle without layering legacy locks, changing the facial rig or affecting independent actors.

#### Scenario: Actor removes and reinstalls cap
- **WHEN** cap selection changes on a loaded actor
- **THEN** its own layered groom is revealed only when uncapped, the alternate and original cap restore the compressed state, and older models retain their prior behavior

#### Scenario: Animated close-up
- **WHEN** the character raises a single brow
- **THEN** the matching fine geometry follows that brow, the opposite side is not displaced by that channel and visual inspection uses the actual model
