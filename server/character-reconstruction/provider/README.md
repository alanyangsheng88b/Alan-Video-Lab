# Alan V3 · TripoSR CPU provider (Linux x86-64)

This is a static **neural appearance mesh**, not an animation-ready character.
The runner uses the official learned image tokenizer, transformer, triplane decoder
and radiance field. It does not import or load G4, an existing character, a
generated example, or a fallback model. Only the CLI processes a local input;
no remote inference, telemetry or image upload is required at execution.

## Install once, then run offline

Use a trusted Linux x86-64 server with Python 3.12, curl, tar, sha256sum,
libgomp1 and libstdc++6. Do not run as root or install into the host Python.
Provision at least 5 GiB of disk space, including temporary files. The checkpoint
alone is 1,677,246,742 bytes. Keep all weights OUT of Git and web roots.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install --index-url https://download.pytorch.org/whl/cpu torch==2.8.0+cpu torchvision==0.23.0+cpu
.venv/bin/python -m pip install -r requirements.txt
# Set ALAN_TRIPOSR_WEIGHTS before setup for a separate weight volume, if wanted.
sh bootstrap.sh
.venv/bin/python bin/triposr_cpu.py --probe
.venv/bin/python bin/triposr_cpu.py --input illustration.png --output mesh.glb --receipt run.json --quality standard
```

The bootstrap checks SHA-256 of the source tarball, Python code tree, YAML,
DINO architecture metadata, optional-cutout network and CPU checkpoint. No
untrusted configuration or custom model entry points are accepted from the
image. Runtime checks are deliberately done before model use. The probe verifies
imports, model configuration, checkpoint digest, parameter/buffer materialization
and load compatibility. It is not a successful image-generation result. The
worker also validates the returned GLB and receipt independently. If mounting
read-only inside Docker, ensure the non-root process can read the runtime files,
provider directories and checkpoint (e.g. a private deployment group); setup
uses umask 077. Avoid broadly readable user inputs, keys or model paths.

For a strictly frozen offline test, use a new directory with no earlier artifacts
and original, authorized test image bytes:
```sh
OMP_NUM_THREADS=3 .venv/bin/python bin/bench_batch.py --out new-evaluation test-images/*.png
```
The batch driver validates the exact adapter digest. One loaded model per
process; independent hidden-set runner in a different process. SHA-256 binds
each result to its actual input and GLB. Linux ru_maxrss is the **process-wide
high-water mark**, not isolated per-image memory or VRAM. A cold CLI request
also incurs Python/import/checksum/model startup. Durations are wall time, not
a rental-cost quote. CLI image timings exclude external API upload/cleanup.

## Algorithm and limitations

* Transparent input uses the alpha mask; simple opaque borders use connected
  flat-background removal. For more complex backgrounds, the U²-Net-P ONNX
  CPU model estimates a foreground matte. All routes crop, center and pad
  the foreground to 85% with a neutral background. Missing foreground fails;
  an inaccurate matte is still possible, especially with occlusions or groups.
* Source pin [107cefd](https://github.com/VAST-AI-Research/TripoSR/tree/107cefdc244c39106fa830359024f6a2f1c78871)
  and model pin [5b52193](https://huggingface.co/stabilityai/TripoSR/tree/5b521936b01fbe1890f6f9baed0254ab6351c04a).
  419,275,628 parameters, CPU float32, no CUDA. Config resolves exclusively
  to the verified local DINO architecture JSON. PyTorch mmap, weights_only
  and strict assign load avoid duplicating 1.68 GB of checkpoint data.
* The source preparation moves two optional upstream imports to lazy paths:
  we do not call the upstream GPU marching-cubes helper or rembg wrapper.
  For headless CPU extraction we query the learned field in bounded slabs
  and 16,384-point chunks, surface threshold 25, scikit-image marching cubes;
  xatlas unwraps the mesh. A CPU barycentric UV rasterizer queries the neural
  color field at valid texel positions and extends texture colors into gutters.
  The GLB includes UV coordinates, vertex normals and one PNG. glTF Y up, +Z
  camera, +X image-right. No source photograph is embedded unmodified.
* Standard = 96³ density grid / 512² texture. High = 144³ / 1024².
  Ultra = 192³ / 1536². These are sampling budgets, not model or likeness
  quality promises. Changing the density grid does not retrain the field.
  Only expose settings that have passed the corresponding deployment checks.
* No camera-calibrated source alignment, independent clothes, rig, 52 morphs,
  learned Gaussian splats, true 4DGS, face-identity guarantee, or verified
  unseen surfaces are provided by this raw provider. A plausible frontal
  silhouette can conceal wrong depth and fused fingers. The two development
  cases d01/d02 preserve broad apparel colors but lose facial detail and
  the glasses pattern; on d02 the arm can miss the hip in quarter view.
  Keep the static master and deformation work separate. Never present
  this output as validated animated topology or switch to a template.

## Components and rights

* TripoSR model and original code: [MIT](https://github.com/VAST-AI-Research/TripoSR/blob/107cefdc244c39106fa830359024f6a2f1c78871/LICENSE),
  retain attribution and notices in the runtime including upstream transformer
  code's Apache-2.0 notices. DINO: architecture config only from
  [facebook/dino-vitb16](https://huggingface.co/facebook/dino-vitb16/tree/f205d5d8e640a89a2b8ef0369670dfc37cc07fc2);
  learned encoder parameters are part of the TripoSR checkpoint.
* U²-Net-P: [author's model license clarification](https://github.com/xuebinqin/U-2-Net/issues/208)
  and [rembg ONNX release reference](https://github.com/danielgatis/rembg/blob/main/rembg/sessions/u2netp.py).
  Do not equate rembg's code license with separate dataset or conversion rights;
  keep downloaded artifacts private. Review third-party rights and target use
  before commercial distribution. Neither the neural weights nor third-party
  images are committed by this package.


## Optional visible reference texture experiment (not raw benchmark or live API)

After retaining the **original** output and receipt, try this separate CPU
diagnostic on a trusted matching pair from the Standard provider:

```sh
OMP_NUM_THREADS=1 .venv/bin/python bin/visible_bake.py --input illustration.png \
  --raw mesh.glb --receipt run.json --output projected.glb
.venv/bin/python bin/check_visible_bake.py --input illustration.png \
  --raw mesh.glb --receipt run.json --baked projected.glb
```

Use only locally produced inputs/receipts, never a user-supplied GLB. This is
an offline engineering tool and **not** an upload parser. Keep the projected
texture and model private like the original image. Output must use a new name.
The script rejects SHA mismatch and poor projected silhouette overlap. It fits
a fixed-front orthographic scale and translation to a coarse extracted
silhouette, checks occlusion against the nearest mesh depth, and fades the
reference onto visible texels according to depth, facing and edge distance.
No invisible back view or 3D facial detail is recovered by this pass. The
normalization background is neutral grey; similarly colored clothes or
unreliable segmentation may reduce coverage. Foreshortening and incorrect
depth can still leave obvious texture seams, a painted-on face, or misplaced
details. This method does not remove source lighting. The 1024 atlas size
is a baking budget, not a detail or fidelity claim.

The check independently verifies the input and raw/derived hashes, geometry
accessor bytes, topology, GLB texture references and a synthetic depth-order
case. The 128-pixel silhouette IoU in the derivative receipt is strictly a
camera-registration diagnostic. Do **not** report it as an identity score,
blind evaluation or a measurement of geometric reconstruction quality.
In development examples d01/d02, the extra pass was kept separate from
benchmark figures and the 10-image holdout. It does not justify rigging.


## V3.1 offline appearance controls (not higher-accuracy defaults)

`python bin/sweep_appearance.py --help` runs bounded same-input sweeps sharing
one verified latent encoding. `triposr_cpu.py --help` also exposes grid, texture,
density and occupancy overrides for offline evaluation. Preserve receipts and
raw GLBs; keep distinct source files and result directory per test.

Use `fit_visible_geometry.py --input photo.png --raw a.glb --receipt a.json
--output fitted.glb` for a bounded XY silhouette candidate. This never recovers
depth. Use `fidelity_bake.py --input photo.png --raw a.glb --receipt a.json
--output colored.glb --size 2048` for camera/occlusion-aware projection. This does
not modify the mesh. See `--view YAW IMAGE` for explicitly aligned extra views.
It emits a separate UV projection mask. A zero-weight texel is inferred or
padding, and source lighting is retained; this is not intrinsic de-lighting.
