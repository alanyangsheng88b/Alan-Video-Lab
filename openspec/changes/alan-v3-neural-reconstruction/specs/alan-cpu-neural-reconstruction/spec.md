## ADDED Requirements

### Requirement: Learned mesh provenance
Successful neural reconstruction MUST run an explicit installed provider against the submitted image before publishing its verified GLB. It MUST NOT replace a failed inference with a template, cached output for a different input, or a 2.5D substitute. Evidence MUST distinguish textured static mesh from rigged/animated support.

#### Scenario: Two distinct images submitted with the same name
- **WHEN** two differently hashed canonical inputs are submitted
- **THEN** each inference is attributed to its own source and job
- **AND** a successful result identifies the actual provider and output digest

#### Scenario: Dependency or access gate cannot be satisfied
- **WHEN** a provider is unavailable, unsupported on CPU, or its official weights are gated and not present
- **THEN** the service reports unavailability or fails explicitly
- **AND** the user is not shown a template or a claimed comparison score

### Requirement: Honest image processing
An image MUST NOT leave the device for inference without the user's explicit action and a notice stating the target service, retention and deletion. The worker MUST enforce size and parallelism bounds and require authorized access. Inputs MUST be removed after terminal completion or cancellation.

#### Scenario: Cancel during processing
- **WHEN** an authorized operator cancels a job
- **THEN** its subprocess is stopped and its stored inputs and partial outputs are removed
- **AND** a late result is not presented to the operator

### Requirement: Visual promotion gate
Visual evaluation MUST distinguish observed regions and inferred surfaces, and record missing critical clothes or accessories rather than hiding them in a global score.

#### Scenario: One engine and two synthetic cases run
- **WHEN** only one engine ran or the corpus is mostly illustrations
- **THEN** report only the observed cases, actual failures, resource use, and measured outputs
- **AND** do not mark the multi-engine, 30-image or likeness gate complete

#### Scenario: Animated avatar requested before likeness promotion
- **WHEN** the neural result has not passed the independent visual gate
- **THEN** a valid Blender-importable mesh may be delivered as a preview
- **AND** unsupported rigging, facial curves, cloth, and Gaussian animation are clearly not advertised
