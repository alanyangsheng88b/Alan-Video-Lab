# Independent authoring, interoperability and protected release

## ADDED Requirements

### Requirement: Real rig operations
The Studio SHALL author compatible transforms and pins on the original 65-joint hierarchy. Joint rotation, constrained pin translation, eyes, mirror and poles SHALL drive actual FK/IK in the rig, not only handles.

#### Scenario: Unreachable wrist
- GIVEN a hand is selected
- WHEN its target is moved outside the limb's reach
- THEN the real rig keeps bone lengths unchanged and the interface reports the solved/contact error

### Requirement: Six synchronized tracks
The Studio SHALL distinguish Body, Hands, Face, Speech, Gaze and Wardrobe, support independent sparse keys and motion clips, and evaluate them on one time base through preview, state persistence and GLB bake.

#### Scenario: Character speaks while moving
- GIVEN body, face and Mandarin viseme keys at overlapping points
- WHEN the exact timeline is scrubbed, re-opened or exported
- THEN it reconstructs the same authored state subject to interpolation and bake sampling limits

### Requirement: Explicit voice timing provenance
Text-generated Mandarin viseme timing SHALL be editable and visibly explained as estimated. Audio reference offset and future verified alignment information SHALL remain distinct; the Studio MUST NOT represent heuristics as acoustic alignment.

#### Scenario: Generate text-only visemes
- **GIVEN** the user enters Mandarin text without timing evidence
- **WHEN** they generate editable mouth keyframes
- **THEN** the editor labels the timings as text estimates rather than acoustic alignment

### Requirement: Offline publication
A V1.1 publication SHALL include a versioned receipt, source and payload digests, compatible original rig/face identification and actor and motion outputs. Local import SHALL verify all inputs and SHALL load without a server asset request, unexpired private token or prior Studio session. The distribution is owner-only and unencrypted once downloaded.

#### Scenario: Load a versioned package offline
- **GIVEN** a portable package with the pinned GLB and validated animation is downloaded
- **WHEN** an offline consumer opens the archive in a fresh session
- **THEN** the package verifies its assets and plays without the preview site or an access token

### Requirement: Preserve earlier release
The new work SHALL keep V1.0 and the production sites unmodified. All private asset URLs SHALL enforce the same protection as the owner-only preview. Untested devices or asset candidates SHALL be explicitly identified.

#### Scenario: Publish a new preview
- **GIVEN** the V1.0 private preview is active
- **WHEN** the owner gets a V1.1 preview
- **THEN** the V1.0 route and production branch remain unchanged
