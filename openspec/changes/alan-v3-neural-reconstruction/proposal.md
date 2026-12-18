# CPU Neural Reconstruction: prove the source before binding

## Why

The V2.5 CPU mesh generator builds a parameterized character. A better front silhouette or vertex tint does not show that a system reconstructed the source's actual geometry, clothes or accessories. The V3 pilot first requires a reproducible, local, learned single-image model run. Never promote a static mesh to a rigged character based on joint-name placeholders.

## What changes

- Add a CPU-only reconstruction adapter and an isolated service rather than replacing the V2.5 browser pipeline.
- Keep the upload origin, pipeline class, input and output checksums, exact upstream weight revision, resource measurements and failures auditable.
- Add an opt-in desktop/mobile browser entry for the server pipeline. Require informed consent before sending an image, then show the real job state and the actual resulting mesh.
- Record independent evidence per case. Same source bytes, matching view, and separate fields for accessory fidelity, observed silhouette, textures and inferred surfaces. No synthetic fixture or structural metric stands in for human likeness.
- Hold rig, facial channels, cloth and rigged Gaussian fusion until independent visual evidence supports the appearance priority. Label raw results as single-view, unrigged; any surface Gaussians in future are not trained 3DGS unless explicitly measured as such.

## Impact

Affected: independent reconstruction worker, V3 experimental UI, evaluation tooling and documentation. Unchanged: main, production, V2.5, license gates and trusted internal model assets.
