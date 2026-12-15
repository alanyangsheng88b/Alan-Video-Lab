# Character collaboration

## ADDED Requirements

### Requirement: One executable command protocol
SDK, human UI and AI proposals SHALL use one versioned command transaction protocol. Changes SHALL be bounded and deterministically replayable over one actor/timeline/scene state. Arbitrary generated JavaScript SHALL NOT run.

#### Scenario: Respecting a human hand pin
- GIVEN the user adjusted and locked the right wrist
- WHEN an assistant suggests moving the left wrist or changing the upper body
- THEN the review SHALL reject operations outside the granted scope or affecting the locked wrist, with an explicit reason or a safe alternative; approval applies only to the verified revision.

#### Scenario: Concurrency and cancellation
- GIVEN a shadow preview and its source revision
- WHEN the owner accepts it after a separate human edit
- THEN it fails stale without changing the live state. Reject also leaves the live state untouched; accepted changes use the same undo/redo history.

### Requirement: Contextual planning without misleading AI claims
The director SHALL distinguish deterministic offline interpretation, saved model-authored proposals, owner-supplied data, and a deliberately enabled local model connection. Each returns strictly validated commands and cannot approve edits or publication. Preview context is scoped and not sent off-device by default.

### Requirement: Composable visible interaction
The editor SHALL attach real interactive PCB, IC and probe geometry to actor-stage coordinates, save/restore scene state and report reached versus constrained contact. Retiming and contained face/viseme lanes SHALL remain deterministic. Measured proximity is neither full physics nor proof of aesthetic naturalness.

### Requirement: Archive provenance
A portable V1.2 package SHALL pin the selected original GLB digest and preserve supported scene/animation without unexpired credentials or network fetches. Generic GLB playback and SDK-loaded project state are tested separately. No private model or access token enters the public source tree.

### Requirement: Scoped tool transport
An embedding host SHALL authenticate external callers before assigning read/preview/edit/publish permissions. A proposal is not permission to commit it. Publication requires one explicit version-bound human approval. No hosted write endpoint opens by default.
