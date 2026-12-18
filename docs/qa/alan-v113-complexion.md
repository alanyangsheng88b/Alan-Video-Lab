# Character V11.3: matched skin study

**Scope.** A finish-only comparison on the authorized V11.2 Medium asset from
the owner review build at `f35c2fb`, not a substitute for final geometry QA.
The numeric `alanSculptRevision:113` marker is set in memory for the second draw
of exactly the same bytes. The V11.2 GLB is not rewritten. No private model,
reference or readback belongs in this public repository.

## Reproduction

From the repository root after dependencies and Chromium are installed:

```sh
node tools/alan-v11/check-skin.mjs "$BASELINE_GLB" "$PRIVATE_OUT" "$CANDIDATE_GLB"
```

The last argument is optional: supply the actual candidate for a third,
separately labeled group of native renders. Use absolute owner-only paths
outside the checkout. Set CHROMIUM for an alternate browser executable.
The script serves application code on loopback only and reads GLBs through
an in-browser file input. It writes a private skin.json and actual PNG
readbacks. It rejects in-tree output, missing markers, failed shader probes,
and rollback that does not reproduce the initial neutral frame.

## Evidence

Chromium 158.0.8127.0, ANGLE SwiftShader, software WebGL2 in the cloud.
Three.js draws the actual skinned presenter through createFacePass, 512×512,
0.88 s, neutral, no orbit, same exposure. Also inspected 45°, profile, 1.65×
and laugh. The supplied sheet has a warm light peach swatch, a subtle pink
nose and no distinct red cheek disks. The original avatar shows two patches
that remain under neutral light. The revised finish removes their hard
boundary while preserving cheek volume, nose warmth and the ear rim.

To separate paint from illumination, compare mean (R−G) in the centers of
the two original blush masks (legacy mask red ≥211/255) with the inner cheek
(two 7 px radius discs at (218,263), (296,263)). Levels are 8-bit output sRGB,
not a percentage, a colorimetric appearance score, or interchangeable with Lab.
Only the atlas material is intercepted for the unlit and mask probes. The
actual body has no COLOR_0 attribute; the base map is sRGB.

| Isolated condition | Cheek minus inner-cheek (R−G) |
| --- | ---: |
| V11.2 base map before material hooks | 0.55 |
| V11.2 after material, unlit | 12.06 |
| V11.2 normal portrait | 16.06 |
| V11.2 white lights, no environment | 15.76 |
| V11.2 environment removed | 16.83 |
| V11.2 shadows disabled | 16.05 |
| V11.2 ACES bypassed | 8.40 |
| V11.2 thin-light return disabled | 14.25 |
| V11.2 cheek mask disabled | 6.19 |
| Same geometry + V11.3 finish, unlit | 1.73 |
| Same geometry + V11.3 finish, normal portrait | 5.77 |

The original shared blush term was applied again in both the face studio
and the V11 portrait layers. Lighting and tone mapping affect its magnitude
but not its location; changing only the shadow map or only the HDR environment
does not remove it. V11.3 uses one soft, rest-space field and preserves the
original atlas, exposure, lamp positions, LUT and color management. A local
normal filter addresses the lower cheek/lip join without moving vertices,
weights or morph targets. The diffuse wrap is a real-time approximation,
not volumetric SSS. In the same WebGL context, reloading V11.2 reproduced
the original neutral PNG byte-for-byte.

**Limits.** These are software browser diagnostics, not device FPS, a true
Ultra qualification, a final likeness claim or a measurement of all expressions.
The reference is artwork, not a second camera-calibrated capture. In
particular, the nose and lip contours and the shadow under the jaw still
require independent review on the integrated character.
