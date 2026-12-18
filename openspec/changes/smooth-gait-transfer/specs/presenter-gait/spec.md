## ADDED Requirements

### Requirement: Continuous gait transfer
The presenter SHALL transfer the pelvis load continuously across left and right gait contacts, without altering the root path or relying on playback history.

#### Scenario: Foot strike or release
- **WHEN** the natural-performance walk or run crosses a physical stance boundary
- **THEN** the hip position has no step change and planned stance timing remains unchanged

#### Scenario: Seek in reverse
- **WHEN** a running pose is sampled, the timeline seeks elsewhere and the same time is sampled again
- **THEN** the same original 65-joint pose is recovered without stateful smoothing
