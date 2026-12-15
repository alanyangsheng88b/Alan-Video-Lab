# Alan V11 · independent render checks

This is a test procedure, not a claim that an asset or build passed. Keep the original reference, private model, staged sample and generated renders off the public branch.

1. Serve the production build, without mocks or an active editor session, on `127.0.0.1:4173` (or set `ALAN_QA_ORIGIN` to a different loopback origin). Install the lock-compatible Chromium with `npx playwright install chromium`; `CHROMIUM_PATH` is optional.
2. `node scripts/verify-character-v11.mjs baseline`: compare the existing face studio on `?studio=face`. Back view is a real pointer orbit from profile. A public model with only neutral and smile is **not** validation of twelve expressions.
3. `node scripts/verify-character-v11.mjs public`: exercise `?studio=character` with the public rig in a new, nonpersistent Chromium context. This is the only mode used by the public character browser workflow.
4. `node scripts/verify-character-v11.mjs owner` (default): run locally against a **separate, explicitly staged V11 bundle**. The requested actor hash, embedded rig and geometry marker must agree. There is no public fallback. A failed section sets nonzero exit status. Check the printed temporary directory, `summary.json`, `rig-audit.json`, PNGs and ordered contact sheets. Never publish private evidence as a public Actions artifact.
5. Record the build SHA, exact GLB digest, browser/driver, dimensions and evidence path together. Frame samples time changes to the rendered character canvas; software-renderer FPS is not monitor refresh rate or performance on a Mac or phone. Pixel variation is a regression alarm, **not** proof of anatomy, eye contact, identity or photorealism. Distinct embedded fields do not certify ARKit compliance; inspect scaled copies, wrong-side warnings, missing and silent fields as well.

## Compare with the approved design by eye

Keep a fixed paused time and lens when testing geometry. Compare front, 45°, side and back with and without the cap. In the reference the head plus cap occupies about two fifths of standing height; the chin is rounded, eyebrows thick with a sloping inner corner, iris dark and small, nose rounded. Check the hairline against the rear opening, cap seam and buckle, two different logo scales, khaki short pockets, boot sole and lacing. Look under the brim and behind each ear. Inspect wrist creases and distinguish four fingers and a thumb in a grasp. Never infer proper occlusion from the front alone.

Review the 12 images in the emitted order. Specific differences to check:

| Pair | Required difference |
|---|---|
| Calm / smile | relaxed, almost straight mouth versus closed upward corners, subtle cheek lift |
| Happy / laugh | visible upper teeth and open eyes versus eyes squeezed and more jaw/tongue visible |
| Excited / surprised | rounded bright eyes in both; broad open smile versus a small rounded opening |
| Smug / taunt | controlled one-sided grin versus a cheekier, stronger diagonal brow and side glance |
| Curious / sad | one raised brow and exploratory gaze versus inner brows raised together and lower corners |
| Angry / wink | two lowered inner brows and tight jaw versus a single sealed eyelid and raised corner |

Repeat close-up at 0/25/50/75/100% and in speech. Reject floating lips, exposed teeth at rest, detached eyelids, disappearing sclera, cracked corners, pinched cheeks and hair intersecting the brim. Check face, hand and foot contacts at three animation phases, in both preview and an independently decoded export. Report unresolved observations rather than awarding a synthetic score. A clothing visibility toggle is not proof of detachable topology, retargeting, or cloth physics.
