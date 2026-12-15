# Alan Character Studio

## ADDED Requirements

### Requirement: Versioned, controlled character assets
The runtime SHALL check same-origin authorized model requests against a pinned SHA-256 and validate the rig and facial map before attachment. The 97,946-triangle and V11.3 close-up candidates SHALL NOT be represented as official Ultra releases.

#### Scenario: Load exact V11.3
- GIVEN the owner-only manifest for V11.3
- WHEN a quality tier is selected
- THEN the matching GLB loads with specified geometry, 65 joint bindings and 52 canonical face channels

#### Scenario: Asset access denied
- GIVEN a signed-out visitor
- WHEN the visitor requests the entry, manifest or model directly
- THEN access is denied or the visitor is routed to sign-in without model bytes

### Requirement: Independent editing
The standalone studio SHALL support pose, motion, wardrobe, expression and state operations without requiring Video Lab DOM, exporting authentic skinned GLB with retained facial data and authored motion.

#### Scenario: Cross-app playback
- GIVEN an owner can load the same character manifest in the second Web application
- WHEN the owner changes between the Video Lab, AirHarp and IoT examples
- THEN scene and action changes use the same SDK and rig, without editing the production applications
