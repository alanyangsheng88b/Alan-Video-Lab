# Alan V10 facial modeling and natural expression
Version `1.3.0-alpha.17.v10.1`. Source baseline: `f254726a59664278124ef5a9c3e0b3725d461ad1`.
The editor and private view are isolated from V9 and the production deployment.
## Owner workflow
Open the preview to enter the existing facial workspace. Choose an expression and its intensity,
or play the editable 24-second expression reel. Use V9 对比 to render the authentic V9 alongside
V10 in matched view, and open 设计参考 to inspect the original twelve-expression design separately.
Change frontal/45°/profile, orbit, or choose eyes, brow, nose and mouth detail. All edits still
use the same native timeline, scope review and undo flow. Closing either review releases its
temporary render or image resources. Review and original art are not included in an exported shot.
## Reproduction
Separate licensed input is required. The unaltered V9 asset has SHA-256
`c274e1d3b4bb6cc2bd7103a2eb7949cf97c0f1f9db08178b734895b97264de33`.
Use external working files and the included authoring stages:
```sh
export OPENBLAS_NUM_THREADS=1
python3 -B tools/alan-v10/v10_eyes.py V9.glb NEW_EYES.glb
python3 -B tools/alan-v10/sculpt_mouth.py NEW_EYES.glb NEW_MOUTH.glb
python3 -B tools/alan-v10/finish_mesh.py V9.glb NEW_MOUTH.glb NEW_V10.glb
node server/audit-alan-face.mjs NEW_V10.glb
```
The release GLB is 5,690,392 bytes; fingerprint
`43a36af72a8f85b20aeda972daa6e8ad5759493c7ce5a01bf597e285a6a1841a`.
It contains 34 actual canonical channels, including new independent jaw-left and jaw-right
deltas on the lower mouth assembly; six inherited Mandarin visemes; and 65 identical joints.
Auxiliary corrective slots do not count as ARKit coverage.
## Render and motion contracts
The wide eye, contoured iris and limbus, fitted upper and lower lids, lash supports and brow
ridge are geometry. The lower cheek and mouth use constrained local support vertices and coupled
lower teeth/tongue instead of a scaled head or texture animation. The nose is a localized, welded
refit. The portrait workbench adds scoped fabric, skin and eye material approximations under
shared environment light, not physical subsurface scattering. Main timeline and export materials
are intentionally untouched. The existing time-aligned Mandarin envelope drives low-amplitude,
seekable movement; original audio and viseme input bytes are unchanged. This is not a speech
recognizer, a tracking source or a new phoneme aligner.
## Data and release
The private sample is versioned and content addressed. The original image, current model,
baseline model and audio are excluded from the public tree. The private same-owner GitHub
archive branch `vault/alan-v10-natural-expression` stores only the AES-256-GCM encrypted model
and authenticated manifest. Restore with `server/restore-v10-model.mjs` and the owner-held key.
No change to main, the production site or any existing preview.
