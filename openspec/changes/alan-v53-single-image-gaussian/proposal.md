## Why

V5.3 verifies a native renderer, not a single-image generator. Selecting a photo in existing reconstruction must not imply that it generated neural Gaussians. A discoverable, separate engine entry can connect an independently deployed, verified worker without removing G4 or TripoSR.

## What Changes

- Add a single-image neural Gaussian lane with explicit capability, photo submission, and automatically bound native PLY preview.
- Validate inputs, engine identity, upload/asset SHA-256 pairing, response size and the renderer's existing file admission; keep manual import and historical paths separate.
- Add an operator-pinned same-origin loopback worker with no default model, externally billed fallback, included checkpoint or system deployment.
- Distinguish fixture transport checks, genuine engine execution and independent appearance/identity acceptance. An unavailable worker disables generation without blocking other tools.

## Capabilities

### New
- `single-image-gaussian`: verified single-image backend discovery, bounded request/receipt, native visualization without a second import, explicit limitations and opt-in local saving.

### Modified
- None.

## Impact

Character Studio V5.3 reconstruction and native renderer, optional worker packaging and isolated qualification fixtures. No change to main, historical builds, or existing avatar inference modes. A production route requires authenticated deployment and a genuinely tested model.
