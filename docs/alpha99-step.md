# Alpha 9.9 STEP and local CAD catalog
- Local STEP/STP import via separate classic Web Worker and OCCT 0.0.23 WASM; no file upload. 2 MiB input, 45-second timeout, coarse retry, 6000 vertices/triangles and 50 parts maximum. Experimental until real files pass browser acceptance.
- Meshes are triangulated in millimeters, normalized to 3 scene units, with explicit mmPerUnit and original bounding box metadata. Part size is local mesh AABB after base scale, not animated world dimensions or CAD tolerance. No B-rep preservation, per-face color, exact curve measurement or UV generation.
- Local searchable favorites catalog, max 20 entries, IndexedDB independent from project storage. Each asset stores its editable scene plus user-supplied part number/source/license/classification. No license verification or distribution of third-party models.
- GLB projects imported before this version do not have structured CAD metadata; reimport if needed.
