# Design

- Blob-based MP4/MOV/WebM decoder and a bounded sample canvas. Packet presentation timestamps feed both MediaPipe's monotonic clock and the editable timeline; fallback skips unverified pictures.
- One single-in-flight worker with local, pinned WASM/models, terminating on cancel. Restore subject-crop landmarks to the original video coordinates. Absolute dimensions and monocular depth remain estimates. Distinct body, hand and facial records have confidence and missing coverage.
- Pure retargeting against the original Alan rig; prefer actor-relative rotations, hand/foot IK, anatomical calibration and conservative gaps. Apply all validated edits through the original transaction engine. Do not silently replace locked content.
- Staging the result changes only the rendered comparison. Accepted edits are stored on V1.2 lanes and can export the existing character GLB and offline package. Source files stay transient; the explicit raw evidence download and bounded provenance are separate.
- First release is not calibrated multi-camera fusion, biomechanical measurement, fully general object-contact inference, acoustic alignment or device certification.
