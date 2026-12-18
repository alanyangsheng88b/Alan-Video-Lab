# V3.2 inferred mitten replacement (experimental, offline)

This is a local **opt-in inference** after a human has inspected the source
rig, both terminal regions and the proposed thumb directions. The D02 drawing
has circular hands, not observed digits. Do not run this automatically on photos,
occluded hands, populated finger rigs, gloves, pocketed hands, merged props or
partially visible wrists. A SHA-256 identifies the operator-approved source;
it does not make an arbitrary user-uploaded GLB safe to process.

Example for the private V3.1 D02 candidate (Python 3.12 + NumPy, Pillow):

```sh
python infer-hands.py --input "$RIGGED_GLB" \
  --sha256 ef619df321c10203930d057a026acfa6166d766080453c83270d353806148559 \
  --infer-mittens --thumb-right 1 0 .15 --thumb-left -.15 1 0 --out "$NEW_DIRECTORY"
blender -t 2 --factory-startup -b --disable-autoexec --python-exit-code 1 \
  --python verify-hands.py -- "$NEW_DIRECTORY"
```

Both direction hints point **toward the thumb**, in source glTF axes (Y up,
Z forward). Right/left mean the character's sides. Do not reuse these hints
on other poses without review. Only for reviewed V3.2 arm-partitioned skins,
add `--regional-skin`: palm weights must dominate the entire clipped region,
but may bleed onto a short proximal forearm collar. This option does not move
the cut or resize the hands. Out-of-envelope wrists, old digit weights,
finger clips and pre-existing shape keys are deliberately rejected. The source
is kept unchanged. Keep outputs private.

The cut follows the fitted forearm and tip. Triangle/plane intersection
interpolates UVs, normals and weights. A single ordered cuff is required,
with material-split seams matched in position and weights. A new connected
quad cage bridges the wrist, palm, thenar, webs and tapered finger rings.
Catmull-Clark interpolation also propagates blend weights. Wrist samples
approximate skin color; they are not recovered intrinsic albedo. Finger joint
locations, axes, inverses and 30 bend tracks are calculated in the original
rest coordinates. The GLB uses ordinary skinned primitives, not a live
Surface Deform modifier; the Blender file is an editable re-import of that
portable result. The original V3.1 dual-layer master is not overwritten.
Clips: experimental-explain, experimental-wave and inferred-digit-study (4 s,
open → curled → point → open → isolated paired index bend → open).

## Evidence and limits

First pass failed: up to 327 non-adjacent right-hand triangle crossings in
the sampled curl. Reworked the thumb root transition, PIP pivot, weights
and bend envelopes. Final V3.1 D02-derived candidate GLB SHA-256
`6a83bedea486c2857c14de52d59b397939cc4cb4e245b68527fcb785e538a946`.
Separate regional fixture from `2269ca5f…` yielded `03820e90…`.
Both re-imported in Blender 4.3.2 CPU. The checker sampled 0–80 at 20 fps
(including the loop boundary). Zero within-hand, non-vertex-sharing triangle
overlaps at sampled frames; maximum matched wrist seam distance zero.
At frame 61, only each index fingertip group moved; V3.1-based right and
left maxima 0.05614 and 0.05850 **source units**, not calibrated meters.
At frame 11 all ten distal groups moved. 65 joints retained; no new facial
morphs. No detection coverage is inferred from these numbers.

The Blender check is not a general collision certificate. It excludes
adjacent triangle pairs, hand–torso, inter-hand and object collisions,
inter-frame extrema and untested clips. Inspect all frames visually before
reuse. Hands remain rounded, cuff tone and curvature discontinuities are
visible, and the thumb opposition is not a contact-solved grasp. The
candidate is not a default replacement.
