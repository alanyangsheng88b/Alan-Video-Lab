# Optical evidence capture, local only

Harness for an already-authorized, converted binary Gaussian PLY. It does not use an
inference service, need a ChatGPT account, or imply training or rigging. Use Node
24 on the tested setup, and a locally available Chromium supporting WebGL2.
Run this tooling from a writable research copy, not production.
    
    npm ci --no-audit --no-fund
    mkdir -p exact-render
    cp index.html exact-render/
    ./node_modules/.bin/esbuild portrait-view.mjs --bundle --format=esm --outfile=exact-render/renderer.mjs
    CHROMIUM_PATH=/absolute/path/to/chromium node research-capture.mjs exact-render converted.ply camera-conversion.json captures/

The input metadata must match the exact input; `targetDepth` is an explicit
approximation in the same coordinates. Treat rotations as nearby virtual
camera angles, not calibrated poses. 220k uniform downsampling is only an import/debug
copy; it visibly introduces holes and grain compared with the full-asset offline render.
Default uses on-demand rendering, not continuous RAF; software SwiftShader metrics are not
Metal/WebGPU/mobile performance results. No photos, assets, or model weights are stored here.
