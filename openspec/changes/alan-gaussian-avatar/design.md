# Design
* Preserve the mesh, 65 joints, and 52 channels as authority. Composite an independent transparent WebGL2 layer against opaque mesh depth. Gaussian-only suppresses drawing the mesh without disabling skinning, editing, or the regular exporter.
* Keep per-region masks, bounded budgets, and levels distinct from the mesh triangle budget. A rearranged wardrobe invalidates its old attachment data. Explicit colors and custom garments win over image cues.
* Assets travel in a strictly local ZIP containing ordinary rigged GLB, AGB1 checked by content digest, and a versioned manifest. The GLB must be self-contained. The reader rejects corruption, mismatched topology, unknown members and extensions. Hashes verify integrity, not publisher identity.
* Preview/downloads remain owner-only. No upload or inference service. Hook for a later explicitly permitted provider is not a claim that an external model can run.
