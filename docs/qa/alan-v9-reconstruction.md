# Alan V9 reconstruction acceptance

Reference direction: black curved-brim cap, discrete eyebrows, a readable eye rim from the side, more rounded outer cheek and chin, and twelve recognizably different emotion poses. The original design attachment is a visual target, not a texture or a shipped screenshot. Compare the same source actor at the same camera headings and time before and after.

## Reproduce the checks

- The master asset and screenshot evidence are kept private. The V9 source branch contains the authoring operations and verification code; its public test build has the original open editor model. Use the protected V8 Expression Pro as the comparison source, not an older public fallback character.
- Run `npm run typecheck`, `npm test`, `npm run build`, and `npm run e2e -- face-pro face-presets`. The private model probe is opt-in (see `tests/face-v9.probe.mjs`). The binary model is authorized only in the independent preview. The backup tooling protects it before it reaches GitHub; recovery data must not enter a Git tree.
- Test neutral, smile, happy, laugh, excited, smug, surprised, curious, sad, angry, taunt and wink at the same frame. Review native front, 45° and profile. Check interpolation, antagonistic combinations, and original six speech values over time. Pose and mesh samples do not prove safety for all conceivable extreme combinations.
- The curated demo keeps the original narration, music, existing ten expression layers and existing editorial tracks. Five deterministic seeds add face/gaze performance only on the V9 rig. This is not new phoneme recognition, new TTS, or live motion capture.
- Distinguish measured on-disk geometry, real Chrome/WebKit from cloud, and physical Apple devices. Do not infer physical-device performance from an emulated viewport or software GL. [Check exact branch Actions](https://github.com/alanyangsheng88b/Alan-Video-Lab/actions?query=branch%3Afeature%2Falan-v9-facial-reconstruction).

## Reconstructed model acceptance record

The frozen owner model SHA-256 is `c274e1d3b4bb6cc2bd7103a2eb7949cf97c0f1f9db08178b734895b97264de33` (4,361,196 bytes). Its reconstructed body primitive has 13,644 vertices and 18,066 faces. The 23 localized loops cover the lower jaw, cheeks, temples and nose. Oral surgery adds a welded lip roll along 33 matched stations, with 403 support vertices and 806 triangle additions, along with sculpted tooth crowns, a tongue and a fitted internal cavity. The two silent oral correctives are not counted toward ARKit.

The eye pass uses shaped upper/lower surfaces, separate lashes, retained gaze controls, and real position and normal morph arrays. Independent Blender inspection on the frozen body verified 1,080 eye pose/gaze samples and 16 brow combinations (maximum seal difference approximately 0.049 µm in 1 m source space). The 53 contour motion sweeps retained minimum sampled signed triangle area ratio 0.7027. The rig retains the 65 old joints, six viseme channels and 32 distinct canonical fields; the goal is better geometry and projection, not 52/52. Material treatment is a surface-lighting approximation, not volumetric skin scattering.

The frozen asset was reimported into Blender 4.3.2 and checked with 240 actual browser-pose weight sets. Those samples reported no non-contact oral collision, outer-lip sign failure or crossing; minimum sampled projected area ratio was 0.183375. All 144 voiced samples preserved the requested phoneme weights and kept silence-only mouth shapes inactive. Separately, the oral authoring stage passed 1,557 raw stress combinations plus 27 corrective/interpolation samples. These are finite sampled checks, not guarantees for all imported or arbitrary weights.
