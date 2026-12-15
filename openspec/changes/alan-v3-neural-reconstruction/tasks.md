## Stage A · source and fidelity
- [x] Download official pinned weights, run the CPU engine, measure resources, verify mesh and UV texture
- [ ] Compare against the exact V2.5 input on matched cameras and include observations/unknowns
- [x] Record alternate providers' actual access requirements; benchmark only models that ran
- [ ] Validate untouched holdouts; report counts by independent category
- [x] Verify actual Blender ingest, with original mesh retained

## Stage B · service
- [x] Verify auth, consent, cancellation, expiry and a real upload-to-GLB round trip
- [ ] Distribute an isolated CPU deployment recipe; keep demo visibly unavailable when no worker is connected

## Stage C · conditional on visual evidence
- [ ] Semantic decomposition, rig fitting and facial expressions
- [ ] Mesh-bound animated Gaussians and deforming cloth
- [ ] Same-input regression for authorized personalized source and independent blind panel
