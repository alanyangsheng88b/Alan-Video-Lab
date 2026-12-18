## ADDED Requirements
### Requirement: Feature-reachable distribution
The default Video Lab release SHALL include its existing image, character and reconstruction clients at distinct same-origin paths without embedding private assets or requiring a third-party session.
#### Scenario: Static host
- **WHEN** the release runs with no private catalog and no worker
- **THEN** image-based procedural generation remains local, private model access is rejected and neural submission stays disabled
#### Scenario: Independent build
- **WHEN** the standalone character build is requested
- **THEN** it retains its own root and asset paths
