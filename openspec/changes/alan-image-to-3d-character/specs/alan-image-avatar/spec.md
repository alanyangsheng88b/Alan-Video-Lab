## ADDED Requirements

### Requirement: Local image fitting with provenance
The studio SHALL decode a supported photo locally, explicitly distinguish observed image cues from inferred geometry, and require a pinned template for CPU fitting.

#### Scenario: A cropped portrait is selected
- **WHEN** an owner analyzes a locally selected portrait
- **THEN** the workspace labels missing body depth, back and unseen proportions as inferred
- **AND** it does not upload the image

### Requirement: Editable GLB and independent quality check
The workspace SHALL export the fitted rigged mesh, effective morph targets and animation clips in GLB with a separate linked provenance receipt.

#### Scenario: A generated character is exported
- **WHEN** the owner downloads the generated character
- **THEN** the download is derived from the currently fitted model, not the baseline template
- **AND** an independent importer can evaluate skin and animations without the original image
