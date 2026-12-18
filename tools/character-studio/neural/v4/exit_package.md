# Alan Offline Avatar · pack, unplug, and verify

Work with a reviewed GLB that may legally be copied. Keep the archives private:
they contain the likeness and textures. This Linux/Python 3.12 format is
independent of the compute service. Neither a scheduler nor a GPU account is
needed to verify it or reopen the extracted `character.glb`.

~~~sh
EP=tools/character-studio/neural/v4/exit_package.py
NODE=tools/character-studio/neural/v4/verify_exit_node.mjs
python3 -I "$EP" pack model.glb exit.zip --receipt completed-job.json
# Obtain ARCHIVE_SHA256 from the creator (not from this copy's manifest).
python3 -I "$EP" verify exit.zip --sha256 "$ARCHIVE_SHA256" --output offline-copy
node "$NODE" exit.zip "$ARCHIVE_SHA256"
~~~

- **Provenance:** The receipt is the successful GET /v1/jobs/{id} response
  object (not a transport envelope), or a raw native TripoSR receipt. The GLB
  checksum must match. The manifest copies only allowed identifiers and hashes,
  not the receipt, raw photo, credentials or original paths. Without a receipt,
  the archive explicitly says `unverified`. An archive hash is not a signature.
- **Texture and optional sidecars:** GLB-embedded PNG/JPEG/WebP textures are
  preferred. An external texture requires explicit `--allow-texture textures/front.png`
  per file; no URLs, symlinks, extra assets, external buffers or required decoder
  extensions. For `--blend master.blend` use an uncompressed copy with resources
  packed in Blender; for `--cloth cloth.pc2` and `--gaussian surface.agb` a
  separate runtime check is still required. Repeat `--require skin|morph|animation|blend|cloth|gaussian`
  to reject omissions. A successful check does not infer an optional component.
- **Format:** deterministic ZIP_STORED, 256 MiB total, GLB up to 128 MiB,
  allowlisted standalone textures under 32 MiB each, up to 32. No arbitrary
  applications or installer. Verify before extraction; output must not exist.
  This is not `alan-gaussian-avatar/1`; do not re-compress.
- **Independent decoder:** install the repository's pinned npm dependencies on
  a connected machine first. Then Three.js and sharp can verify **without
  network access**. The decoder accepts only embedded blobs or previously
  verified archive members; maximum aggregate CPU image budget 8192² pixels.
  With `--texture-rgb-sha256`, compare the bytes actually decoded to a known RGB
  checksum for that exact exported image, not the original uploaded photo.
  `--require-moving` fails unless a clip moves the actual mesh vertices;
  nine evenly spaced samples per clip. Reports scene units, not millimeters
  or a subjective score.

## Optional analytic AGB1 (not 3DGS training)

~~~sh
node "$NODE" exit.zip "$ARCHIVE_SHA256" --surface-out surface.agb
# Keep the exact same model.glb; changed topology must fail.
python3 -I "$EP" pack model.glb exit-agb.zip --receipt completed-job.json \
  --gaussian surface.agb --require gaussian
node "$NODE" exit-agb.zip "$AGB_ARCHIVE_SHA256"
~~~

The existing AGB1 binding samples triangles and visible material colors from the
GLB's base-color map. In this audit the points follow the actual Three.js mesh
deformations. Use `--require-splat-motion` only for an animated mesh; a static
neural export with a bound sidecar does not acquire a skeleton or an action.
This is neither an image-optimized scene nor a temporal 4D Gaussian model.
It does not compensate for incorrect hidden geometry, or verify shader quality,
cloth, facial expressivity or anatomical accuracy.

## Reproduction without any neural weights

~~~sh
python3 -B -m unittest discover -s tools/character-studio/neural -p test_v4_exit_package.py -v
node --test tools/character-studio/neural/v4/verify_exit_node.test.mjs
~~~

The Node test decodes a tiny, known RGB test texture from a transferred archive
after removing the original files. It actuates the existing public Alan 65-bone
skin (explicitly a test clip, not inference), saves 16,384 analytical bindings,
reopens both, and rejects a binding after the mesh topology fingerprint changes.

For the separately observed native authoring check, use a fresh directory:

~~~sh
SMOKE=tools/character-studio/neural/v4/blender_exit_smoke.py
MODEL=public/models/Alan_textured.glb
SRC_SHA=$(sha256sum "$MODEL" | cut -d ' ' -f 1)
blender -b --factory-startup --disable-autoexec -t 2 --python-exit-code 1 \
  --python "$SMOKE" -- author "$MODEL" alan-rig-edit.glb --sha256 "$SRC_SHA"
EDIT_SHA=$(sha256sum alan-rig-edit.glb | cut -d ' ' -f 1)
blender -b --factory-startup --disable-autoexec -t 2 --python-exit-code 1 \
  --python "$SMOKE" -- verify alan-rig-edit.glb blender-recheck.json --sha256 "$EDIT_SHA"
python3 -I "$EP" pack alan-rig-edit.glb rig.zip --require skin --require animation
RIG_SHA=$(sha256sum rig.zip | cut -d ' ' -f 1)
node "$NODE" rig.zip "$RIG_SHA" --surface-out surface-rig.agb --require-moving --require-splat-motion
python3 -I "$EP" pack alan-rig-edit.glb rig-agb.zip --gaussian surface-rig.agb --require gaussian
RIG_AGB_SHA=$(sha256sum rig-agb.zip | cut -d ' ' -f 1)
node "$NODE" rig-agb.zip "$RIG_AGB_SHA" --require-moving --require-splat-motion
~~~

[Native Blender and independent Three.js evidence](../../../../docs/neural-v4/v41-exit-rig-recheck.json).
No model generated by neural inference is being advertised as this rig.
